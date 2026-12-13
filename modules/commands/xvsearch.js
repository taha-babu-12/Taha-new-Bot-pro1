const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "xvsearch",
    aliases: ["xvideos", "xv"],
    version: "1.0.0",
    description: "XVideos se video search kar ke direct video send karein (Admin Only)",
    usage: "{prefix}xvsearch [query]",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "ADMIN",
    cooldown: 5,
    category: "NSFW"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID } = message;
    const query = args.join(" ");

    if (!query) {
      return api.sendMessage("❌ Please kuch search karne ke liye likhen. Maslan: #xvsearch stepmother", threadID, messageID);
    }

    api.sendMessage(`🔍 "${query}" ke liye video talaash ki ja rahi hai...`, threadID, messageID);

    try {
      // API se data mangwana
      const res = await axios.get(`https://azadx69x.is-a.dev/api/xvideossearch?q=${encodeURIComponent(query)}`);
      const results = res.data.result || res.data;

      if (!results || !Array.isArray(results) || results.length === 0) {
        return api.sendMessage("❌ Maaf kijiye, koi video nahi mili.", threadID, messageID);
      }

      // Pehli video ka direct download/stream link uthana (API structure par depend karta hai)
      const video = results[0];
      const videoUrl = video.videoUrl || video.files?.high || video.files?.low || video.url;

      if (!videoUrl) {
        return api.sendMessage("❌ Is video ka direct streaming link dastiyab nahi hai.", threadID, messageID);
      }

      // Agar direct video file link hai toh download kar ke bhejna
      api.sendMessage(`📥 "${video.title || 'Video'}" download ki ja rahi hai, bara-e-karam intezaar karein...`, threadID, messageID);

      const videoStream = await axios({
        method: 'GET',
        url: videoUrl,
        responseType: 'stream'
      });

      const cachePath = path.join(__dirname, "cache", `video_${Date.now()}.mp4`);
      const writer = fs.createWriteStream(cachePath);

      videoStream.data.pipe(writer);

      writer.on('finish', () => {
        api.sendMessage({
          body: `🔞 Unwan: ${video.title || 'N/A'}\n⏱️ Waqt: ${video.duration || 'N/A'}`,
          attachment: fs.createReadStream(cachePath)
        }, threadID, () => {
          // File delete karna after sending
          if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
        }, messageID);
      });

      writer.on('error', (err) => {
        global.logger.error(`Error saving video: ${err.message}`);
        api.sendMessage("❌ Video download karne mein masla hua.", threadID, messageID);
        if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
      });

    } catch (error) {
      global.logger.error(`Error in xvsearch command: ${error.message}`);
      return api.sendMessage("❌ API ya download karne mein error agaya hai.", threadID, messageID);
    }
  }
};
