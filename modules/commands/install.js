const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const cheerio = require("cheerio");

const RESPONSE_DELAY_MS = 500;
const handledMessages = new Map();
const pendingOverwrites = new Map();

const OWNER_TAG = "»»𝐎𝐖𝐍𝐄𝐑««★™  »»𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍««";

function getBotID(api) {
  try {
    if (api && typeof api.getCurrentUserID === "function") {
      const id = api.getCurrentUserID();
      if (id) return String(id);
    }
  } catch (e) {}
  if (global.GoatBot && global.GoatBot.botID) return String(global.GoatBot.botID);
  if (global.client && global.client.botID) return String(global.client.botID);
  return null;
}

function cleanupHandledMap() {
  const now = Date.now();
  for (const [key, timestamp] of handledMessages.entries()) {
    if (now - timestamp > 5 * 60 * 1000) {
      handledMessages.delete(key);
    }
  }
  for (const [key, item] of pendingOverwrites.entries()) {
    if (now - item.createdAt > 10 * 60 * 1000) {
      pendingOverwrites.delete(key);
    }
  }
}

function markHandled(messageID) {
  if (!messageID) return;
  handledMessages.set(messageID, Date.now());
  cleanupHandledMap();
}

function wasHandled(messageID) {
  if (!messageID) return false;
  cleanupHandledMap();
  return handledMessages.has(messageID);
}

function sendMsg(api, content, threadID, messageID) {
  return new Promise((resolve) => {
    try {
      api.sendMessage(content, threadID, (err, info) => {
        resolve(info || null);
      }, messageID);
    } catch (e) {
      resolve(null);
    }
  });
}

function getDomain(url) {
  const regex = /^(?:https?:\/\/)?(?:[^@\n]+@)?(?:www\.)?([^:/\n]+)/im;
  const match = String(url || "").match(regex);
  return match ? match[1] : null;
}

function isURL(str) {
  try {
    new URL(str);
    return true;
  } catch {
    return false;
  }
}

function extractUrlFromText(text) {
  const match = String(text || "").match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : null;
}

async function fetchCodeFromUrl(url) {
  const domain = getDomain(url);
  let fixedUrl = url;

  if (domain === "pastebin.com" && !url.includes("/raw/")) {
    fixedUrl = url.replace("pastebin.com/", "pastebin.com/raw/");
  }

  if (domain === "github.com" && url.includes("/blob/")) {
    fixedUrl = url
      .replace("github.com", "raw.githubusercontent.com")
      .replace("/blob/", "/");
  }

  try {
    const res = await axios.get(fixedUrl, { timeout: 30000 });
    let code = typeof res.data === "string" ? res.data : JSON.stringify(res.data, null, 2);

    if (domain === "savetext.net") {
      const $ = cheerio.load(code);
      code = $("#content").text().trim();
    }

    return code;
  } catch {
    return null;
  }
}

function extractCommandName(code) {
  const nameMatch = String(code || "").match(/name\s*:\s*["']([^"']+)["']/);
  return nameMatch ? nameMatch[1].trim() + ".js" : null;
}

function reloadCommandFile(api, fileName) {
  const cmdName = fileName.replace(/\.js$/i, "");
  try {
    if (global.utils && typeof global.utils.loadScripts === "function") {
      const configCommands = global.GoatBot?.configCommands || {};
      const log = global.utils?.log || console.log;
      const load = global.utils.loadScripts("cmds", cmdName, log, configCommands, api);
      if (load && load.status === "error") {
        return { ok: false, error: load.error?.message || "Unknown load error" };
      }
      return { ok: true };
    }
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
  return { ok: true };
}

async function runInstall({ api, message, event, args = [] }) {
  const msg = message || event;
  if (!msg) return;

  const botID = getBotID(api);
  if (botID && String(msg.senderID) === String(botID)) return;

  const { threadID, messageID, senderID } = msg;
  let rawCode = "";
  let fileName = "";

  const replyBody = msg.messageReply?.body || msg.reply?.body || "";
  if (replyBody) {
    const replyText = replyBody.trim();
    const url = extractUrlFromText(replyText);

    if (url) {
      rawCode = await fetchCodeFromUrl(url);
      if (!rawCode) {
        return sendMsg(
          api,
          `${OWNER_TAG}\n\n✖ Failed to fetch code from URL.\nPlease check the link and try again.`,
          threadID,
          messageID
        );
      }
    } else {
      rawCode = replyText;
    }

    fileName = extractCommandName(rawCode);
  } else if (args[0] && isURL(args[0])) {
    rawCode = await fetchCodeFromUrl(args[0]);
    if (!rawCode) {
      return sendMsg(
        api,
        `${OWNER_TAG}\n\n✖ Invalid or unreachable URL.\nMake sure the link is accessible and try again.`,
        threadID,
        messageID
      );
    }

    fileName = extractCommandName(rawCode);
  } else if (args.length >= 2 && String(args[0]).endsWith(".js")) {
    fileName = args[0];
    rawCode = args.slice(1).join(" ");
  }

  if (!rawCode) {
    return sendMsg(
      api,
      `${OWNER_TAG}\n\n⚠ No code provided.\n\n` +
      "Usage:\n" +
      "• Reply to a message containing code or URL\n" +
      "• Provide a raw URL directly\n" +
      "• install <name.js> <code>",
      threadID,
      messageID
    );
  }

  if (!fileName) {
    return sendMsg(
      api,
      `${OWNER_TAG}\n\n✖ Could not detect command name.\nMake sure the code has a valid name field.`,
      threadID,
      messageID
    );
  }

  const cmdsDir = path.join(process.cwd(), "scripts", "cmds");
  await fs.ensureDir(cmdsDir);
  const filePath = path.join(cmdsDir, fileName);

  if (fs.existsSync(filePath)) {
    const sent = await sendMsg(
      api,
      `${OWNER_TAG}\n\n⚠ ${fileName} already exists.\n\nReact to this message to overwrite and reinstall.`,
      threadID,
      messageID
    );

    if (sent?.messageID) {
      const payload = {
        commandName: "install",
        author: senderID,
        createdAt: Date.now(),
        data: { rawCode, fileName }
      };
      pendingOverwrites.set(sent.messageID, payload);
      if (global.GoatBot?.onReaction && typeof global.GoatBot.onReaction.set === "function") {
        global.GoatBot.onReaction.set(sent.messageID, payload);
      }
    }
    return;
  }

  await fs.writeFile(filePath, rawCode);
  const load = reloadCommandFile(api, fileName);

  if (load.ok) {
    return sendMsg(
      api,
      `${OWNER_TAG}\n\n✅ Installed: ${fileName}\n📌 Status: Loaded & Ready`,
      threadID,
      messageID
    );
  }

  return sendMsg(
    api,
    `${OWNER_TAG}\n\n✖ Installation failed: ${fileName}\n⚠ Error: ${load.error}`,
    threadID,
    messageID
  );
}

async function handleOverwriteReaction({ api, message, event, Reaction }) {
  const msg = message || event;
  const rxn = Reaction || (msg?.messageID ? pendingOverwrites.get(msg.messageID) : null);
  if (!rxn || !msg) return;
  if (String(msg.userID || msg.senderID) !== String(rxn.author)) return;

  const { rawCode, fileName } = rxn.data || {};
  if (!rawCode || !fileName) return;

  const cmdsDir = path.join(process.cwd(), "scripts", "cmds");
  await fs.ensureDir(cmdsDir);
  const filePath = path.join(cmdsDir, fileName);

  await fs.writeFile(filePath, rawCode);
  const load = reloadCommandFile(api, fileName);

  if (msg.messageID) pendingOverwrites.delete(msg.messageID);

  if (load.ok) {
    return sendMsg(
      api,
      `${OWNER_TAG}\n\n✅ Overwritten & Reloaded: ${fileName}\n📌 Status: Loaded & Ready`,
      msg.threadID,
      msg.messageID
    );
  }

  return sendMsg(
    api,
    `${OWNER_TAG}\n\n✖ Overwrite failed: ${fileName}\n⚠ Error: ${load.error}`,
    msg.threadID,
    msg.messageID
  );
}

module.exports = {
  config: {
    name: "install",
    version: "3.0",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    description: "Install command via reply / code / url",
    usage: "install <url | name.js code | reply>",
    hasPrefix: false,
    permission: 2,
    cooldown: 3,
    category: "owner"
  },

  run: async function ({ api, message, event, args = [] }) {
    return runInstall({ api, message, event, args });
  },

  onStart: async function ({ api, message, event, args = [] }) {
    return runInstall({ api, message, event, args });
  },

  onReaction: async function ({ api, message, event, Reaction }) {
    return handleOverwriteReaction({ api, message, event, Reaction });
  },

  handleEvent: async function ({ api, message, event }) {
    const msg = message || event;
    if (!msg) return;
    if (msg.type === "message_reaction" || msg.reaction) {
      return handleOverwriteReaction({ api, message: msg, event: msg });
    }
    if (!msg.body || wasHandled(msg.messageID)) return;
    await new Promise((resolve) => setTimeout(resolve, RESPONSE_DELAY_MS));
    if (wasHandled(msg.messageID)) return;
    markHandled(msg.messageID);
  }
};
