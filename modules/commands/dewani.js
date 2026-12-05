/**
 * Dewani Command - NOPREFIX AI Girlfriend + YouTube Downloader
 * Credits: Priyansh Rajpoot
 */

const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs-extra");
const path = require("path");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");

// ===== MEMORY =====
const chatMemory = {};

// ===== WORKING API =====
const AI_BASE_URL = "https://taha-ai-api-4o67.onrender.com";
const AI_MODEL = "gemini-3.5-flash";

// ===== DOWNLOADER APIs =====
const AUDIO_API = "https://azadx69x.is-a.dev/api/sing?";
const VIDEO_API = "https://uzairrajputapis.qzz.io/api/downloader/youtube";
const YT_SEARCH = "https://azadx69x.is-a.dev/api/youtube-search";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const OWNER_TAG = "»»𝐎𝐖𝐍𝐄𝐑««★™  »»𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍««";
const TRIGGER_WORDS = ["dewani", "bot"];

/* ─────────────────────────────────────────────
 * HELPERS
 * ───────────────────────────────────────────── */
function sendMsg(api, content, threadID, messageID) {
  return new Promise((resolve) => {
    api.sendMessage(content, threadID, (err, info) => resolve(info), messageID);
  });
}

function fileSizeGuard(maxBytes) {
  let received = 0;
  return new Transform({
    transform(chunk, _, cb) {
      received += chunk.length;
      if (received > maxBytes) {
        const e = new Error("File too large");
        e.code = "TOO_LARGE";
        return cb(e);
      }
      cb(null, chunk);
    }
  });
}

async function removeFile(p) {
  if (p && fs.existsSync(p)) {
    try { await fs.unlink(p); } catch {}
  }
}

async function getUserName(api, senderID) {
  try {
    if (api && api.getUserInfo) {
      const info = await new Promise((resolve) => {
        api.getUserInfo(senderID, (err, data) => {
          if (err) return resolve(null);
          resolve(data);
        });
      });
      if (info && info[senderID] && info[senderID].name) return info[senderID].name;
    }
  } catch (e) {}
  return "User_" + String(senderID).slice(-6);
}

function extractReply(data) {
  if (!data) return null;
  if (typeof data === "string" && data.length > 5) return data;
  if (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content)
    return data.choices[0].message.content;
  if (data.choices && data.choices[0] && data.choices[0].text) return data.choices[0].text;
  if (data.response) return data.response;
  if (data.text) return data.text;
  if (data.message) return data.message;
  if (data.result) return data.result;
  if (data.answer) return data.answer;
  if (data.data) return typeof data.data === "string" ? data.data : JSON.stringify(data.data, null, 2);
  return JSON.stringify(data, null, 2);
}

async function askAI(prompt) {
  const endpoints = [
    "/v1/chat/completions", "/api/chat", "/chat", "/generate",
    "/api/generate", "/api/v1/chat/completions", "/api/v1/chat",
    "/v1/chat", "/ask", "/api/ask", "/api/completions", "/gemini", "/api/gemini"
  ];

  for (const endpoint of endpoints) {
    const url = AI_BASE_URL + endpoint;
    try {
      const res = await axios.post(url, {
        model: AI_MODEL,
        messages: [{ role: "user", content: prompt }]
      }, { timeout: 45000, headers: { "Content-Type": "application/json" } });
      const txt = extractReply(res.data);
      if (txt) return txt;
    } catch (e1) {
      if (e1.response && (e1.response.status === 400 || e1.response.status === 422)) {
        try {
          const res2 = await axios.post(url, {
            model: AI_MODEL,
            prompt: prompt
          }, { timeout: 45000, headers: { "Content-Type": "application/json" } });
          const txt2 = extractReply(res2.data);
          if (txt2) return txt2;
        } catch (e2) {}
      }
    }
  }
  return null;
}

async function getYTInfo(query) {
  try {
    const { data } = await axios.get(`${YT_SEARCH}${encodeURIComponent(query)}`, { timeout: 8000 });
    const video = (data && data.result && data.result[0]) || (data && data.result && data.result.items && data.result.items[0]);
    if (video) return { url: video.url, title: video.title };
  } catch (e) {}

  try {
    const search = await yts(query);
    if (search.videos && search.videos[0]) {
      return { url: search.videos[0].url, title: search.videos[0].title };
    }
  } catch (err) {}

  return null;
}

function isYouTubeUrl(text) {
  return /(youtube\.com|youtu\.be)/i.test(text);
}

/* ─────────────────────────────────────────────
 * AUDIO DOWNLOADER
 * ───────────────────────────────────────────── */
async function downloadAudio(api, message, query) {
  const { threadID, messageID, senderID } = message;
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  let filePath = null;

  if (api.setMessageReaction) api.setMessageReaction("⌛", messageID, () => {}, true);

  try {
    const info = isYouTubeUrl(query) ? { url: query, title: "Requested Media" } : await getYTInfo(query);
    if (!info || !info.url) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, ye audio nahi mili 🥺💔", threadID, messageID);
    }

    const { data } = await axios.post(AUDIO_API, { url: info.url }, { timeout: 30000 });
    const downloadUrl =
      (data && data.result && (data.result.video || data.result.download_url || data.result.url)) ||
      (data && data.download_url);

    if (!downloadUrl) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, iska download link nahi mil raha 🥺", threadID, messageID);
    }

    filePath = path.join(cacheDir, `dewani_${senderID}_${Date.now()}.mp3`);
    const res = await axios({ url: downloadUrl, method: "GET", responseType: "stream", timeout: 60000 });

    await pipeline(res.data, fileSizeGuard(MAX_FILE_SIZE), fs.createWriteStream(filePath));

    if (api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
    await sendMsg(api, {
      body: `${OWNER_TAG}\n\n𝒀𝑬 𝑳𝑶 𝑩𝑨𝑩𝒀 𝑨𝑷𝑲𝑰👉 MP3 file tayar hai! 💖\n🎵 Title: ${info.title}`,
      attachment: fs.createReadStream(filePath)
    }, threadID, messageID);

    await removeFile(filePath);
  } catch (err) {
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    await removeFile(filePath);
    return sendMsg(api, "Jaanu server busy hai, thodi der baad try karna 🥺", threadID, messageID);
  }
}

/* ─────────────────────────────────────────────
 * VIDEO DOWNLOADER
 * ───────────────────────────────────────────── */
async function downloadVideo(api, message, query) {
  const { threadID, messageID, senderID } = message;
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  let filePath = null;

  if (api.setMessageReaction) api.setMessageReaction("⌛", messageID, () => {}, true);

  try {
    const info = isYouTubeUrl(query) ? { url: query, title: "Requested Media" } : await getYTInfo(query);
    if (!info || !info.url) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, ye video nahi mili 🥺💔", threadID, messageID);
    }

    const { data } = await axios.post(VIDEO_API, { url: info.url }, { timeout: 30000 });
    const downloadUrl =
      (data && data.result && (data.result.video || data.result.download_url || data.result.url)) ||
      (data && data.download_url);

    if (!downloadUrl) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, iska download link nahi mil raha 🥺", threadID, messageID);
    }

    filePath = path.join(cacheDir, `dewani_${senderID}_${Date.now()}.mp4`);
    const res = await axios({ url: downloadUrl, method: "GET", responseType: "stream", timeout: 60000 });

    await pipeline(res.data, fileSizeGuard(MAX_FILE_SIZE), fs.createWriteStream(filePath));

    if (api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
    await sendMsg(api, {
      body: `${OWNER_TAG}\n\n𝒀𝑬 𝑳𝑶 𝑩𝑨𝑩𝒀 𝑨𝑷𝑲𝑰👉 MP4 file tayar hai! 💖\n🎬 Title: ${info.title}`,
      attachment: fs.createReadStream(filePath)
    }, threadID, messageID);

    await removeFile(filePath);
  } catch (err) {
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    await removeFile(filePath);
    return sendMsg(api, "Jaanu server busy hai, thodi der baad try karna 🥺", threadID, messageID);
  }
}

/* ─────────────────────────────────────────────
 * AI CHAT
 * ───────────────────────────────────────────── */
async function handleAI(api, message, userMsg) {
  const { threadID, messageID, senderID } = message;

  if (api.setMessageReaction) api.setMessageReaction("❤️", messageID, () => {}, true);

  const userName = await getUserName(api, senderID);

  chatMemory[threadID] = chatMemory[threadID] || {};
  chatMemory[threadID][senderID] = chatMemory[threadID][senderID] || [];

  const userHistory = chatMemory[threadID][senderID];
  userHistory.push(`${userName}: ${userMsg}`);
  if (userHistory.length > 6) userHistory.shift();

  const historyText = userHistory.join("\n");

  const prompt = `You are Dewani.

SYSTEM INSTRUCTIONS:
• Fixed information ke answers kabhi change ya guess mat karna.

USER INFO:
• User ka naam: ${userName}

⚠️ STRICT LANGUAGE RULES (MUST FOLLOW):
1. IF the user speaks in ENGLISH, you MUST reply ONLY in ENGLISH (Do not use Roman Urdu).
2. IF the user speaks in ROMAN URDU (like "kaise ho"), you MUST reply ONLY in ROMAN URDU (Do not use English).
3. IF the user speaks in HINDI or BANGLA, reply in that exact same language.
4. NEVER mix languages. Match the user's language perfectly.

Golden Rules:
1 : Ap girlfriend jasi ho pyari or buth acha sa bat kro gyi.
2 : Koi pocha owner kon ha ya kis banya to bolna "TAHA KHAN NA BANYA".
3 : User jis language mein bole, usi language aur vibe mein reply dena 🙂.
4 : Reply playful, caring aur friendly hona chahiye 😌❤️.
5 : Reply maximum 1–2 short lines ka ho.
6 : Maximum 25–30 words mein jawab do.
7 : Emojis zarur use karo 😘❤️😌.

Chat History:
${historyText}

Dewani:`;

  try {
    const reply = await askAI(prompt);
    if (!reply) throw new Error("Koi endpoint kaam nahi kiya");

    let finalReply = reply;
    if (finalReply.length > 130) finalReply = finalReply.split(".")[0] + " 🫣";

    userHistory.push(`Dewani: ${finalReply}`);
    return sendMsg(api, finalReply, threadID, messageID);
  } catch (e) {
    console.error("[dewani AI Error]", e.message);
    return sendMsg(api, "Net issue hai baby, main thak gayi hoon 🥺", threadID, messageID);
  }
}

/* ─────────────────────────────────────────────
 * MAIN PROCESSOR
 * ───────────────────────────────────────────── */
async function processMessage(api, message, text) {
  let cleanedMsg = text;

  TRIGGER_WORDS.forEach(w => {
    const reg = new RegExp(`^${w}[\\s,!.?:-]*`, "gi");
    cleanedMsg = cleanedMsg.replace(reg, "");
  });
  cleanedMsg = cleanedMsg.trim();

  const isVideoReq = /\b(video|vdo|mp4)\b/i.test(cleanedMsg);
  const isAudioReq = /\b(song|music|audio|mp3|play|gana|gaana)\b/i.test(cleanedMsg);

  if ((isVideoReq || isAudioReq || isYouTubeUrl(cleanedMsg)) && cleanedMsg.length > 3) {
    let query = cleanedMsg
      .replace(/\b(video|vdo|mp4|song|music|audio|mp3|play|gana|gaana|dewani|bot|babu|baby|bby|jan|simi)\b/gi, "")
      .trim();
    if (isYouTubeUrl(cleanedMsg)) query = cleanedMsg;

    if (query) {
      if (isVideoReq) return downloadVideo(api, message, query);
      else return downloadAudio(api, message, query);
    }
  }

  return handleAI(api, message, cleanedMsg || text);
}

/* ─────────────────────────────────────────────
 * MODULE EXPORT — NOPREFIX ONLY
 * ───────────────────────────────────────────── */
module.exports = {
  config: {
    name: 'dewani',
    aliases: [],
    description: 'Dewani — Noprefix AI Girlfriend + YT Downloader',
    usage: 'reply to bot | bot <text> | dewani <text>',
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: false,
    permission: 'PUBLIC',
    cooldown: 2,
    category: 'FUN'
  },

  /**
   * NOPREFIX handler — har message pe chalta hai lekin filter karta hai
   * Trigger hoga jab:
   *   1. User bot ke kisi message ko reply kare
   *   2. Message "bot <kuch>" se start ho (bot ke baad text ho)
   *   3. Message "dewani <kuch>" se start ho
   * Skip hoga jab:
   *   - Sirf "bot" likha ho (bot.js handle karega)
   *   - Prefix se start ho (baqi commands handle karenge)
   *   - Bot khud ka message ho
   */
  onChat: async function ({ api, event }) {
    try {
      if (!event || !event.body) return;

      const botID =
        (api.getCurrentUserID && api.getCurrentUserID()) ||
        (global.client && global.client.botID) ||
        (global.GoatBot && global.GoatBot.botID);

      // Bot ke apne messages ignore karo
      if (botID && String(event.senderID) === String(botID)) return;

      const body = event.body.trim();
      if (!body) return;

      // Prefix commands skip karo (baqi commands handle karenge)
      const prefix =
        (global.config && global.config.prefix) ||
        (global.GoatBot && global.GoatBot.config && global.GoatBot.config.prefix) ||
        ".";
      if (body.startsWith(prefix)) return;

      // 1. Bot ke message ka reply?
      const isReplyToBot =
        event.type === "message_reply" &&
        (String(event.messageReply && event.messageReply.senderID) === String(botID) ||
         String(event.messageReply && event.messageReply.author) === String(botID));

      // 2. Trigger word ke baad actual text?
      let startsWithTrigger = false;
      for (const word of TRIGGER_WORDS) {
        const reg = new RegExp(`^${word}\\b`, "i");
        if (reg.test(body)) {
          const textAfterTrigger = body
            .replace(reg, "")
            .replace(/^[\s,!.?:-]+/, "")
            .trim();
          if (textAfterTrigger.length > 0) {
            startsWithTrigger = true;
          }
          break;
        }
      }

      if (isReplyToBot || startsWithTrigger) {
        const message = {
          threadID: event.threadID,
          messageID: event.messageID,
          senderID: event.senderID,
          author: event.author
        };
        return processMessage(api, message, body);
      }
    } catch (e) {
      console.error("[dewani onChat Error]", e.message);
    }
  }
};
