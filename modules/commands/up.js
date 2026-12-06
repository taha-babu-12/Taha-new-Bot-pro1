const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");
const os = require("os");

module.exports = {
  config: {
    name: "up",
    aliases: ["uptime"],
    version: "1.0.0",
    description: "Displays bot statistics with a custom generated image",
    usage: "{prefix}up",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "SYSTEM"
  },

  run: async function({ api, message }) {
    const { threadID, messageID, timestamp } = message;

    try {
      // Calculate Uptime
      const uptime = process.uptime();
      const hours = Math.floor(uptime / 3600);
      const minutes = Math.floor((uptime % 3600) / 60);
      const seconds = Math.floor(uptime % 60);
      const uptimeStr = `${hours}h ${minutes}m ${seconds}s`;

      // Calculate Ping and System Stats
      const ping = Date.now() - timestamp;
      const cpuUsage = os.loadavg()[0].toFixed(2);
      const owner = "Taha khan";

      // Create Canvas
      const canvas = createCanvas(1000, 500);
      const ctx = canvas.getContext("2d");
      
      const bgUrl = "https://i.imgur.com/0kEWVsr.jpeg";
      const bgImg = await loadImage(bgUrl);

      // Draw Background
      ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);

      // Add Gradient Overlay
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, "rgba(0,0,0,0.25)");
      gradient.addColorStop(1, "rgba(0,0,0,0.5)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Text Shadow settings
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 3;
      ctx.shadowBlur = 8;

      const leftMargin = 40;
      let startY = 120;

      // Draw Header
      ctx.fillStyle = "#FFD700";
      ctx.font = "bold 60px Sans";
      ctx.fillText("BOT STATUS", leftMargin, startY);

      // Draw Stats
      const infoTexts = [
        `Uptime: ${uptimeStr}`,
        `Ping: ${ping} ms`,
        `CPU Load: ${cpuUsage}`,
        `Owner: ${owner}`
      ];
      
      ctx.fillStyle = "#F0F0F0";
      ctx.font = "bold 40px Sans";
      startY += 80;
      const spacing = 70;

      infoTexts.forEach(text => {
        ctx.fillText(text, leftMargin, startY);
        startY += spacing;
      });

      // File handling
      const cachePath = path.join(__dirname, "cache");
      if (!fs.existsSync(cachePath)) fs.mkdirSync(cachePath);
      
      const filePath = path.join(cachePath, `uptime_${Date.now()}.png`);
      fs.writeFileSync(filePath, canvas.toBuffer("image/png"));

      const bodyText = `✿•≫────•『 TAHA BOT 』•────≪•✿\n⏳ Uptime: ${uptimeStr}\n📶 Ping: ${ping} ms\n🖥 CPU Load: ${cpuUsage}\n👑 Owner: ${owner}\n✿•≫───────────────≪•✿`;

      // Send the response
      return api.sendMessage({
        body: bodyText,
        attachment: fs.createReadStream(filePath)
      }, threadID, (err) => {
        if (!err) api.setMessageReaction("✅", messageID);
        // Cleanup file
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in uptime command: ${error.message}`);
      return api.sendMessage("❌ An error occurred while generating the status image.", threadID, messageID);
    }
  }
};