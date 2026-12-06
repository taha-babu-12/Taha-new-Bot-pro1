const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "pinterest",
    aliases: ["pin", "pindl", "dpz"],
    version: "1.0.0",
    description: "Search and download images from Pinterest",
    usage: "{prefix}pinterest <query> -[count]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "UTILITY"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID } = message;
    let input = args.join(" ").trim();

    if (!input) {
      return api.sendMessage("⚠️ Please provide a search query!\nExample: #pinterest cute girl -10", threadID, messageID);
    }

    // Extract count if provided with minus sign (e.g. -10)
    let count = 6; // Default count
    const countMatch = input.match(/-\d+$/);
    if (countMatch) {
      count = parseInt(countMatch[0].replace("-", ""));
      input = input.replace(/-\d+$/, "").trim();
      if (count > 20) count = 20; // Facebook attachment limit safety
      if (count < 1) count = 1;
    }

    api.sendMessage(`📌 Searching Pinterest for "${input}"... Please wait!`, threadID, (err, info) => {
      // Logic inside callback if needed, otherwise ignore
    }, messageID);

    try {
      const apiUrl = `https://api.nexray.eu.cc/search/pinterest?q=${encodeURIComponent(input)}`;
      const response = await axios.get(apiUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 25000
      });

      const results = response.data?.result || response.data?.data || [];

      if (!Array.isArray(results) || results.length === 0) {
        return api.sendMessage(`❌ No images found for "${input}".`, threadID, messageID);
      }

      const items = results.slice(0, count);
      const cacheDir = path.join(__dirname, "cache");
      if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

      const attachments = [];
      const tempPaths = [];

      for (let i = 0; i < items.length; i++) {
        const imageUrl = items[i].images_url || items[i].url || items[i].image;
        if (!imageUrl) continue;

        const filePath = path.join(cacheDir, `pin_${Date.now()}_${i}.jpg`);
        try {
          const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer' });
          fs.writeFileSync(filePath, Buffer.from(imgRes.data));
          attachments.push(fs.createReadStream(filePath));
          tempPaths.push(filePath);
        } catch (e) {
          console.error(`Error downloading image ${i}:`, e.message);
        }
      }

      if (attachments.length === 0) {
        return api.sendMessage("❌ Failed to download images. Please try again.", threadID, messageID);
      }

      const bodyMsg = `╭─── « 📌 PINTEREST 📌 » ───⟡\n│\n` +
                      `│ 🔍 Query: ${input}\n` +
                      `│ 🖼️ Images: ${attachments.length}\n` +
                      `╰─────────────────────────────⟡`;

      await api.sendMessage({
        body: bodyMsg,
        attachment: attachments
      }, threadID, messageID);

      // Cleanup
      setTimeout(() => {
        tempPaths.forEach(p => {
          if (fs.existsSync(p)) fs.unlinkSync(p);
        });
      }, 30000);

    } catch (error) {
      global.logger.error(`Error in pinterest command: ${error.message}`);
      return api.sendMessage(`❌ Search failed: ${error.message}`, threadID, messageID);
    }
  }
};