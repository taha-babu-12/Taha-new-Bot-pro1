const axios = require("axios");
const { createCanvas, loadImage } = require("canvas");
const fs = require("fs");
const path = require("path");

// Profile Picture Token (classic fallback — usually works fine)
const FALLBACK_GRAPH_TOKEN = '6628568379%7Cc1e620fa708a1d5696fb991c1bde5662';

// Safe Gender Normalizer (won't crash if global.gender missing or invalid)
const normalizeGender = (global.gender && typeof global.gender.normalizeGender === 'function')
  ? global.gender.normalizeGender
  : (gender) => {
      if (gender === 1 || gender === "FEMALE" || gender === "female") return "FEMALE";
      if (gender === 2 || gender === "MALE" || gender === "male") return "MALE";
      return null;
    };

// Safe image loader — falls back to placeholder if avatar fails
const PLACEHOLDER_AVATAR = "https://i.imgur.com/6Q3LkKx.png";
const safeLoadImage = async (url) => {
  try {
    return await loadImage(url);
  } catch (e) {
    try {
      return await loadImage(PLACEHOLDER_AVATAR);
    } catch (e2) {
      // Last resort — draw a blank image
      const blank = createCanvas(240, 240);
      const bctx = blank.getContext("2d");
      bctx.fillStyle = "#333";
      bctx.fillRect(0, 0, 240, 240);
      return blank;
    }
  }
};

module.exports = {
  config: {
    name: "pair2",
    aliases: ["gf", "bf", "love", "crush", "couple"],
    version: "1.0.0",
    description: "Find your perfect match or pair with someone!",
    usage: "{prefix}pair2 [mention] OR {prefix}pair2",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 10,
    category: "FUN"
  },

  run: async function({ api, message }) {
    const { threadID, messageID, senderID, mentions } = message;

    try {
      // ─── 1. Get Sender Info (with guard) ───
      const senderInfo = await api.getUserInfo(senderID);
      const senderData = senderInfo && senderInfo[senderID];
      if (!senderData) {
        return api.sendMessage("❌ User info nahi mili. Try again.", threadID, messageID);
      }
      const senderName = senderData.name || "Unknown";
      const senderGender = normalizeGender(senderData.gender);

      const threadInfo = await api.getThreadInfo(threadID);

      let targetID;
      let targetName;
      const isMentioned = !!(mentions && Object.keys(mentions).length > 0);

      // ─── 2. Determine Target ───
      if (isMentioned) {
        targetID = Object.keys(mentions)[0];
        const rawMention = mentions[targetID];
        targetName = typeof rawMention === 'string'
          ? rawMention.replace(/@/g, "").trim()
          : (rawMention && rawMention.name) ? rawMention.name : "Unknown";

        if (targetID === senderID) {
          return api.sendMessage("😅 Khud se match nahi kar sakte! Kisi aur ko mention karo.", threadID, messageID);
        }
      } else {
        // Auto-pick based on opposite gender
        const targetGenderType = senderGender === "FEMALE" ? "MALE" : "FEMALE";
        let potentialMatches = [];

        if (Array.isArray(threadInfo?.userInfo)) {
          for (const user of threadInfo.userInfo) {
            if (user.id === senderID) continue;
            const userGender = normalizeGender(user.gender);
            if (userGender === targetGenderType) {
              potentialMatches.push({ id: user.id, name: user.name || "Unknown" });
            }
          }
        }

        // Fallback: any other user in group
        if (potentialMatches.length === 0 && Array.isArray(threadInfo?.userInfo)) {
          potentialMatches = threadInfo.userInfo
            .filter(u => u.id !== senderID)
            .map(u => ({ id: u.id, name: u.name || "Unknown" }));
        }

        // Still empty → abort cleanly
        if (potentialMatches.length === 0) {
          return api.sendMessage("❌ Is group main koi match nahi mila. Kisi ko mention karo!", threadID, messageID);
        }

        const randomMatch = potentialMatches[Math.floor(Math.random() * potentialMatches.length)];
        targetID = randomMatch.id;
        targetName = randomMatch.name;
      }

      // ─── 3. Prepare Canvas ───
      const width = 1200;
      const height = 750;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext("2d");

      // Background
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "#0a0f1e");
      gradient.addColorStop(0.3, "#1a2639");
      gradient.addColorStop(1, "#1e2a3a");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      // Star dust
      ctx.globalAlpha = 0.4;
      for (let i = 0; i < 100; i++) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(Math.random() * width, Math.random() * height, Math.random() * 2 + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Title (valid font family)
      ctx.font = 'bold 60px Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 15;
      ctx.fillText('✦ SOULMATES ✦', width / 2 - 240, 70);
      ctx.shadowBlur = 0;

      // ─── 4. Load Avatars Safely ───
      const getAvatarUrl = (id) =>
        `https://graph.facebook.com/${id}/picture?height=720&width=720&access_token=${FALLBACK_GRAPH_TOKEN}`;

      const [senderImg, targetImg] = await Promise.all([
        safeLoadImage(getAvatarUrl(senderID)),
        safeLoadImage(getAvatarUrl(targetID))
      ]);

      const drawAvatar = (img, x, y) => {
        const size = 240;
        ctx.save();
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 30;
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size / 2 + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, x, y, size, size);
        ctx.restore();
      };

      drawAvatar(senderImg, 150, 180);
      drawAvatar(targetImg, width - 390, 180);

      // ─── 5. Name Plates ───
      const drawPlate = (name, x, y) => {
        const pWidth = 300;
        const pHeight = 65;
        ctx.fillStyle = 'rgba(26, 26, 46, 0.9)';
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 3;
        ctx.fillRect(x, y, pWidth, pHeight);
        ctx.strokeRect(x, y, pWidth, pHeight);

        ctx.font = 'bold 30px Arial, sans-serif';
        ctx.fillStyle = '#ffd700';
        // Truncate if name too long
        let displayName = name;
        const maxWidth = pWidth - 30;
        if (ctx.measureText(displayName).width > maxWidth) {
          while (displayName.length > 3 && ctx.measureText(displayName + "...").width > maxWidth) {
            displayName = displayName.slice(0, -1);
          }
          displayName += "...";
        }
        const txtW = ctx.measureText(displayName).width;
        ctx.fillText(displayName, x + (pWidth - txtW) / 2, y + 42);
      };

      drawPlate(senderName, 120, 460);
      drawPlate(targetName, width - 420, 460);

      // ─── 6. Heart + Percentage ───
      const lovePercent = isMentioned
        ? (Math.floor(Math.random() * 11) + 90)
        : (Math.floor(Math.random() * 31) + 70);

      const cx = width / 2, cy = 330, s = 80;
      ctx.fillStyle = '#ff4757';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.bezierCurveTo(cx - s, cy - s, cx - s * 1.5, cy + s / 2, cx, cy + s);
      ctx.bezierCurveTo(cx + s * 1.5, cy + s / 2, cx + s, cy - s, cx, cy);
      ctx.fill();

      ctx.font = 'bold 35px Arial, sans-serif';
      ctx.fillStyle = '#ffd700';
      ctx.fillText(`♡ ${lovePercent}% MATCH ♡`, width / 2 - 150, 570);

      // ─── 7. Save and Send ───
      const cacheDir = path.join(__dirname, "cache");
      if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
      const cachePath = path.join(cacheDir, `pair_${Date.now()}.png`);

      fs.writeFileSync(cachePath, canvas.toBuffer("image/png"));

      const bodyText =
        `🦋 𝗬𝗼𝘂𝗿 ${isMentioned ? "𝗖𝗵𝗼𝘀𝗲𝗻" : "𝗥𝗮𝗻𝗱𝗼𝗺"} 𝗠𝗮𝘁𝗰𝗵 \n\n` +
        `🌸 𝐘𝐎𝐔𝐑 𝐏𝐄𝐑𝐅𝐄𝐂𝐓 𝐒𝐎𝐔𝐋𝐌𝐀𝐓𝐄 🕊️\n\n` +
        `🎀 𝗬𝗼𝘂: ${senderName}\n` +
        `🎀 𝗠𝗮𝘁𝗰𝗵: ${targetName}\n` +
        `━━━━━━━━━━━━━━━━━━━━━\n` +
        `🎀 𝗖𝗼𝗺𝗽𝗮𝘁𝗶𝗯𝗶𝗹𝗶𝘁𝘆: ${lovePercent}% 🦋\n` +
        `━━━━━━━━━━━━━━━━━━━━━`;

      return api.sendMessage(
        {
          body: bodyText,
          attachment: fs.createReadStream(cachePath),
          mentions: [{ tag: targetName, id: targetID }]
        },
        threadID,
        (err) => {
          if (!err) {
            try { api.setMessageReaction("❤️", messageID); } catch (e) {}
          }
          // Cleanup
          try { if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath); } catch (e) {}
        },
        messageID
      );

    } catch (error) {
      // Safe logger + detailed error message
      (global.logger || console).error(`[pair2] FULL ERROR: ${error.message}`);
      (global.logger || console).error(error.stack);
      return api.sendMessage(
        `❌ Error in pair2:\n${error.message}`,
        threadID,
        messageID
      );
    }
  }
};
