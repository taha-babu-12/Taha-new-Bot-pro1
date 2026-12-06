const axios = require("axios");
const { createCanvas, loadImage, registerFont } = require("canvas");
const fs = require("fs");
const path = require("path");

// Profile Picture Token
const FALLBACK_GRAPH_TOKEN = '6628568379%7Cc1e620fa708a1d5696fb991c1bde5662';

// Gender Normalization Utility
const { normalizeGender } = global.gender || { 
    normalizeGender: (gender) => {
        if (gender === 1 || gender === "FEMALE" || gender === "female") return "FEMALE";
        if (gender === 2 || gender === "MALE" || gender === "male") return "MALE";
        return null;
    }
};

module.exports = {
  config: {
    name: "pair2",
    aliases: ["gf", "bf", "love", "crush", "couple"],
    version: "1.0.0",
    description: "Find your perfect match or pair with someone!",
    usage: "{prefix}pair2 [mention] OR {prefix}pair2",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 10,
    category: "FUN"
  },

  run: async function({ api, message }) {
    const { threadID, messageID, senderID, mentions } = message;

    try {
      // 1. Get Sender and Target Info
      const senderInfo = await api.getUserInfo(senderID);
      const senderName = senderInfo[senderID].name;
      const senderGender = normalizeGender(senderInfo[senderID].gender);

      let targetID;
      let targetName;

      const threadInfo = await api.getThreadInfo(threadID);

      if (mentions && Object.keys(mentions).length > 0) {
        targetID = Object.keys(mentions)[0];
        targetName = mentions[targetID].replace(/@/g, "").trim();
      } else {
        // Find match based on opposite gender
        const targetGenderType = senderGender === "FEMALE" ? "MALE" : "FEMALE";
        let potentialMatches = [];

        if (Array.isArray(threadInfo.userInfo)) {
          for (const user of threadInfo.userInfo) {
            if (user.id === senderID) continue;
            const userGender = normalizeGender(user.gender);
            if (userGender === targetGenderType) {
              potentialMatches.push({ id: user.id, name: user.name });
            }
          }
        }

        // Fallback if no opposite gender found
        if (potentialMatches.length === 0) {
          potentialMatches = threadInfo.userInfo.filter(u => u.id !== senderID);
        }

        const randomMatch = potentialMatches[Math.floor(Math.random() * potentialMatches.length)];
        targetID = randomMatch.id;
        targetName = randomMatch.name;
      }

      // 2. Prepare Canvas
      const width = 1200;
      const height = 750;
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext("2d");

      // Background Design
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "#0a0f1e");   
      gradient.addColorStop(0.3, "#1a2639");  
      gradient.addColorStop(1, "#1e2a3a");   
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      // Star Dust Effect
      ctx.globalAlpha = 0.4;
      for (let i = 0; i < 100; i++) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(Math.random() * width, Math.random() * height, Math.random() * 2 + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Title
      ctx.font = 'bold 60px Sans';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 15;
      ctx.fillText('✦ SOULMATES ✦', width/2 - 240, 70);
      ctx.shadowBlur = 0;

      // 3. Download and Draw Avatars
      const getAvatarUrl = (id) => `https://graph.facebook.com/${id}/picture?height=720&width=720&access_token=${FALLBACK_GRAPH_TOKEN}`;
      
      const [senderImg, targetImg] = await Promise.all([
        loadImage(getAvatarUrl(senderID)),
        loadImage(getAvatarUrl(targetID))
      ]);

      const drawAvatar = (img, x, y) => {
        const size = 240;
        ctx.save();
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 30;
        ctx.beginPath();
        ctx.arc(x + size/2, y + size/2, size/2 + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + size/2, y + size/2, size/2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, x, y, size, size);
        ctx.restore();
      };

      drawAvatar(senderImg, 150, 180);
      drawAvatar(targetImg, width - 390, 180);

      // 4. Name Plates
      const drawPlate = (name, x, y) => {
        const pWidth = 300;
        const pHeight = 65;
        ctx.fillStyle = 'rgba(26, 26, 46, 0.9)';
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 3;
        ctx.fillRect(x, y, pWidth, pHeight);
        ctx.strokeRect(x, y, pWidth, pHeight);
        
        ctx.font = 'bold 30px Sans';
        ctx.fillStyle = '#ffd700';
        const txtW = ctx.measureText(name).width;
        ctx.fillText(name, x + (pWidth - txtW)/2, y + 42);
      };

      drawPlate(senderName, 120, 460);
      drawPlate(targetName, width - 420, 460);

      // 5. Heart and Percentage
      const isMentioned = !!(mentions && Object.keys(mentions).length > 0);
      const lovePercent = isMentioned ? (Math.floor(Math.random() * 11) + 90) : (Math.floor(Math.random() * 31) + 70);

      // Simple Heart
      const cx = width/2, cy = 330, s = 80;
      ctx.fillStyle = '#ff4757';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.bezierCurveTo(cx - s, cy - s, cx - s*1.5, cy + s/2, cx, cy + s);
      ctx.bezierCurveTo(cx + s*1.5, cy + s/2, cx + s, cy - s, cx, cy);
      ctx.fill();

      ctx.font = 'bold 35px Sans';
      ctx.fillStyle = '#ffd700';
      ctx.fillText(`♡ ${lovePercent}% MATCH ♡`, width/2 - 150, 570);

      // 6. Save and Send
      const cachePath = path.join(__dirname, "cache", `pair_${Date.now()}.png`);
      if (!fs.existsSync(path.join(__dirname, "cache"))) fs.mkdirSync(path.join(__dirname, "cache"));
      
      fs.writeFileSync(cachePath, canvas.toBuffer("image/png"));

      const bodyText = `🦋 𝗬𝗼𝘂𝗿 ${isMentioned ? "𝗖𝗵𝗼𝘀𝗲𝗻" : "𝗥𝗮𝗻𝗱𝗼𝗺"} 𝗠𝗮𝘁𝗰𝗵 \n\n🌸 𝐘𝐎𝐔𝐑 𝐏𝐄𝐑𝐅𝐄𝐂𝐓 𝐒𝐎𝐔𝐋𝐌𝐀𝐓𝐄 🕊️\n\n🎀 𝗬𝗼𝘂: ${senderName}\n🎀 𝗠𝗮𝘁𝗰𝗵: ${targetName}\n━━━━━━━━━━━━━━━━━━━━━\n🎀 𝗖𝗼𝗺𝗽𝗮𝘁𝗶𝗯𝗶𝗹𝗶𝘁𝘆: ${lovePercent}% 🦋\n━━━━━━━━━━━━━━━━━━━━━`;

      return api.sendMessage({
        body: bodyText,
        attachment: fs.createReadStream(cachePath),
        mentions: [{ tag: targetName, id: targetID }]
      }, threadID, (err) => {
        if (!err) api.setMessageReaction("❤️", messageID);
        if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in pair2: ${error.message}`);
      return api.sendMessage("❌ An error occurred while matching souls.", threadID, messageID);
    }
  }
};