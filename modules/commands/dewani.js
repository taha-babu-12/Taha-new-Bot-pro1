const axios = require("axios");
const yts = require("yt-search");
const fs = require("fs-extra");
const path = require("path");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");

const RESPONSE_DELAY_MS = 1000;
const handledMessages = new Map();
const chatMemory = {};

const PRIMARY_AI_URL = "https://uzairrajputapis.qzz.io/api/ai/gemini-v2";
const FALLBACK_AI_URL = "https://azadx69x.is-a.dev/api/gemini";

const AUDIO_API = "https://azadx69x.is-a.dev/api/sing?";
const VIDEO_API = "https://uzairrajputapis.qzz.io/api/downloader/youtube";
const YT_SEARCH = "https://azadx69x.is-a.dev/api/youtube-search";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const OWNER_TAG = "»»𝐎𝐖𝐍𝐄𝐑««★™  »»𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍««";
const CREDIT_TAG = "»»𝐂𝐑𝐄𝐃𝐈𝐓««  »»𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍««";
const TRIGGER_WORDS = ["dewani", "bot"];

/* ─────────────── HELPERS ─────────────── */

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

/* ─────────────── TRIGGER ─────────────── */

function shouldTrigger(api, message) {
  const body = String(message?.body || "").trim();
  if (!body) return false;

  if (isReplyToBot(api, message)) return true;

  const withoutSymbol = body.replace(/^[*./!#-]+/, "").trim();

  if (/\bdewani\b/i.test(withoutSymbol)) return true;

  if (/^bot\b\s+\S+/i.test(withoutSymbol)) return true;

  return false;
}

/* ─────────────── HANDLED MAP ─────────────── */

function cleanupHandledMap() {
  const now = Date.now();
  for (const [key, timestamp] of handledMessages.entries()) {
    if (now - timestamp > 5 * 60 * 1000) handledMessages.delete(key);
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

/* ─────────────── MISC ─────────────── */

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
      if (info && info[senderID] && info[senderID].name) return info[senderID].name;
    }
  } catch (e) {}

  return "User_" + String(senderID).slice(-6);
}

/* ─────────────── AI ─────────────── */

function isUpstreamErrorText(text) {
  if (!text || typeof text !== "string") return true;
  const clean = text.trim().toLowerCase();
  return (
    clean.includes("i encountered an error doing what you asked") ||
    clean.includes("could you try again")
  );
}

function extractReply(data) {
  if (!data) return null;
  if (typeof data === "string" && data.trim().length > 0 && !isUpstreamErrorText(data)) {
    return data.trim();
  }

  const inner = data?.data?.data || data?.data || data?.result || data;
  if (typeof inner === "string" && inner.trim().length > 0 && !isUpstreamErrorText(inner)) {
    return inner.trim();
  }

  const candidate =
    inner?.choices?.[0]?.message?.content ||
    inner?.choices?.[0]?.text ||
    inner?.candidates?.[0]?.content?.parts?.[0]?.text ||
    inner?.response ||
    inner?.answer ||
    inner?.reply ||
    inner?.output ||
    inner?.content ||
    inner?.text ||
    (typeof inner?.message === "string" && !/success|generated/i.test(inner.message)
      ? inner.message
      : null);

  if (typeof candidate === "string" && candidate.trim().length > 0 && !isUpstreamErrorText(candidate)) {
    return candidate.trim();
  }

  return null;
}

async function askSingleEndpoint(url, prompt) {
  const attempts = [
    () => axios.get(url, { params: { prompt }, timeout: 30000 }),
    () => axios.get(url, { params: { q: prompt }, timeout: 30000 }),
    () => axios.get(url, { params: { text: prompt }, timeout: 30000 }),
    () =>
      axios.post(
        url,
        { prompt, q: prompt, text: prompt },
        { timeout: 30000, headers: { "Content-Type": "application/json" } }
      )
  ];

  for (const runAttempt of attempts) {
    try {
      const r = await runAttempt();
      const t = extractReply(r.data);
      if (t) return t;
    } catch (e) {
      console.log("[AI DEBUG]", url, "failed:", e.message, e.response?.status || "");
    }
  }

  return null;
}

async function askAI(prompt) {
  const primaryReply = await askSingleEndpoint(PRIMARY_AI_URL, prompt);
  if (primaryReply) return primaryReply;
  return askSingleEndpoint(FALLBACK_AI_URL, prompt);
}

/* ─────────────── YOUTUBE ─────────────── */

async function getYTInfo(query) {
  try {
    const base =
      YT_SEARCH.includes("?") || YT_SEARCH.endsWith("=")
        ? `${YT_SEARCH}${encodeURIComponent(query)}`
        : `${YT_SEARCH}?q=${encodeURIComponent(query)}`;
    const { data } = await axios.get(base, { timeout: 8000 });
    const list = Array.isArray(data?.result)
      ? data.result
      : Array.isArray(data?.result?.items)
      ? data.result.items
      : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.data)
      ? data.data
      : [];
    const v = list[0];
    if (v && (v.url || v.link || v.videoId)) {
      return {
        url: v.url || v.link || `https://www.youtube.com/watch?v=${v.videoId}`,
        title: v.title || query
      };
    }
  } catch (e) {}

  try {
    const s = await yts(query);
    if (s.videos && s.videos[0]) return { url: s.videos[0].url, title: s.videos[0].title };
  } catch (e) {}

  return null;
}

function isYouTubeUrl(t) {
  return /(youtube\.com|youtu\.be)/i.test(t);
}

/* ─────────────── DOWNLOAD URL EXTRACTOR ─────────────── */

function extractDownloadUrl(data, type = "audio") {
  if (!data) return null;
  if (typeof data === "string" && /^https?:\/\//i.test(data)) return data;

  const r = data?.data?.data || data?.data || data?.result || data;
  const nested = type === "audio" ? (r.audio || r.mp3) : (r.video || r.mp4);

  if (nested) {
    if (typeof nested === "string" && /^https?:\/\//i.test(nested)) return nested;
    const nestedUrl = nested.url || nested.download_url || nested.downloadUrl || nested.link;
    if (typeof nestedUrl === "string" && /^https?:\/\//i.test(nestedUrl)) return nestedUrl;
  }

  const cands = [
    r.download_url,
    r.downloadUrl,
    r.audio_url,
    r.video_url,
    r.stream_url,
    r.media_url,
    r.url,
    r.link
  ];

  for (const c of cands) {
    if (typeof c === "string" && /^https?:\/\//i.test(c)) return c;
  }
  return null;
}

/* ─────────────── FETCH MEDIA LINK ─────────────── */

async function fetchMediaLink(apiUrl, ytUrl, query, type) {
  const cleanBase = apiUrl.replace(/[?&]+$/, "");
  const encodedQuery = encodeURIComponent(query || "");
  const encodedUrl = encodeURIComponent(ytUrl || "");

  const getAttempts = [
    query ? `${cleanBase}?song=${encodedQuery}` : null,
    query ? `${cleanBase}?q=${encodedQuery}` : null,
    query ? `${cleanBase}?query=${encodedQuery}` : null,
    ytUrl ? `${cleanBase}?url=${encodedUrl}` : null,
    ytUrl ? `${cleanBase}?link=${encodedUrl}` : null
  ].filter(Boolean);

  for (const u of getAttempts) {
    try {
      const { data } = await axios.get(u, { timeout: 30000 });
      const f = extractDownloadUrl(data, type);
      if (f) return f;
    } catch (e) {
      console.log("[MEDIA DEBUG] GET failed:", u, e.message, e.response?.status || "");
    }
  }

  try {
    const { data } = await axios.post(
      cleanBase,
      { url: ytUrl, link: ytUrl, query, q: query, song: query },
      { timeout: 30000, headers: { "Content-Type": "application/json" } }
    );
    const f = extractDownloadUrl(data, type);
    if (f) return f;
  } catch (e) {
    console.log("[MEDIA DEBUG] POST failed:", e.message, e.response?.status || "");
  }

  return null;
}

/* ─────────────── AUDIO DOWNLOAD ─────────────── */

async function downloadAudio(api, message, query) {
  const { threadID, messageID, senderID } = message;
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  let filePath = null;

  if (api.setMessageReaction) api.setMessageReaction("⌛", messageID, () => {}, true);

  try {
    const info = isYouTubeUrl(query) ? { url: query, title: query } : await getYTInfo(query);
    const searchTitle = info?.title || query;
    const ytUrl = info?.url || "";

    const downloadUrl = await fetchMediaLink(AUDIO_API, ytUrl, searchTitle, "audio");

    if (!downloadUrl) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, song ka link nahi mila 🥺", threadID, messageID);
    }

    filePath = path.join(cacheDir, `dewani_audio_${senderID}_${Date.now()}.mp3`);
    const res = await axios({
      url: downloadUrl,
      method: "GET",
      responseType: "stream",
      timeout: 90000,
      maxRedirects: 5,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "*/*",
        Referer: "https://www.youtube.com/"
      }
    });

    await pipeline(res.data, fileSizeGuard(MAX_FILE_SIZE), fs.createWriteStream(filePath));

    const stat = await fs.stat(filePath);
    if (stat.size < 10000) {
      await removeFile(filePath);
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Jaanu file kharab aa gayi, dobara try karo 🥺", threadID, messageID);
    }

    if (api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
    await sendMsg(
      api,
      {
        body: `${OWNER_TAG}\n${CREDIT_TAG}\n\n𝒀𝑬 𝑳𝑶 𝑩𝑨𝑩𝒀 𝑨𝑷𝑲𝑰👉 MP3 file tayar hai! 💖\n🎵 Title: ${searchTitle}`,
        attachment: fs.createReadStream(filePath)
      },
      threadID,
      messageID
    );

    await removeFile(filePath);
  } catch (err) {
    console.error("[dewani Audio Error]", err.message);
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    await removeFile(filePath);
    return sendMsg(api, "Jaanu song download me issue aa raha hai 🥺", threadID, messageID);
  }
}

/* ─────────────── VIDEO DOWNLOAD ─────────────── */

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

    const downloadUrl = await fetchMediaLink(VIDEO_API, info.url, info.title || query, "video");
    if (!downloadUrl) {
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Maafi jaanu, video ka link nahi mila 🥺", threadID, messageID);
    }

    filePath = path.join(cacheDir, `dewani_video_${senderID}_${Date.now()}.mp4`);
    const res = await axios({
      url: downloadUrl,
      method: "GET",
      responseType: "stream",
      timeout: 90000,
      maxRedirects: 5,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "*/*",
        Referer: "https://www.youtube.com/"
      }
    });

    await pipeline(res.data, fileSizeGuard(MAX_FILE_SIZE), fs.createWriteStream(filePath));

    const stat = await fs.stat(filePath);
    if (stat.size < 10000) {
      await removeFile(filePath);
      if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
      return sendMsg(api, "Jaanu file kharab aa gayi, dobara try karo 🥺", threadID, messageID);
    }

    if (api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
    await sendMsg(
      api,
      {
        body: `${OWNER_TAG}\n${CREDIT_TAG}\n\n𝒀𝑬 𝑳𝑶 𝑩𝑨𝑩𝒀 𝑨𝑷𝑲𝑰👉 MP4 file tayar hai! 💖\n🎬 Title: ${info.title || query}`,
        attachment: fs.createReadStream(filePath)
      },
      threadID,
      messageID
    );

    await removeFile(filePath);
  } catch (err) {
    console.error("[dewani Video Error]", err.message);
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    await removeFile(filePath);
    return sendMsg(api, "Jaanu video download me issue aa raha hai 🥺", threadID, messageID);
  }
}

/* ─────────────── AI CHAT ─────────────── */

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
    if (!reply) throw new Error("AI endpoint failed");

    let finalReply = reply;
    if (finalReply.length > 130) finalReply = finalReply.split(".")[0] + " 🫣";

    userHistory.push(`Dewani: ${finalReply}`);
    return sendMsg(api, finalReply, threadID, messageID);
  } catch (e) {
    console.error("[dewani AI Error]", e.message);
    return sendMsg(api, "Net issue hai baby, main thak gayi hoon 🥺", threadID, messageID);
  }
}

/* ─────────────── MAIN ROUTER ─────────────── */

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

  const finalQueryOrText = cleanedMsg;
  if (!finalQueryOrText) return;

  const isVideoReq = /\b(video|vdo|mp4)\b/i.test(finalQueryOrText);
  const isAudioReq = /\b(song|music|audio|mp3|play|gana|gaana|bajao)\b/i.test(finalQueryOrText);

  if ((isVideoReq || isAudioReq || isYouTubeUrl(finalQueryOrText)) && finalQueryOrText.length > 2) {
    let query = finalQueryOrText
      .replace(
        /\b(video|vdo|mp4|song|music|audio|mp3|play|gana|gaana|bajao|dewani|bot|babu|baby|bby|jan|simi|sunao|suna|do)\b/gi,
        " "
      )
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

/* ─────────────── EXPORT ─────────────── */

module.exports = {
  config: {
    name: "dewani",
    description: "Dewani AI Girlfriend + YouTube Downloader (No-Prefix + Reply Trigger)",
    usage: "dewani <message | song/video name> (or reply to bot)",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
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

    await new Promise((r) => setTimeout(r, RESPONSE_DELAY_MS));
    if (wasHandled(msg.messageID)) return;
    return sendReply({ api, message: msg, usersData });
  }
};
