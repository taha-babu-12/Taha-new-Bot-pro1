const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage, registerFont } = require("canvas");

// ============================================
// FACEBOOK GRAPH API TOKEN FOR PROFILE PICTURES
// COPY THIS EXACT TOKEN - DO NOT MODIFY!
// ============================================
const FALLBACK_GRAPH_TOKEN = '6628568379%7Cc1e620fa708a1d5696fb991c1bde5662';

try {
  registerFont(path.join(__dirname, "cache", "Cyberpunk.ttf"), {
    family: "Cyberpunk"
  });
  registerFont(path.join(__dirname, "cache", "DigitalDisplay.ttf"), {
    family: "DigitalDisplay"
  });
} catch (fontError) {
  console.log("Font load fail");
}

function toFullWidthBold(text) {
  const fullWidthMap = {
    A: "𝐀", B: "𝐁", C: "𝐂", D: "𝐃", E: "𝐄", F: "𝐅", G: "𝐆", H: "𝐇", I: "𝐈", J: "𝐉", K: "𝐊", L: "𝐋", M: "𝐌", N: "𝐍", O: "𝐎", P: "𝐏", Q: "𝐐", R: "𝐑", S: "𝐒", T: "𝐓", U: "𝐔", V: "𝐕", W: "𝐖", X: "𝐗", Y: "𝐘", Z: "𝐙",
    a: "𝐚", b: "𝐛", c: "𝐜", d: "𝐝", e: "𝐞", f: "f", g: "𝐠", h: "𝐡", i: "𝐢", j: "𝐣", k: "𝐤", l: "𝐥", m: "𝐦", n: "𝐧", o: "𝐨", p: "𝐩", q: "𝐪", r: "𝐫", s: "𝐬", t: "𝐭", u: "𝐮", v: "𝐯", w: "𝐰", x: "𝐱", y: "𝐲", z: "𝐳",
    0: "𝟎", 1: "𝟏", 2: "𝟐", 3: "𝟑", 4: "𝟒", 5: "𝟓", 6: "𝟔", 7: "𝟕", 8: "𝟖", 9: "𝟗"
  };
  return text.split("").map(character => fullWidthMap[character] || character).join("");
}

function drawCyberOverlay(context, width, height) {
  context.strokeStyle = "rgba(255, 0, 255, 0.03)";
  context.lineWidth = 1;
  for (let x = 0; x < width; x += 80) {
    for (let y = 0; y < height; y += 70) {
      context.beginPath();
      context.arc(x + 40, y, 5, 0, Math.PI * 2);
      context.stroke();
    }
  }
  context.strokeStyle = "rgba(0, 255, 255, 0.08)";
  context.lineWidth = 0.8;
  for (let x = 0; x < width; x += 40) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y < height; y += 40) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.strokeStyle = "rgba(255, 0, 255, 0.05)";
  for (let diagonalX = -width; diagonalX < width * 2; diagonalX += 60) {
    context.beginPath();
    context.moveTo(diagonalX, 0);
    context.lineTo(diagonalX + height, height);
    context.stroke();
  }
}

function drawUltimateCyberFrame(context, width, height) {
  const frameInset = 20;
  const accentLength = 50;
  const cyan = "#00ffff";
  const magenta = "#ff00ff";
  const strokeWidth = 3;
  context.save();
  context.shadowColor = cyan;
  context.shadowBlur = 10;
  context.strokeStyle = cyan;
  context.lineWidth = strokeWidth;
  context.beginPath();
  context.moveTo(frameInset, frameInset + accentLength);
  context.lineTo(frameInset, frameInset + 10);
  context.lineTo(frameInset + 10, frameInset);
  context.lineTo(frameInset + accentLength, frameInset);
  context.stroke();
  context.beginPath();
  context.moveTo(width - frameInset, height - frameInset - accentLength);
  context.lineTo(width - frameInset, height - frameInset - 10);
  context.lineTo(width - frameInset - 10, height - frameInset);
  context.lineTo(width - frameInset - accentLength, height - frameInset);
  context.stroke();
  context.shadowColor = magenta;
  context.shadowBlur = 8;
  context.strokeStyle = magenta;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(width - frameInset - accentLength, frameInset);
  context.lineTo(width - frameInset, frameInset);
  context.lineTo(width - frameInset, frameInset + accentLength / 2);
  context.lineTo(width - frameInset - accentLength / 2, frameInset + accentLength / 2);
  context.stroke();
  context.beginPath();
  context.moveTo(frameInset + accentLength, height - frameInset);
  context.lineTo(frameInset, height - frameInset);
  context.lineTo(frameInset, height - frameInset - accentLength / 2);
  context.lineTo(frameInset + accentLength / 2, height - frameInset - accentLength / 2);
  context.stroke();
  context.restore();
}

async function createUltimateCyberpunkBanner(displayName, userID, avatarUrl) {
  const canvasWidth = 1000;
  const canvasHeight = 400;
  const canvas = createCanvas(canvasWidth, canvasHeight);
  const context = canvas.getContext("2d");
  const gradient = context.createLinearGradient(0, 0, canvasWidth, canvasHeight);
  gradient.addColorStop(0, "#000000");
  gradient.addColorStop(0.2, "#0a031e");
  gradient.addColorStop(0.8, "#1a052b");
  gradient.addColorStop(1, "#000000");
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvasWidth, canvasHeight);
  drawCyberOverlay(context, canvasWidth, canvasHeight);
  
  for (let starIndex = 0; starIndex < 40; starIndex++) {
    context.beginPath();
    context.arc(Math.random() * canvasWidth, Math.random() * canvasHeight, Math.random() * 2 + 0.5, 0, Math.PI * 2);
    context.fillStyle = Math.random() > 0.5 ? "rgba(0, 255, 255, 0.7)" : "rgba(255, 0, 255, 0.7)";
    context.shadowColor = context.fillStyle;
    context.shadowBlur = 5;
    context.fill();
  }
  context.shadowBlur = 0;
  
  const avatarImage = await loadImage(avatarUrl);
  const avatarSize = 200;
  const avatarX = 100;
  const avatarY = (canvasHeight - avatarSize) / 2;
  
  context.save();
  context.shadowColor = "#00ffff";
  context.shadowBlur = 45;
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2 + 10, 0, Math.PI * 2);
  context.fillStyle = "rgba(0, 255, 255, 0.3)";
  context.fill();
  context.restore();
  
  context.save();
  context.shadowColor = "#ff00ff";
  context.shadowBlur = 30;
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2 + 5, 0, Math.PI * 2);
  context.fillStyle = "rgba(255, 0, 255, 0.3)";
  context.fill();
  context.restore();
  
  context.save();
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  context.clip();
  context.drawImage(avatarImage, avatarX, avatarY, avatarSize, avatarSize);
  context.restore();
  
  context.strokeStyle = "#00ffff";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
  context.stroke();
  
  context.fillStyle = "#ff00ff";
  context.shadowColor = "#ff00ff";
  context.shadowBlur = 5;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 10) {
    const pointX = avatarX + avatarSize / 2 + (avatarSize / 2 + 8) * Math.cos(angle);
    const pointY = avatarY + avatarSize / 2 + (avatarSize / 2 + 8) * Math.sin(angle);
    context.beginPath();
    context.arc(pointX, pointY, 2, 0, Math.PI * 2);
    context.fill();
  }
  context.shadowBlur = 0;
  drawUltimateCyberFrame(context, canvasWidth, canvasHeight);
  
  const textX = avatarX + avatarSize + 80;
  const textY = canvasHeight / 2 - 60;
  const fontStack = "Cyberpunk, DigitalDisplay, Monospace";
  
  context.font = "bold 64px " + fontStack;
  context.fillStyle = "#ff00ff";
  context.shadowColor = "#ff00ff";
  context.shadowBlur = 35;
  context.fillText(displayName.toUpperCase(), textX, textY + 50);
  
  context.font = "40px " + fontStack;
  context.fillStyle = "#00ffff";
  context.shadowColor = "#00ffff";
  context.shadowBlur = 25;
  context.fillText("ID : " + userID, textX, textY + 120);
  
  const barY = canvasHeight - 50;
  const barX = textX;
  const barWidth = canvasWidth - barX - 40;
  
  context.strokeStyle = "#00ffff";
  context.lineWidth = 2;
  context.shadowColor = "#00ffff";
  context.shadowBlur = 8;
  context.beginPath();
  context.moveTo(barX, barY - 15);
  context.lineTo(barX + 20, barY - 15);
  context.moveTo(barX + barWidth, barY - 15);
  context.lineTo(barX + barWidth - 20, barY - 15);
  context.stroke();
  context.shadowBlur = 0;
  
  context.fillStyle = "rgba(255, 255, 255, 0.05)";
  context.fillRect(barX, barY, barWidth, 10);
  
  context.fillStyle = "#00ffff";
  context.shadowColor = "#00ffff";
  context.shadowBlur = 10;
  context.fillRect(barX, barY, barWidth * 0.7, 3);
  
  context.fillStyle = "#ff00ff";
  context.shadowColor = "#ff00ff";
  context.shadowBlur = 10;
  context.fillRect(barX, barY + 7, barWidth * 0.9, 3);
  context.shadowBlur = 0;
  
  return canvas.toBuffer("image/png");
}

module.exports = {
  config: {
    name: "uid",
    aliases: ["id", "whois"],
    version: "2.0.0",
    description: "Generates avatar, name and UID with an ultimate cyberpunk banner",
    usage: "{prefix}uid [@tag / reply / link]",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "UTILITY"
  },
  
  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID, messageReply, mentions } = message;

    try {
      const profileUrlRegex = /^(http|https):\/\/[^ "]+$/;
      let targetUserID;

      if (messageReply) {
        targetUserID = messageReply.senderID;
      } else if (!args[0]) {
        targetUserID = senderID;
      } else if (args[0].match(profileUrlRegex)) {
        if (global.utils && typeof global.utils.findUid === "function") {
          try {
            targetUserID = await global.utils.findUid(args[0]);
          } catch {
            return api.sendMessage("❌ Invalid profile link.", threadID, messageID);
          }
        } else {
          return api.sendMessage("❌ Profile link lookup utility is unavailable.", threadID, messageID);
        }
      } else {
        const mentionedUserIDs = Object.keys(mentions || {});
        targetUserID = mentionedUserIDs[0] || senderID;
      }

      const processingMsg = await new Promise((resolve) => {
        api.sendMessage("⏳ Processing cyberpunk banner...", threadID, (err, info) => resolve(info), messageID);
      });

      const userInfo = await api.getUserInfo(targetUserID);
      const targetUserInfo = userInfo[targetUserID];
      
      let displayName = targetUserInfo?.name || "Unknown";
      if (global.User) {
        const dbUser = await global.User.findOne({ userID: targetUserID });
        if (dbUser && dbUser.name) displayName = dbUser.name;
      }

      const graphToken = (global.config?.facebookToken && global.config.facebookToken.trim().length > 0)
        ? global.config.facebookToken.trim()
        : FALLBACK_GRAPH_TOKEN;

      const avatarUrl = `https://graph.facebook.com/${targetUserID}/picture?height=720&width=720&access_token=${graphToken}`;
      
      const bannerBuffer = await createUltimateCyberpunkBanner(displayName, targetUserID, avatarUrl);
      
      const cacheDir = path.join(__dirname, "cache");
      if (!fs.existsSync(cacheDir)) {
        fs.mkdirSync(cacheDir, { recursive: true });
      }
      
      const outputPath = path.join(cacheDir, `uid_ultimate_${targetUserID}.png`);
      fs.writeFileSync(outputPath, bannerBuffer);

      if (processingMsg && processingMsg.messageID) {
        api.unsendMessage(processingMsg.messageID);
      }

      api.sendMessage({
        body: `${targetUserID}`,
        attachment: fs.createReadStream(outputPath)
      }, threadID, () => {
        setTimeout(() => {
          if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        }, 30000);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in uid command: ${error.message}`);
      return api.sendMessage(`❌ Error: ${error.message}`, threadID, messageID);
    }
  }
};
