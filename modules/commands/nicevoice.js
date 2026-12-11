const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { pipeline } = require("stream/promises");
const { Transform } = require("stream");

const VOICE_API_URL = "https://api.omegatech.app/api/ai/Nicevoice";
const FALLBACK_AI_URL = "https://uzairrajputapis.qzz.io/api/ai/gemini-v2";
const MAX_FILE_SIZE = 25 * 1024 * 1024;

// Global state taake dewani.js bhi check kar sake ke Nicevoice ON hai ya OFF
global.NiceVoiceOverride = global.NiceVoiceOverride || {};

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
    try {
      await fs.unlink(p);
    } catch {}
  }
}

function extractText(data) {
  if (!data) return null;
  if (typeof data === "string" && data.trim()) return data.trim();
  const d = data?.data?.data || data?.data || data?.result || data;
  if (typeof d === "string" && d.trim()) return d.trim();
  return (
    d?.reply ||
    d?.response ||
    d?.answer ||
    d?.text ||
    d?.output ||
    d?.content ||
    d?.choices?.[0]?.message?.content ||
    null
  );
}

function extractAudioUrl(data) {
  if (!data) return null;
  if (typeof data === "string" && /^https?:\/\//i.test(data)) return data;
  const d = data?.data?.data || data?.data || data?.result || data;
  const cands = [
    d?.audio_url,
    d?.audioUrl,
    d?.voice_url,
    d?.voiceUrl,
    d?.tts_url,
    d?.download_url,
    d?.downloadUrl,
    d?.stream_url,
    d?.url,
    d?.link,
    typeof d?.audio === "string" ? d.audio : d?.audio?.url,
    typeof d?.voice === "string" ? d.voice : d?.voice?.url
  ];
  for (const u of cands) {
    if (typeof u === "string" && /^https?:\/\//i.test(u)) return u;
  }
  return null;
}

async function callNiceVoice(text) {
  const attempts = [
    () => axios.get(VOICE_API_URL, { params: { action: "generate", text }, timeout: 25000 }),
    () => axios.get(VOICE_API_URL, { params: { action: "tts", text }, timeout: 25000 }),
    () => axios.get(VOICE_API_URL, { params: { text }, timeout: 25000 }),
    () =>
      axios.post(
        VOICE_API_URL,
        { action: "generate", text },
        { timeout: 25000, headers: { "Content-Type": "application/json" } }
      )
  ];

  for (const fn of attempts) {
    try {
      const res = await fn();
      const audioUrl = extractAudioUrl(res.data);
      const replyText = extractText(res.data);
      if (audioUrl || replyText) {
        return { audioUrl, replyText, raw: res.data };
      }
    } catch (e) {
      console.log("[NICEVOICE DEBUG]", e.message, e.response?.status || "");
    }
  }
  return null;
}

async function getFallbackText(prompt) {
  try {
    const r = await axios.get(FALLBACK_AI_URL, { params: { prompt }, timeout: 25000 });
    return extractText(r.data);
  } catch {
    return null;
  }
}

async function sendVoiceOrText(api, message, prompt) {
  const { threadID, messageID, senderID } = message;
  const cacheDir = path.join(__dirname, "cache");
  await fs.ensureDir(cacheDir);
  let filePath = null;

  if (api.setMessageReaction) api.setMessageReaction("🎙️", messageID, () => {}, true);

  const nv = await callNiceVoice(prompt);
  const textReply =
    (nv?.replyText && !Array.isArray(nv.replyText) ? nv.replyText : null) ||
    (await getFallbackText(prompt)) ||
    "جی جانو، میں سن رہی ہوں 😘";

  if (nv?.audioUrl) {
    try {
      filePath = path.join(cacheDir, `nv_${senderID}_${Date.now()}.mp3`);
      const dl = await axios({
        url: nv.audioUrl,
        method: "GET",
        responseType: "stream",
        timeout: 60000,
        maxRedirects: 5
      });
      await pipeline(dl.data, fileSizeGuard(MAX_FILE_SIZE), fs.createWriteStream(filePath));
      const stat = await fs.stat(filePath);
      if (stat.size > 2000) {
        await sendMsg(
          api,
          { body: textReply, attachment: fs.createReadStream(filePath) },
          threadID,
          messageID
        );
        await removeFile(filePath);
        return;
      }
    } catch (e) {
      console.log("[NICEVOICE AUDIO DL ERROR]", e.message);
    }
    await removeFile(filePath);
  }

  return sendMsg(api, textReply, threadID, messageID);
}

function isNiceVoiceOn(threadID) {
  return Boolean(global.NiceVoiceOverride && global.NiceVoiceOverride[threadID]);
}

function setNiceVoice(threadID, enabled) {
  global.NiceVoiceOverride[threadID] = Boolean(enabled);
}

module.exports = {
  config: {
    name: "nicevoice",
    description: "Separate NiceVoice controller that overrides Dewani when ON",
    usage: "nicevoice on | nicevoice off | nicevoice <message>",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: false,
    permission: "PUBLIC",
    cooldown: 2,
    category: "AI"
  },

  isNiceVoiceOn,
  setNiceVoice,

  run: async function ({ api, message, args }) {
    const { threadID, messageID } = message;
    const raw = (args && args.length ? args.join(" ") : message?.body || "")
      .replace(/^(nicevoice|voice)\b/i, "")
      .trim();

    if (/^on$/i.test(raw)) {
      setNiceVoice(threadID, true);
      return sendMsg(api, "NiceVoice ON ہو گیا! اب دیوانی کے بجائے میں ریپلائی کروں گی 🎙️❤️", threadID, messageID);
    }

    if (/^off$/i.test(raw)) {
      setNiceVoice(threadID, false);
      return sendMsg(api, "NiceVoice OFF ہو گیا! اب دیوانی نارمل چیٹ ریپلائی کرے گی ❤️", threadID, messageID);
    }

    const prompt = raw || "Assalamualaikum";
    return sendVoiceOrText(api, message, prompt);
  },

  handleEvent: async function ({ api, message, event }) {
    const msg = message || event;
    if (!msg || !msg.body || !msg.threadID) return;

    const body = String(msg.body).trim();
    const clean = body.replace(/^[*./!#-]+/, "").trim();

    if (/^(nicevoice|voice)\s+on$/i.test(clean)) {
      setNiceVoice(msg.threadID, true);
      return sendMsg(api, "NiceVoice ON ہو گیا! اب دیوانی کے بجائے میں ریپلائی کروں گی 🎙️❤️", msg.threadID, msg.messageID);
    }

    if (/^(nicevoice|voice)\s+off$/i.test(clean)) {
      setNiceVoice(msg.threadID, false);
      return sendMsg(api, "NiceVoice OFF ہو گیا! اب دیوانی نارمل چیٹ ریپلائی کرے گی ❤️", msg.threadID, msg.messageID);
    }

    // Sirf tab reply kare jab is thread mein NiceVoice ON ho
    if (!isNiceVoiceOn(msg.threadID)) return;

    // Bot ke apne messages ignore karein
    const botID =
      (api && typeof api.getCurrentUserID === "function" && api.getCurrentUserID()) ||
      global.GoatBot?.botID ||
      null;
    if (botID && String(msg.senderID) === String(botID)) return;

    return sendVoiceOrText(api, msg, clean || body);
  }
};
