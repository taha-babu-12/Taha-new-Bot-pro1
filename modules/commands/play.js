const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const ytSearch = require("yt-search");
const ytdl = require("@distube/ytdl-core");

const RESPONSE_DELAY_MS = 500;
const handledMessages = new Map();

// AMIR API
const API_ORIGIN = "https://yt-mian-amir.vercel.app";
const API_ENDPOINT = API_ORIGIN + "/api/link";
const FALLBACK_AUDIO_API = "https://azadx69x.is-a.dev/api/sing";
const FALLBACK_VIDEO_API = "https://uzairrajputapis.qzz.io/api/downloader/youtube";
const MAX_FILE_MB = 24;

const YT_URL = /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/\S+/i;

function cleanupHandledMap() {
  const now = Date.now();
  for (const [key, timestamp] of handledMessages.entries()) {
    if (now - timestamp > 5 * 60 * 1000) {
      handledMessages.delete(key);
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

function styleText(text, type) {
  const fonts = {
    bold: { a: "𝐚", b: "𝐛", c: "𝐜", d: "𝐝", e: "𝐞", f: "𝐟", g: "𝐠", h: "𝐡", i: "𝐢", j: "𝐣", k: "𝐤", l: "𝐥", m: "𝐦", n: "𝐧", o: "𝐨", p: "𝐩", q: "𝐪", r: "𝐫", s: "𝐬", t: "𝐭", u: "𝐮", v: "𝐯", w: "𝐰", x: "𝐱", y: "𝐲", z: "𝐳", A: "𝐀", B: "𝐁", C: "𝐂", D: "𝐃", E: "𝐄", F: "𝐅", G: "𝐆", H: "𝐇", I: "𝐈", J: "𝐉", K: "𝐊", L: "𝐋", M: "𝐌", N: "𝐍", O: "𝐎", P: "𝐏", Q: "𝐐", R: "𝐑", S: "𝐒", T: "𝐓", U: "𝐔", V: "𝐕", W: "𝐖", X: "𝐗", Y: "𝐘", Z: "𝐙" }
  };
  const map = fonts[type] || fonts.bold;
  return String(text).split("").map(c => map[c] || c).join("");
}

function absoluteUrl(u) {
  if (!u || typeof u !== "string") return null;
  if (/^https?:\/\//i.test(u)) return u;
  return API_ORIGIN + (u.startsWith("/") ? "" : "/") + u;
}

function collectMediaLinks(data, isVideo) {
  const links = [];
  if (!data) return links;

  const r = data.result || data.data || data;
  const rawList = isVideo
    ? [
        data.download_url, data.upstream_url, data.video, data.mp4, data.url, data.link,
        r.download_url, r.upstream_url, r.video, r.mp4, r.url, r.link
      ]
    : [
        data.download_url, data.upstream_url, data.audio, data.mp3, data.video, data.url, data.link,
        r.download_url, r.upstream_url, r.audio, r.mp3, r.video, r.url, r.link
      ];

  for (const item of rawList) {
    const abs = absoluteUrl(item);
    if (abs && !links.includes(abs)) links.push(abs);
  }
  return links;
}

async function getInfo(url, isVideo) {
  const format = isVideo ? "360" : "mp3";
  const apiUrl = `${API_ENDPOINT}?url=${encodeURIComponent(url)}&format=${format}`;

  // 1. Try Amir API
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await axios.get(apiUrl, { timeout: 15000, headers: { "User-Agent": "Mozilla/5.0" } });
      const links = collectMediaLinks(res.data, isVideo);
      if (links.length > 0) return { type: 'api', links, raw: res.data };
    } catch (e) {
      if (attempt === 2) break;
      await new Promise(r => setTimeout(r, 2000));
    }
  }

  // 2. Try Fallback APIs
  const fbBase = isVideo ? FALLBACK_VIDEO_API : FALLBACK_AUDIO_API;
  const fbQueries = [
    `${fbBase}?url=${encodeURIComponent(url)}`,
    `${fbBase}?link=${encodeURIComponent(url)}`
  ];

  for (const fbUrl of fbQueries) {
    try {
      const res = await axios.get(fbUrl, { timeout: 15000, headers: { "User-Agent": "Mozilla/5.0" } });
      const links = collectMediaLinks(res.data, isVideo);
      if (links.length > 0) return { type: 'api', links, raw: res.data };
    } catch (e) {}
  }

  // 3. Final Backup: Agar sari APIs fail ho jayen toh direct ytdl use karo
  console.log("[Play] APIs failed, switching to @distube/ytdl-core backup.");
  return { type: 'direct', url: url };
}

async function downloadFile(info, filePath, isVideo) {
  if (info.type === 'direct') {
    // Direct Download via ytdl-core
    return new Promise((resolve, reject) => {
      const stream = ytdl(info.url, {
        filter: isVideo ? "audioandvideo" : "audioonly",
        quality: isVideo ? "highest" : "highestaudio",
      });
      const writer = fs.createWriteStream(filePath);
      stream.pipe(writer);
      writer.on("finish", resolve);
      writer.on("error", reject);
      stream.on("error", reject);
    });
  }

  // API Download via Axios
  const sources = Array.isArray(info?.links) ? info.links : [];
  let lastErr;

  for (const src of sources) {
    try {
      await new Promise((resolve, reject) => {
        const writer = fs.createWriteStream(filePath);
        axios({
          url: src,
          method: "GET",
          responseType: "stream",
          timeout: 120000,
          maxRedirects: 5,
          headers: { "User-Agent": "Mozilla/5.0" }
        }).then(res => {
          const type = String(res.headers["content-type"] || "");
          if (/application\/json|text\/html/i.test(type)) {
            res.data.destroy();
            writer.destroy();
            return reject(new Error("File ki jagah JSON/HTML page aaya"));
          }
          res.data.pipe(writer);
          writer.on("finish", resolve);
          writer.on("error", reject);
          res.data.on("error", e => {
            writer.destroy();
            reject(e);
          });
        }).catch(e => {
          try { fs.unlinkSync(filePath); } catch (e2) {}
          reject(e);
        });
      });

      if (fs.existsSync(filePath) && fs.statSync(filePath).size > 1024) return;
      throw new Error("Downloaded file khali hai");
    } catch (e) {
      try { fs.unlinkSync(filePath); } catch (e2) {}
      lastErr = e;
    }
  }
  throw lastErr || new Error("Download fail hua");
}

async function deliverMedia(api, event, message, video, isVideo) {
  const { threadID, messageID, senderID } = event;
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  const filePath = path.join(cacheDir, `play_${senderID}_${Date.now()}.${isVideo ? "mp4" : "mp3"}`);
  const replyFn = message?.reply ? message.reply.bind(message) : (txt) => api.sendMessage(txt, threadID, messageID);
  let waitMsg = null;

  try {
    waitMsg = await api.sendMessage("📥 𝐋𝐢𝐧𝐤 𝐌𝐢𝐥 𝐆𝐚𝐲𝐚, 𝐃𝐨𝐰𝐧𝐥𝐨𝐚𝐝 𝐇𝐨 𝐑𝐚𝐡𝐚 𝐇𝐚𝐢...", threadID);

    const info = await getInfo(video.url, isVideo);
    await downloadFile(info, filePath, isVideo);

    const fileSizeMB = fs.statSync(filePath).size / (1024 * 1024);

    if (fileSizeMB > MAX_FILE_MB) {
      try { fs.unlinkSync(filePath); } catch (e) {}
      if (waitMsg?.messageID && api.unsendMessage) {
        try { api.unsendMessage(waitMsg.messageID); } catch (e) {}
      }

      return api.sendMessage(
        `╭─────────────────────╮\n` +
        `     ⚠️ 𝐅𝐢𝐥𝐞 𝐓𝐨𝐨 𝐋𝐚𝐫𝐠𝐞 ⚠️\n` +
        `╰─────────────────────╯\n\n` +
        `📌 Size: ${fileSizeMB.toFixed(2)}MB (Limit: ${MAX_FILE_MB}MB)\n\n` +
        `👉 Bhai file bohot badi hai.`,
        threadID,
        messageID
      );
    }

    const caption =
      `╭─────────────────────╮\n` +
      `     ${isVideo ? "🎬 𝐕𝐢𝐝𝐞𝐨 ✨" : "🎵 𝐀𝐮𝐝𝐢𝐨 ✨"}\n` +
      `╰─────────────────────╯\n\n` +
      `📝 Title : ${String(video.title || "Unknown").slice(0, 50)}\n` +
      `👤 Artist : ${video.author?.name || "Unknown"}\n` +
      `⏱ Duration : ${video.timestamp || "N/A"}\n\n` +
      `┏━━━━━━━━━━━━━━━━━━━━━┓\n` +
      `    ⚡ 𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍 ⚡\n` +
      `┗━━━━━━━━━━━━━━━━━━━━━┛`;

    if (waitMsg?.messageID && api.unsendMessage) {
      try { api.unsendMessage(waitMsg.messageID); } catch (e) {}
    }

    api.sendMessage({
      body: caption,
      attachment: fs.createReadStream(filePath)
    }, threadID, (err) => {
      if (!err && api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
      try { fs.unlinkSync(filePath); } catch (e) {}
    }, messageID);

  } catch (error) {
    console.error("[Play Error]", error.message);
    if (waitMsg?.messageID && api.unsendMessage) {
      try { api.unsendMessage(waitMsg.messageID); } catch (e) {}
    }
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch (e) {}
    
    // FIX: Direct sendMessage use kiya taaki message pakka jaye
    return api.sendMessage(`❌ Bhai download fail ho gaya.\nError: ${error.message}\n👉 Dobara try karein.`, threadID, messageID);
  }
}

async function runPlay({ api, event, message, args = [] }) {
  const msg = event || message;
  if (!msg) return;
  const { threadID, messageID } = msg;
  const prefix = global.GoatBot?.config?.prefix || global.config?.prefix || ".";
  const replyFn = message?.reply ? message.reply.bind(message) : (txt) => api.sendMessage(txt, threadID, messageID);

  if (!args.length) {
    return replyFn(
      `╭─────────────────────╮\n` +
      `     🎵 𝐏𝐥𝐚𝐲 𝐁𝐨𝐭 🎵\n` +
      `╰─────────────────────╯\n\n` +
      `📌 ${prefix}play <gaana> (Audio)\n` +
      `📌 ${prefix}play video <gaana> (Video)\n\n` +
      `┏━━━━━━━━━━━━━━━━━━━━━┓\n` +
      `    ⚡ 𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍 ⚡\n` +
      `┗━━━━━━━━━━━━━━━━━━━━━┛`
    );
  }

  let input = args.join(" ").trim();
  let isVideo = false;

  if (input.toLowerCase().startsWith("video ")) {
    isVideo = true;
    input = input.slice(6).trim();
  } else if (input.toLowerCase().startsWith("audio ")) {
    isVideo = false;
    input = input.slice(6).trim();
  }

  if (!input) input = "mix";

  try {
    if (api.setMessageReaction) api.setMessageReaction("⌛", messageID, () => {}, true);

    let bestMatch;

    if (YT_URL.test(input)) {
      await replyFn(`🔎 Link check kar raha hoon...`);
      bestMatch = { url: input, title: "YouTube Media", author: { name: "Unknown" } };
    } else {
      await replyFn(`🔎 Bhai, "${input}" dhoondh raha hoon...`);
      const r = await ytSearch(input);
      const vids = ((r && r.videos) || []).filter(v => v && v.seconds > 0);

      if (!vids.length) throw new Error("Kuch nahi mila.");
      bestMatch = vids[0];
    }

    await deliverMedia(api, msg, message, bestMatch, isVideo);

  } catch (error) {
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    return replyFn(`❌ Error: ${error.message}\n👉 Gaane ka naam sahi likho.`);
  }
}

module.exports = {
  config: {
    name: "play",
    aliases: ["song"],
    version: "5.1.0",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    description: "Direct YouTube Audio/Video Downloader",
    usage: "play <song> | play video <song>",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "media"
  },

  styleText,

  run: async function ({ api, event, message, args = [] }) {
    return runPlay({ api, event, message, args });
  },

  onStart: async function ({ api, event, message, args = [] }) {
    return runPlay({ api, event, message, args });
  },

  handleEvent: async function ({ api, event, message }) {
    const msg = event || message;
    if (!msg?.body || wasHandled(msg.messageID)) return;
    await new Promise((resolve) => setTimeout(resolve, RESPONSE_DELAY_MS));
    if (wasHandled(msg.messageID)) return;
    markHandled(msg.messageID);
  }
};
