const fs = require("fs");
const path = require("path");
const { downloadVideo } = require("sagor-video-downloader");

module.exports = {
  config: {
    name: "autolink",
    aliases: ["auto"],
    version: "1.0.0",
    description: "Automatically downloads videos from social media links",
    usage: "Paste a video link in the chat",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: false,
    permission: "PUBLIC",
    cooldown: 5,
    category: "UTILITY"
  },

  run: async function({ api, message }) {
    // Ye function khali rahega kyunki hum handleEvent istemal kar rahe hain
    // User agar #autolink likhega toh ye message jayega
    api.sendMessage("Auto-downloader active hai. Bas chat mein video link paste karein!", message.threadID, message.messageID);
  },

  handleEvent: async function({ api, message }) {
    const { threadID, messageID, body } = message;

    if (!body) return;

    // Link detect karne ke liye regex
    const linkMatches = body.match(/(https?:\/\/[^\s]+)/g);
    if (!linkMatches || linkMatches.length === 0) return;

    // Unique links nikalne ke liye
    const uniqueLinks = [...new Set(linkMatches)];

    for (const url of uniqueLinks) {
      let filePath = null;

      try {
        // Video download process
        const result = await downloadVideo(url);
        filePath = result.filePath;

        if (!filePath || !fs.existsSync(filePath)) {
          continue;
        }

        // File size check (Messenger limit 25MB)
        const stats = fs.statSync(filePath);
        const fileSizeInMB = stats.size / (1024 * 1024);

        if (fileSizeInMB > 25) {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
          continue; // Size zyada ho toh skip karein
        }

        // Video send karein
        await api.sendMessage({
          body: `🎞️ 𝐇𝐞𝐫𝐞'𝐬 𝐘𝐨𝐮𝐫 𝐃𝐨𝐰𝐧𝐥𝐨𝐚𝐝𝐞𝐝 𝐕𝐢𝐝𝐞𝐨 ✨\n𓆩♡𓆪 𝐄𝐧𝐣𝐨𝐲 𝐖𝐚𝐭𝐜𝐡𝐢𝐧𝐠! 🎬\n\n👑 𝐎𝐖𝐍𝐄𝐑 »𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍 `,
          attachment: fs.createReadStream(filePath)
        }, threadID, () => {
          // Send hone ke baad file delete karein
          if (filePath && fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        }, messageID);

      } catch (error) {
        global.logger.error(`Error in autolink: ${error.message}`);
        if (filePath && fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
          } catch (e) {}
        }
      }
    }
  }
};