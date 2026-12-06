const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs-extra");
const path = require("path");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");

const RESPONSE_DELAY_MS = 1000;
const handledMessages = new Map();
const chatMemory = {};

const AI_BASE_URL = "https://taha-ai-api-4o67.onrender.com";
const AI_MODEL = "gemini-3.5-flash";

const AUDIO_API = "https://azadx69x.is-a.dev/api/sing?";
const VIDEO_API = "https://uzairrajputapis.qzz.io/api/downloader/youtube";
const YT_SEARCH = "https://azadx69x.is-a.dev/api/youtube-search";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const OWNER_TAG = "»»𝐎𝐖𝐍𝐄𝐑««★™  »»𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍««";
const CREDIT_TAG = "»»𝐂𝐑𝐄𝐃𝐈𝐓««  »»𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭««";
const TRIGGER_WORDS = ["dewani", "bot"];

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

function isReplyToBot(api, message) {
  if (!message || !message.messageReply) return false;
  const botID = getBotID(api);
  const replySender =
    message.messageReply.senderID ||
    message.messageReply.sender_id ||
    message.messageReply.author ||
    message.messageReply.userID ||
    "";
  if (!botID || !replySender) return Boolean(message.messageReply);
  return String(replySender) === String(botID);
}

function isStandaloneBotWord(text) {
  const clean = String(text || "").replace(/^[*./!#-]+/, "").trim();
  return /^bot\s*[.!?]*$/i.test(clean);
}

function shouldTrigger(api, message) {
  const body = String(message?.body || "").trim();
  if (!body) return false;
  if (isReplyToBot(api, message)) return true;

  const withoutSymbol = body.replace(/^[*./!#-]+/, "").trim();

  // Sirf akela "bot" likha ho to dewani ignore karegi
  if (isStandaloneBotWord(withoutSymbol)) return false;

  // "dewani" kisi bhi form me ho ya "bot" ke saath kuch likha ho to trigger hoga
  const hasDewani = /\bdewani\b/i.test(withoutSymbol);
  const hasBotWithText = /\bbot\b/i.test(withoutSymbol) && !isStandaloneBotWord(withoutSymbol);

  return hasDewani || hasBotWithText;
}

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

async function getUserName(api, message, usersData) {
  const senderID = message.senderID;
  try {
    if (usersData && usersData.getName) {
      const name = await usersData.getName(senderID);
      if (name) return name;
    }
  } catch (e) {}

  try {
    if (api && api.getUserInfo) {
      const info = await new Promise((resolve) => {
        api.getUserInfo(senderID, (err, data) => {
          if (err) return resolve(null);
          resolve(data);
        });
      });
      if (info && info[senderID] && info[senderID].name) {
        return info[senderID].name;
      }
    }
  } catch (e) {}

  return "User_" + String(senderID).slice(-6);
}

function extractReply(data) {
  if (!data) return null;
  if (typeof data === "string" && data.length > 5) return data;
  if (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) {
    return data.choices[0].message.content;
  }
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
    const baseSearch = YT_SEARCH.endsWith("=") || YT_SEARCH.endsWith("?")
      ? `${YT_SEARCH}${encodeURIComponent(query)}`
      : `${YT_SEARCH}?q=${encodeURIComponent(query)}`;
    const { data } = await axios.get(baseSearch, { timeout: 8000 });
    const list = Array.isArray(data?.result)
      ? data.result
      : Array.isArray(data?.result?.items)
        ? data.result.items
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.data)
            ? data.data
            : [];
    const video = list[0];
    if (video && (video.url || video.link || video.videoId)) {
      return {
        url: video.url || video.link || `https://www.youtube.com/watch?v=${video.videoId}`,
        title: video.title || query
      };
    }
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

function extractDownloadUrl(data, type = "audio") {
  if (!data) return null;
  if (typeof data === "string" && /^https?:\/\//i.test(data)) return data;

  const r = data.result || data.data || data;
  const candidates = type === "video"
    ? [
        r.video, r.mp4, r.download_url, r.downloadUrl, r.url, r.link,
        data.video, data.mp4, data.download_url, data.downloadUrl, data.url, data.link
      ]
    : [
        r.audio, r.mp3, r.download_url, r.downloadUrl, r.url, r.link, r.video,
        data.audio, data.mp3, data.download_url, data.downloadUrl, data.url, data.link, data.video
      ];

  for (const c of candidates) {
    if (typeof c === "string" && /^https?:\/\//i.test(c)) return c;
  }
  return null;
}

async function fetchMediaLink(apiUrl, ytUrl, query, type) {
  const cleanBase = apiUrl.replace(/[?&]+$/, "");
  const getAttempts = [
    `${cleanBase}?url=${encodeURIComponent(ytUrl)}`,
    `${cleanBase}?link=${encodeURIComponent(ytUrl)}`,
    `${cleanBase}?q=${encodeURIComponent(query)}`
  ];

  for (const getUrl of getAttempts) {
    try {
      const { data } = await axios.get(getUrl, { timeout: 30000 });
      const found = extractDownloadUrl(data, type);
      if (found) return found;
    } catch (e) {}
  }

  try {
    const { data } = await axios.post(cleanBase, { url: ytUrl, link: ytUrl, query }, {
      timeout: 30000,
      headers: { "Content-Type": "application/json" }
    });
    const found = extractDownloadUrl(data, type);
    if (found) return found;
  } catch (e) {}

  return null;
}

async function downloadAudio(api, message, query) {
  const { threadID, messageID, senderID } = message;
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  let filePath = null;

  if (api.setMessageReaction) api.setMessageReaction("⌛", messageID, () => {}, true);

  try {
    const info = isYouTubeUrl(query) ? { url: query, title: query } : await getYTInfo(query);
    if (!info || !info.url) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, ye song nahi mila 🥺💔", threadID, messageID);
    }

    const downloadUrl = await fetchMediaLink(AUDIO_API, info.url, query, "audio");
    if (!downloadUrl) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, song API se link nahi mil raha 🥺", threadID, messageID);
    }

    filePath = path.join(cacheDir, `dewani_${senderID}_${Date.now()}.mp3`);
    const res = await axios({
      url: downloadUrl,
      method: "GET",
      responseType: "stream",
      timeout: 60000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    await pipeline(res.data, fileSizeGuard(MAX_FILE_SIZE), fs.createWriteStream(filePath));

    if (api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
    await sendMsg(api, {
      body: `${OWNER_TAG}\n${CREDIT_TAG}\n\n𝒀𝑬 𝑳𝑶 𝑩𝑨𝑩𝒀 𝑨𝑷𝑲𝑰👉 MP3 file tayar hai! 💖\n🎵 Title: ${info.title}`,
      attachment: fs.createReadStream(filePath)
    }, threadID, messageID);

    await removeFile(filePath);
  } catch (err) {
    console.error("[dewani Audio Error]", err.message);
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    await removeFile(filePath);
    return sendMsg(api, "Jaanu song download me issue aa raha hai, thodi der baad try karna 🥺", threadID, messageID);
  }
}

async function downloadVideo(api, message, query) {
  const { threadID, messageID, senderID } = message;
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  let filePath = null;

  if (api.setMessageReaction) api.setMessageReaction("⌛", messageID, () => {}, true);

  try {
    const info = isYouTubeUrl(query) ? { url: query, title: query } : await getYTInfo(query);
    if (!info || !info.url) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, ye video nahi mili 🥺💔", threadID, messageID);
    }

    const downloadUrl = await fetchMediaLink(VIDEO_API, info.url, query, "video");
    if (!downloadUrl) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, video API se link nahi mil raha 🥺", threadID, messageID);
    }

    filePath = path.join(cacheDir, `dewani_${senderID}_${Date.now()}.mp4`);
    const res = await axios({
      url: downloadUrl,
      method: "GET",
      responseType: "stream",
      timeout: 60000,
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    await pipeline(res.data, fileSizeGuard(MAX_FILE_SIZE), fs.createWriteStream(filePath));

    if (api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
    await sendMsg(api, {
      body: `${OWNER_TAG}\n${CREDIT_TAG}\n\n𝒀𝑬 𝑳𝑶 𝑩𝑨𝑩𝒀 𝑨𝑷𝑲𝑰👉 MP4 file tayar hai! 💖\n🎬 Title: ${info.title}`,
      attachment: fs.createReadStream(filePath)
    }, threadID, messageID);

    await removeFile(filePath);
  } catch (err) {
    console.error("[dewani Video Error]", err.message);
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    await removeFile(filePath);
    return sendMsg(api, "Jaanu video download me issue aa raha hai, thodi der baad try karna 🥺", threadID, messageID);
  }
}

async function handleAI(api, message, userMsg, usersData) {
  const { threadID, messageID, senderID } = message;

  if (api.setMessageReaction) api.setMessageReaction("❤️", messageID, () => {}, true);

  const userName = await getUserName(api, message, usersData);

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

async function sendReply({ api, message, usersData, customText }) {
  if (!message) return;
  const botID = getBotID(api);
  if (botID && String(message.senderID) === String(botID)) return;

  const { messageID, body } = message;
  if (wasHandled(messageID)) return;

  const rawInput = typeof customText === "string" ? customText : String(body || "");
  if (!customText && !shouldTrigger(api, message)) return;

  markHandled(messageID);

  let cleanedMsg = rawInput.replace(/^[*./!#-]+/, "").trim();
  TRIGGER_WORDS.forEach((w) => {
    cleanedMsg = cleanedMsg.replace(new RegExp(`\\b${w}\\b[:,.!?-]*`, "gi"), " ");
  });
  cleanedMsg = cleanedMsg.replace(/\s+/g, " ").trim();

  const finalQueryOrText = cleanedMsg || rawInput.trim();
  const isVideoReq = /\b(video|vdo|mp4)\b/i.test(finalQueryOrText);
  const isAudioReq = /\b(song|music|audio|mp3|play|gana|gaana)\b/i.test(finalQueryOrText);

  if ((isVideoReq || isAudioReq || isYouTubeUrl(finalQueryOrText)) && finalQueryOrText.length > 2) {
    let query = finalQueryOrText
      .replace(/\b(video|vdo|mp4|song|music|audio|mp3|play|gana|gaana|dewani|bot|babu|baby|bby|jan|simi)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (isYouTubeUrl(finalQueryOrText)) query = finalQueryOrText;

    if (query) {
      if (isVideoReq) return downloadVideo(api, message, query);
      return downloadAudio(api, message, query);
    }
  }

  return handleAI(api, message, finalQueryOrText, usersData);
}

module.exports = {
  config: {
    name: "dewani",
    description: "Dewani AI Girlfriend + YouTube Downloader (No-Prefix + Reply Trigger)",
    usage: "dewani <message | song/video name> (or reply to bot)",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: false,
    permission: "PUBLIC",
    cooldown: 2,
    category: "FUN"
  },

  run: async function ({ api, message, args, usersData }) {
    const text = args && args.length > 0 ? args.join(" ") : message?.body;
    return sendReply({ api, message, usersData, customText: text });
  },

  handleEvent: async function ({ api, message, event, usersData }) {
    const msg = message || event;
    if (!msg?.body || wasHandled(msg.messageID)) return;
    if (!shouldTrigger(api, msg)) return;

    await new Promise((resolve) => setTimeout(resolve, RESPONSE_DELAY_MS));
    if (wasHandled(msg.messageID)) return;
    return sendReply({ api, message: msg, usersData });
  }
};
