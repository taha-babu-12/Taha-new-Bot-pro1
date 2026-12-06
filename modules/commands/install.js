const axios = require("axios");
const fs = require("fs");
const path = require("path");
const cheerio = require("cheerio");

// Utility Functions
function getDomain(url) {
  const regex = /^(?:https?:\/\/)?(?:[^@\n]+@)?(?:www\.)?([^:/\n]+)/im;
  const match = url.match(regex);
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
  const match = text.match(/https?:\/\/[^\s]+/i);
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
    const res = await axios.get(fixedUrl);
    let code = res.data;

    if (domain === "savetext.net") {
      const $ = cheerio.load(code);
      code = $("#content").text().trim();
    }

    return typeof code === 'object' ? JSON.stringify(code, null, 2) : code;
  } catch (error) {
    return null;
  }
}

function extractCommandName(code) {
  const nameMatch = code.match(/name\s*:\s*"'["']/);
  return nameMatch ? nameMatch[1].trim() + ".js" : null;
}

module.exports = {
  config: {
    name: "install",
    aliases: ["inst"],
    version: "1.0.0",
    description: "Install a command via reply, code, or URL",
    usage: "{prefix}install [url] OR reply to code",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "OWNER",
    cooldown: 5,
    category: "SYSTEM"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID, messageReply } = message;

    try {
      let rawCode = "";
      let fileName = "";

      // Case 1: Reply to a message
      if (messageReply && messageReply.body) {
        const replyText = messageReply.body.trim();
        const url = extractUrlFromText(replyText);

        if (url) {
          rawCode = await fetchCodeFromUrl(url);
          if (!rawCode) return api.sendMessage("❌ Failed to fetch code from URL.", threadID, messageID);
        } else {
          rawCode = replyText;
        }
        fileName = extractCommandName(rawCode);
      }
      // Case 2: URL as argument
      else if (args[0] && isURL(args[0])) {
        rawCode = await fetchCodeFromUrl(args[0]);
        if (!rawCode) return api.sendMessage("❌ Invalid or unreachable URL.", threadID, messageID);
        fileName = extractCommandName(rawCode);
      }
      // Case 3: Manual input (install name.js code)
      else if (args.length >= 2 && args[0].endsWith(".js")) {
        fileName = args[0];
        rawCode = args.slice(1).join(" ");
      }

      if (!rawCode) {
        return api.sendMessage("⚠️ Please provide a URL, reply to code, or use: install <name.js> <code>", threadID, messageID);
      }

      if (!fileName) {
        return api.sendMessage("❌ Could not detect command name from the code.", threadID, messageID);
      }

      const filePath = path.join(__dirname, fileName);

      // Check if file exists to handle overwrite
      if (fs.existsSync(filePath)) {
        return api.sendMessage(`⚠️ File "${fileName}" already exists. React with 👍 to overwrite it.`, threadID, (err, info) => {
          global.client.reactions.set(info.messageID, {
            command: this.config.name,
            author: senderID,
            fileName,
            rawCode
          });
        }, messageID);
      }

      // Save file if new
      fs.writeFileSync(filePath, rawCode, "utf8");
      return api.sendMessage(`✅ Successfully installed: ${fileName}\n\nPlease restart the bot to load the command.`, threadID, messageID);

    } catch (error) {
      global.logger.error(`Error in install command: ${error.message}`);
      return api.sendMessage(`❌ Error: ${error.message}`, threadID, messageID);
    }
  },

  handleReaction: async function({ api, message, reaction, reactionData }) {
    const { threadID, messageID, userID } = message;
    const { author, fileName, rawCode } = reactionData;

    if (userID !== author) return;
    if (reaction !== "👍") return;

    try {
      const filePath = path.join(__dirname, fileName);
      fs.writeFileSync(filePath, rawCode, "utf8");

      api.unsendMessage(reactionData.messageID); // Remove the confirmation message
      return api.sendMessage(`✅ Overwritten and installed: ${fileName}\n\nPlease restart the bot.`, threadID);
    } catch (error) {
      return api.sendMessage(`❌ Error overwriting file: ${error.message}`, threadID);
    }
  }
};