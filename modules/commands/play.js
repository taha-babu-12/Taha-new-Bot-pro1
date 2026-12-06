const axios = require("axios");
const fs = require("fs");
const path = require("path");
const ytSearch = require("yt-search");

module.exports = {
  config: {
    name: "play",
    aliases: ["song", "video", "music"],
    version: "1.0.0",
    description: "Download YouTube audio or video by name or link",
    usage: "{prefix}play [song name] OR {prefix}play video [song name]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 10,
    category: "UTILITY"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID } = message;
    
    if (args.length === 0) {
      return api.sendMessage("❌ Please provide a song name or YouTube link.", threadID, messageID);
    }

    let isVideo = false;
    let query = args.join(" ");

    // Check if user wants video
    if (args[0].toLowerCase() === "video") {
      isVideo = true;
      query = args.slice(1).join(" ");
    }

    const cachePath = path.join(__dirname, "cache", `play_${Date.now()}.${isVideo ? "mp4" : "mp3"}`);

    try {
      // 1. Search YouTube
      api.sendMessage(`🔎 Searching for "${query}"...`, threadID, (err, info) => {
        setTimeout(() => api.unsendMessage(info.messageID), 5000);
      }, messageID);

      const searchResults = await ytSearch(query);
      const video = searchResults.videos[0];

      if (!video) {
        return api.sendMessage("❌ No results found on YouTube.", threadID, messageID);
      }

      const { url, title, author, timestamp } = video;

      // 2. Get Download Link from API
      // Using a primary stable API endpoint
      const apiUrl = `https://yt-mian-amir.vercel.app/api/link?url=${encodeURIComponent(url)}&format=${isVideo ? "360" : "mp3"}`;
      const res = await axios.get(apiUrl);
      
      // Navigate the JSON response to find the download link
      const downloadUrl = res.data.data || res.data.result || (res.data.links && res.data.links[0]);

      if (!downloadUrl) {
        return api.sendMessage("❌ Could not generate a download link. Please try again later.", threadID, messageID);
      }

      // 3. Download the file
      const response = await axios({
        method: 'get',
        url: downloadUrl,
        responseType: 'stream'
      });

      const writer = fs.createWriteStream(cachePath);
      response.data.pipe(writer);

      writer.on('finish', async () => {
        // 4. Check File Size (Messenger limit is usually 25MB)
        const stats = fs.statSync(cachePath);
        const fileSizeMB = stats.size / (1024 * 1024);

        if (fileSizeMB > 25) {
          if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
          return api.sendMessage(`⚠️ The file is too large (${fileSizeMB.toFixed(2)}MB). Messenger limit is 25MB.`, threadID, messageID);
        }

        // 5. Send the file
        const caption = `╭──────────────────╮\n` +
                        `      ${isVideo ? "🎬 𝐕𝐈𝐃𝐄𝐎" : "🎵 𝐀𝐔𝐃𝐈𝐎"}\n` +
                        `╰──────────────────╯\n\n` +
                        `📝 𝐓𝐢𝐭𝐥𝐞: ${title}\n` +
                        `👤 𝐀𝐫𝐭𝐢𝐬𝐭: ${author.name}\n` +
                        `⏱ 𝐓𝐢𝐦𝐞: ${timestamp}\n\n` +
                        `⚡ TAHA-BABU ⚡`;

        api.sendMessage({
          body: caption,
          attachment: fs.createReadStream(cachePath)
        }, threadID, (err) => {
          if (err) api.sendMessage("❌ Error sending file.", threadID, messageID);
          if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
        }, messageID);
      });

      writer.on('error', (err) => {
        throw err;
      });

    } catch (error) {
      if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
      global.logger.error(`Error in play command: ${error.message}`);
      return api.sendMessage(`❌ An error occurred: ${error.message}`, threadID, messageID);
    }
  }
};