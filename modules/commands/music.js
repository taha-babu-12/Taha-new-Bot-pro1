const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { execFile } = require("child_process");

// ══════════════════════════════════════════════════════════════
// CONFIGURATION & CONSTANTS
// ══════════════════════════════════════════════════════════════
const API_BASE = (process.env.MUSIC_API || "https://jabed-youtube-music-api-2.onrender.com").replace(/\/+$/, "");
const MAX_DURATION = 15 * 60; 
const MAX_SIZE = 25 * 1024 * 1024; 
const API_TIMEOUT = 120000;
const PICK_COUNT = 5;
const MAX_TRIES = 3;
const SC_MIN_SCORE = 0.4;
const BIN_MAX_AGE = 3 * 24 * 3600 * 1000;
const CACHE_DIR = path.join(__dirname, "cache");
const YT_CACHE = path.join(CACHE_DIR, "ytdlp-cache");

// Ensure cache directories exist
if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
if (!fs.existsSync(YT_CACHE)) fs.mkdirSync(YT_CACHE, { recursive: true });

// Rotation map for songs
const rotation = new Map();

/* ══════════════════════════════════════════════════════════════
   HELPERS
   ══════════════════════════════════════════════════════════════ */
function normalize(str) {
    return String(str || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
}

function similarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
        const cur = [i];
        for (let j = 1; j <= n; j++) {
            cur[j] = Math.min(
                prev[j] + 1,
                cur[j - 1] + 1,
                prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
        prev = cur;
    }
    return 1 - prev[n] / Math.max(m, n);
}

function matchScore(item, query) {
    const nq = normalize(query);
    const title = normalize(item.title);
    const artist = normalize(item.author && item.author.name);
    let score = Math.max(
        similarity(nq, title),
        similarity(nq, title + artist),
        similarity(nq, artist + title)
    );
    if (nq && title.includes(nq)) score = Math.max(score, 0.85);
    return score;
}

function rankItems(items, query) {
    return items
        .map(v => ({ v, s: matchScore(v, query) }))
        .sort((a, b) => b.s - a.s)
        .map(x => x.v);
}

function toSeconds(d) {
    if (d == null || d === "") return 0;
    if (typeof d === "number") return d > 100000 ? Math.round(d / 1000) : d;
    const s = String(d).trim();
    if (/^\d+$/.test(s)) return toSeconds(Number(s));
    const parts = s.split(":").map(Number);
    if (parts.some(isNaN)) return 0;
    return parts.reduce((acc, x) => acc * 60 + x, 0);
}

function idFromUrl(u) {
    const m = String(u || "").match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/)([\w-]{11})/);
    return m ? m[1] : null;
}

function extractItems(data) {
    let arr = Array.isArray(data) ? data : (data && (data.results || data.items || data.videos || data.data || data.result || data.songs)) || [];
    if (!Array.isArray(arr)) arr = [];
    return arr.map(x => {
        if (!x || typeof x !== "object") return null;
        const id = x.id || x.videoId || x.video_id || idFromUrl(x.url || x.link || x.webpage_url);
        const authorRaw = x.author || x.channel || x.uploader || x.artist || "";
        return {
            id,
            title: x.title || x.name || "",
            author: { name: typeof authorRaw === "object" ? (authorRaw.name || "") : String(authorRaw) },
            seconds: toSeconds(x.seconds ?? x.duration ?? x.lengthSeconds ?? x.duration_seconds)
        };
    }).filter(x => x && x.id && /^[\w-]{11}$/.test(String(x.id)));
}

async function apiSearch(query) {
    const res = await axios.get(`${API_BASE}/api/search`, {
        params: { q: query },
        timeout: API_TIMEOUT
    });
    return extractItems(res.data);
}

function extFromType(ct) {
    const t = String(ct || "").toLowerCase();
    if (t.includes("mpeg") || t.includes("mp3")) return "mp3";
    if (t.includes("mp4") || t.includes("m4a") || t.includes("aac")) return "m4a";
    if (t.includes("webm")) return "webm";
    if (t.includes("ogg") || t.includes("opus")) return "ogg";
    if (t.includes("wav")) return "wav";
    return "m4a";
}

async function apiDownloadAudio(videoId, base) {
    const res = await axios.get(`${API_BASE}/api/stream`, {
        params: { v: videoId, type: "audio" },
        responseType: "arraybuffer",
        timeout: API_TIMEOUT,
        maxContentLength: MAX_SIZE * 2,
        validateStatus: () => true
    });

    const ct = String(res.headers["content-type"] || "");
    const buf = Buffer.from(res.data);

    if (/json|text/i.test(ct)) {
        let j = null;
        try { j = JSON.parse(buf.toString("utf8")); } catch (_) { }
        const link = j && (j.url || j.audioUrl || j.audio_url || j.downloadUrl || j.download_url || j.link);
        if (res.status < 400 && typeof link === "string" && /^https?:\/\//i.test(link)) {
            const r2 = await axios.get(link, {
                responseType: "arraybuffer",
                timeout: API_TIMEOUT,
                maxContentLength: MAX_SIZE * 2,
                headers: { "User-Agent": "Mozilla/5.0" }
            });
            const file = `${base}.${extFromType(r2.headers["content-type"])}`;
            fs.writeFileSync(file, Buffer.from(r2.data));
            return file;
        }
        throw new Error(j?.message || "API error");
    }

    const file = `${base}.${extFromType(ct)}`;
    fs.writeFileSync(file, buf);
    return file;
}

function cleanup(base) {
    try {
        const prefix = path.basename(base) + ".";
        const files = fs.readdirSync(CACHE_DIR);
        for (const f of files) {
            if (f.startsWith(prefix)) fs.unlinkSync(path.join(CACHE_DIR, f));
        }
    } catch (_) { }
}

function convertToMp3(input, output) {
    return new Promise(resolve => {
        execFile("ffmpeg", ["-y", "-i", input, "-vn", "-acodec", "libmp3lame", "-b:a", "128k", output],
            err => resolve(!err && fs.existsSync(output) && fs.statSync(output).size > 0)
        );
    });
}

async function deliver(api, threadID, messageID, base, rawPath) {
    if (!fs.existsSync(rawPath) || fs.statSync(rawPath).size === 0) throw new Error("Downloaded file is empty.");
    
    const mp3Path = `${base}.mp3`;
    const converted = rawPath.endsWith(".mp3") ? false : await convertToMp3(rawPath, mp3Path);
    const sendPath = converted ? mp3Path : rawPath;

    if (fs.statSync(sendPath).size > MAX_SIZE) throw new Error("File exceeds 25MB limit.");

    return new Promise((resolve, reject) => {
        api.sendMessage({
            attachment: fs.createReadStream(sendPath)
        }, threadID, (err) => {
            if (err) reject(err);
            else resolve();
        }, messageID);
    });
}

function rotKey(threadID, query) {
    return `${threadID}|${String(query).toLowerCase().replace(/\s+/g, " ").trim()}`;
}

function planOrder(key, candidates) {
    let st = rotation.get(key);
    if (!st) {
        if (rotation.size > 300) rotation.delete(rotation.keys().next().value);
        st = { used: new Set(), last: null };
        rotation.set(key, st);
    }
    let pool = candidates.filter(c => !st.used.has(c.id));
    if (!pool.length) {
        st.used.clear();
        pool = candidates.filter(c => c.id !== st.last);
        if (!pool.length) pool = candidates.slice();
    }
    const shuffled = pool.sort(() => Math.random() - 0.5);
    return { st, order: [...shuffled] };
}

/* ══════════════════════════════════════════════════════════════
   COMMAND MODULE
   ══════════════════════════════════════════════════════════════ */
module.exports = {
  config: {
    name: "music",
    aliases: ["ms"],
    version: "1.0.0",
    description: "Search and send the closest matching song as audio",
    usage: "{prefix}music [song name]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "UTILITY"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID } = message;
    const query = args.join(" ").trim();

    if (!query) {
      return api.sendMessage("🎵 Please provide a song name.\nExample: #music believer", threadID, messageID);
    }

    try {
      api.setMessageReaction("⏳", messageID);
      
      const items = await apiSearch(query);
      if (!items || items.length === 0) {
        api.setMessageReaction("❌", messageID);
        return api.sendMessage("❌ No songs found.", threadID, messageID);
      }

      const shortItems = items.filter(v => v.seconds > 0 && v.seconds <= MAX_DURATION);
      const candidates = rankItems(shortItems.length ? shortItems : items, query).slice(0, PICK_COUNT);

      const key = rotKey(threadID, query);
      const { st, order } = planOrder(key, candidates);

      let lastError = null;

      for (const item of order.slice(0, MAX_TRIES)) {
        const base = path.join(CACHE_DIR, `music_${Date.now()}_${senderID}`);
        try {
          const rawPath = await apiDownloadAudio(item.id, base);
          await deliver(api, threadID, messageID, base, rawPath);
          
          st.used.add(item.id);
          st.last = item.id;
          
          api.setMessageReaction("🎵", messageID);
          cleanup(base);
          return; // Success
        } catch (err) {
          lastError = err;
          cleanup(base);
        }
      }

      api.setMessageReaction("❌", messageID);
      return api.sendMessage(`❌ Failed to download song: ${lastError?.message || "Unknown error"}`, threadID, messageID);

    } catch (error) {
      global.logger.error(`Error in music command: ${error.message}`);
      api.setMessageReaction("❌", messageID);
      return api.sendMessage("❌ An error occurred while processing your request.", threadID, messageID);
    }
  }
};
