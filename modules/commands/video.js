const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "video",
    aliases: ["yt", "v", "watch"],
    version: "1.0.0",
    description: "Search and download YouTube videos",
    usage: "{prefix}video [video name]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 10,
    category: "UTILITY"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID } = message;
    const query = args.join(" ");

    if (!query) {
      return api.sendMessage("❌ Please provide a video name!", threadID, messageID);
    }

    const searchingMsg = await new Promise((resolve) => {
      api.sendMessage(`🔍 Searching and downloading: "${query}"...`, threadID, (err, info) => resolve(info), messageID);
    });

    try {
      // Step 1: Search for the video
      const searchRes = await axios.get(`https://api.nexray.eu.cc/search/youtube?q=${encodeURIComponent(query)}`);
      const searchResults = searchRes.data.result;

      if (!searchResults || searchResults.length === 0) {
        api.unsendMessage(searchingMsg.messageID);
        return api.sendMessage("❌ No results found for your search.", threadID, messageID);
      }

      const videoInfo = searchResults[0];
      const videoUrl = videoInfo.url;

      // Step 2: Get the download link
      // Using a common YouTube downloader API endpoint
      const downloadRes = await axios.get(`https://api.nexray.eu.cc/downloader/youtube?url=${encodeURIComponent(videoUrl)}`);
      
      // Checking for common API response structures (adjust based on actual API response)
      const downloadUrl = downloadRes.data.result.download_url || downloadRes.data.result.url || downloadRes.data.result.mp4;

      if (!downloadUrl) {
        api.unsendMessage(searchingMsg.messageID);
        return api.sendMessage("❌ Could not generate a download link for this video.", threadID, messageID);
      }

      // Step 3: Download the file to cache
      const tempPath = path.join(__dirname, "cache", `video_${Date.now()}.mp4`);
      const response = await axios({
        method: 'get',
        url: downloadUrl,
        responseType: 'stream'
      });

      const writer = fs.createWriteStream(tempPath);
      response.data.pipe(writer);

      writer.on('finish', async () => {
        // Check file size (Messenger limit is ~25MB)
        const stats = fs.statSync(tempPath);
        const fileSizeInBytes = stats.size;
        const fileSizeInMegabytes = fileSizeInBytes / (1024 * 1024);

        if (fileSizeInMegabytes > 25) {
          api.unsendMessage(searchingMsg.messageID);
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          return api.sendMessage(`❌ The video is too large (${fileSizeInMegabytes.toFixed(2)}MB) to send via Messenger. Max limit is 25MB.`, threadID, messageID);
        }

        // Step 4: Send the video
        api.unsendMessage(searchingMsg.messageID);
        api.sendMessage({
          body: `🎥 𝐓𝐢𝐭𝐥𝐞: ${videoInfo.title}\n⏱️ 𝐃𝐮𝐫𝐚𝐭𝐢𝐨𝐧: ${videoInfo.duration}\n👤 𝐂𝐡𝐚𝐧𝐧𝐞𝐥: ${videoInfo.channel}`,
          attachment: fs.createReadStream(tempPath)
        }, threadID, () => {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        }, messageID);
      });

      writer.on('error', (err) => {
        throw err;
      });

    } catch (error) {
      global.logger.error(`Error in video command: ${error.message}`);
      api.unsendMessage(searchingMsg.messageID);
      return api.sendMessage("❌ An error occurred while processing your request. The video might be restricted or the downloader is offline.", threadID, messageID);
    }
  }
};
