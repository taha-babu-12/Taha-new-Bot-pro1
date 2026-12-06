const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "tiktok2",
    aliases: ["tt2", "ttsearch2"],
    version: "1.0.0",
    description: "Search and download TikTok videos via Nexray API",
    usage: "{prefix}tiktok2 [search query / link]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "UTILITY"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID } = message;
    const query = args.join(" ");

    if (!query) {
      return api.sendMessage(
        "❌ Please provide a search term or a TikTok link!\n\nExample: #tiktok2 sad status",
        threadID,
        messageID
      );
    }

    // React with loading icon
    api.setMessageReaction("⌛", messageID, () => {}, true);

    const cacheDir = path.join(__dirname, "cache");
    if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
    const filePath = path.join(cacheDir, `tiktok2_${Date.now()}.mp4`);

    try {
      const res = await axios.get(`https://api.nexray.eu.cc/search/tiktok?q=${encodeURIComponent(query)}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        },
        timeout: 20000
      });

      const resData = res.data;
      let item = null;

      // Extract result based on Nexray API structure
      if (resData && resData.result && Array.isArray(resData.result) && resData.result.length > 0) {
        item = resData.result[0];
      } else if (Array.isArray(resData) && resData.length > 0) {
        item = resData[0];
      } else if (resData && resData.data) {
        item = Array.isArray(resData.data) ? resData.data[0] : resData.data;
      }

      const videoUrl = item?.data || item?.play || item?.video || item?.download_url || item?.url || item?.noWatermark;
      const title = item?.title || "No Title";
      const author = item?.author?.fullname || item?.author?.nickname || "TikTok Creator";

      if (!videoUrl) {
        api.setMessageReaction("❌", messageID, () => {}, true);
        return api.sendMessage("❌ Video could not be found. Please try a different keyword.", threadID, messageID);
      }

      // Download the video stream
      const videoRes = await axios({
        method: "get",
        url: videoUrl,
        responseType: "stream",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        }
      });

      const writer = fs.createWriteStream(filePath);
      videoRes.data.pipe(writer);

      await new Promise((resolve, reject) => {
        writer.on("finish", resolve);
        writer.on("error", reject);
      });

      api.setMessageReaction("✅", messageID, () => {}, true);

      // Send the video
      await api.sendMessage({
        body: `🎵 𝙏𝙄𝙆𝙏𝙊𝙆 𝙎𝙀𝘼𝙍𝘾𝙃 & 𝘿𝙊𝙒𝙉𝙇𝙊𝘼𝘿 🎵\n━━━━━━━━━━━━━━━━━━━━\n📝 Title: ${title}\n👤 Author: ${author}\n\n✨ Your video is ready!`,
        attachment: fs.createReadStream(filePath)
      }, threadID, () => {
        // Cleanup after sending
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }, messageID);

    } catch (error) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      api.setMessageReaction("❌", messageID, () => {}, true);
      global.logger.error(`Error in tiktok2: ${error.message}`);
      return api.sendMessage("❌ An error occurred while downloading the video.", threadID, messageID);
    }
  }
};