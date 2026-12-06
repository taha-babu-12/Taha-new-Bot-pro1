const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const ytSearch = require("yt-search");

const DELAY = 500;
const seen = new Map();

const API = "https://yt-mian-amir.vercel.app";
const FB_AUDIO = "https://azadx69x.is-a.dev/api/sing";
const FB_VIDEO = "https://uzairrajputapis.qzz.io/api/downloader/youtube";
const MAX_MB = 24;

const YT_RE = /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/\S+/i;

function cleanSeen() {
  const now = Date.now();
  for (const [k, t] of seen) {
    if (now - t > 300000) seen.delete(k);
  }
}

function isSeen(id) {
  if (!id) return false;
  cleanSeen();
  return seen.has(id);
}

function markSeen(id) {
  if (!id) return;
  seen.set(id, Date.now());
  cleanSeen();
}

// bold font for captions
function bold(txt) {
  const m = {a:"𝐚",b:"𝐛",c:"𝐜",d:"𝐝",e:"𝐞",f:"𝐟",g:"𝐠",h:"𝐡",i:"𝐢",j:"𝐣",k:"𝐤",l:"𝐥",m:"𝐦",n:"𝐧",o:"𝐨",p:"𝐩",q:"𝐪",r:"𝐫",s:"𝐬",t:"𝐭",u:"𝐮",v:"𝐯",w:"𝐰",x:"𝐱",y:"𝐲",z:"𝐳",A:"𝐀",B:"𝐁",C:"𝐂",D:"𝐃",E:"𝐄",F:"𝐅",G:"𝐆",H:"𝐇",I:"𝐈",J:"𝐉",K:"𝐊",L:"𝐋",M:"𝐌",N:"𝐍",O:"𝐎",P:"𝐏",Q:"𝐐",R:"𝐑",S:"𝐒",T:"𝐓",U:"𝐔",V:"𝐕",W:"𝐖",X:"𝐗",Y:"𝐘",Z:"𝐙"};
  return String(txt).split("").map(c => m[c] || c).join("");
}

function abs(u) {
  if (!u || typeof u !== "string") return null;
  if (/^https?:\/\//i.test(u)) return u;
  return API + (u.startsWith("/") ? "" : "/") + u;
}

function pickLinks(d, video) {
  const out = [];
  if (!d) return out;
  const r = d.result || d.data || d;
  const keys = video
    ? ["download_url","upstream_url","video","mp4","url","link"]
    : ["download_url","upstream_url","audio","mp3","video","url","link"];
  for (const k of keys) {
    const a = abs(d[k]);
    if (a && !out.includes(a)) out.push(a);
    const b = abs(r[k]);
    if (b && !out.includes(b)) out.push(b);
  }
  return out;
}

async function fetchInfo(url, video) {
  const fmt = video ? "360" : "mp3";
  const ep = `${API}/api/link?url=${encodeURIComponent(url)}&format=${fmt}`;

  for (let i = 0; i < 2; i++) {
    try {
      const r = await axios.get(ep, { timeout: 45000, headers: { "User-Agent": "Mozilla/5.0" } });
      const ls = pickLinks(r.data, video);
      if (ls.length) return { links: ls };
    } catch (e) {
      if (i === 1) break;
      await new Promise(x => setTimeout(x, 2000));
    }
  }

  const fb = video ? FB_VIDEO : FB_AUDIO;
  for (const u of [`${fb}?url=${encodeURIComponent(url)}`, `${fb}?link=${encodeURIComponent(url)}`]) {
    try {
      const r = await axios.get(u, { timeout: 35000, headers: { "User-Agent": "Mozilla/5.0" } });
      const ls = pickLinks(r.data, video);
      if (ls.length) return { links: ls };
    } catch (e) {}
  }

  try {
    const r = await axios.post(fb, { url, link: url }, {
      timeout: 35000,
      headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }
    });
    const ls = pickLinks(r.data, video);
    if (ls.length) return { links: ls };
  } catch (e) {}

  throw new Error("link nahi mila bhai");
}

async function dl(info, out) {
  const srcs = info.links || [];
  let last;
  for (const s of srcs) {
    try {
      await new Promise((res, rej) => {
        const w = fs.createWriteStream(out);
        axios({
          url: s, method: "GET", responseType: "stream",
          timeout: 120000, maxRedirects: 5,
          headers: { "User-Agent": "Mozilla/5.0" }
        }).then(r => {
          const ct = String(r.headers["content-type"] || "");
          if (/application\/json|text\/html/i.test(ct)) {
            r.data.destroy(); w.destroy();
            return rej(new Error("json/html aya"));
          }
          r.data.pipe(w);
          w.on("finish", res);
          w.on("error", rej);
          r.data.on("error", e => { w.destroy(); rej(e); });
        }).catch(e => { try { fs.unlinkSync(out); } catch (x) {} rej(e); });
      });
      if (fs.existsSync(out) && fs.statSync(out).size > 1024) return;
      throw new Error("khali file");
    } catch (e) {
      try { fs.unlinkSync(out); } catch (x) {}
      last = e;
    }
  }
  throw last || new Error("download fail");
}

async function deliver(api, event, message, video, isVideo) {
  const { threadID, messageID, senderID } = event;
  const cache = path.join(__dirname, "cache");
  await fs.ensureDir(cache);
  const file = path.join(cache, `play_${senderID}_${Date.now()}.${isVideo ? "mp4" : "mp3"}`);
  const reply = message?.reply ? message.reply.bind(message) : t => api.sendMessage(t, threadID, messageID);
  let wait = null;

  try {
    wait = await api.sendMessage("📥 𝐋𝐢𝐧𝐤 𝐌𝐢𝐥 𝐆𝐚𝐲𝐚, 𝐃𝐨𝐰𝐧𝐥𝐨𝐚𝐝 𝐇𝐨 𝐑𝐚𝐡𝐚 𝐇𝐚𝐢...", threadID);

    const info = await fetchInfo(video.url, isVideo);
    await dl(info, file);

    const size = fs.statSync(file).size / (1024 * 1024);
    const direct = info.links[0] || "";

    if (size > MAX_MB) {
      try { fs.unlinkSync(file); } catch (e) {}
      if (wait?.messageID && api.unsendMessage) {
        try { api.unsendMessage(wait.messageID); } catch (e) {}
      }
      return api.sendMessage(
        `╭─────────────────────╮\n     ⚠️ 𝐅𝐢𝐥𝐞 𝐓𝐨𝐨 𝐋𝐚𝐫𝐠𝐞 ⚠️\n╰─────────────────────╯\n\n` +
        `📌 Size: ${size.toFixed(2)}MB (Limit: ${MAX_MB}MB)\n\n🔗 Direct Link:\n${direct}`,
        threadID, messageID
      );
    }

    const cap =
      `╭─────────────────────╮\n     ${isVideo ? "🎬 𝐕𝐢𝐝𝐞 ✨" : "🎵 𝐀𝐮𝐝𝐢 ✨"}\n╰─────────────────────╯\n\n` +
      `📝 Title : ${String(video.title || "Unknown").slice(0, 50)}\n` +
      `👤 Artist : ${video.author?.name || "Unknown"}\n` +
      `⏱ Duration : ${video.timestamp || "N/A"}\n\n` +
      `┏━━━━━━━━━━━━━━━━━━━━━┓\n    ⚡ 𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍 ⚡\n┗━━━━━━━━━━━━━━━━━━━━━┛`;

    if (wait?.messageID && api.unsendMessage) {
      try { api.unsendMessage(wait.messageID); } catch (e) {}
    }

    api.sendMessage({
      body: cap,
      attachment: fs.createReadStream(file)
    }, threadID, err => {
      if (!err && api.setMessageReaction) api.setMessageReaction("✅", messageID, () => {}, true);
      try { fs.unlinkSync(file); } catch (e) {}
    }, messageID);

  } catch (error) {
    console.error("[play]", error.message);
    if (wait?.messageID && api.unsendMessage) {
      try { api.unsendMessage(wait.messageID); } catch (e) {}
    }
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (e) {}
    return reply(`❌ Failed: ${error.message}`);
  }
}

async function run({ api, event, message, args = [] }) {
  const msg = event || message;
  if (!msg) return;
  const { threadID, messageID } = msg;
  const prefix = global.GoatBot?.config?.prefix || global.config?.prefix || ".";
  const reply = message?.reply ? message.reply.bind(message) : t => api.sendMessage(t, threadID, messageID);

  if (!args.length) {
    return reply(
      `╭─────────────────────╮\n     🎵 𝐏𝐥𝐚𝐲 𝐁𝐨𝐭 🎵\n╰─────────────────────╯\n\n` +
      `📌 ${prefix}play <gaana> (Audio)\n📌 ${prefix}play video <gaana> (Video)\n\n` +
      `┏━━━━━━━━━━━━━━━━━━━━━┓\n    ⚡ 𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍 ⚡\n┗━━━━━━━━━━━━━━━━━━━━━┛`
    );
  }

  let input = args.join(" ").trim();
  let isVideo = false;

  const low = input.toLowerCase();
  if (low.startsWith("video ")) { isVideo = true; input = input.slice(6).trim(); }
  else if (low.startsWith("audio ")) { isVideo = false; input = input.slice(6).trim(); }

  if (!input) input = "mix";

  if (YT_RE.test(input)) {
    return deliver(api, msg, message, { url: input, title: "YouTube Media", author: { name: "Unknown" } }, isVideo);
  }

  try {
    if (api.setMessageReaction) api.setMessageReaction("⌛", messageID, () => {}, true);
    await reply(`🔎 "${input}" dhoondh raha hoon...`);

    const r = await ytSearch(input);
    const vids = ((r && r.videos) || []).filter(v => v && v.seconds > 0);
    if (!vids.length) throw new Error("kuch nahi mila");

    await deliver(api, msg, message, vids[0], isVideo);
  } catch (e) {
    if (api.setMessageReaction) api.setMessageReaction("❌", messageID, () => {}, true);
    return reply(`❌ ${e.message}\n👉 Gaane ka naam sahi likho.`);
  }
}

module.exports = {
  config: {
    name: "play",
    aliases: [],
    version: "5.0.2",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    description: "yt audio/video downloader",
    usage: "play <song> | play video <song>",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "media"
  },

  run: async ({ api, event, message, args = [] }) => run({ api, event, message, args }),
  onStart: async ({ api, event, message, args = [] }) => run({ api, event, message, args }),

  handleEvent: async ({ api, event, message }) => {
    const msg = event || message;
    if (!msg?.body || isSeen(msg.messageID)) return;
    await new Promise(r => setTimeout(r, DELAY));
    if (isSeen(msg.messageID)) return;
    markSeen(msg.messageID);
  }
};
