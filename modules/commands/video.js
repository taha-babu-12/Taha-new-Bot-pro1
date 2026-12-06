const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "video",
    aliases: ["yt", "youtube", "search"],
    version: "1.0.0",
    description: "Search for videos on YouTube",
    usage: "{prefix}video [query]",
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
      return api.sendMessage("❌ Please provide a search query!", threadID, messageID);
    }

    api.sendMessage(`🔍 Searching for "${query}"...`, threadID, (err, info) => {
      setTimeout(() => api.unsendMessage(info.messageID), 3000);
    }, messageID);

    try {
      const res = await axios.get(`https://api.nexray.eu.cc/search/youtube?q=${encodeURIComponent(query)}`);
      const results = res.data.result;

      if (!results || results.length === 0) {
        return api.sendMessage("❌ No results found for your search.", threadID, messageID);
      }

      // Take the first result for the main display
      const top = results[0];
      
      let msg = `🎥 𝐘𝐎𝐔𝐓𝐔𝐁𝐄 𝐒𝐄𝐀𝐑𝐂𝐇 𝐑𝐄𝐒𝐔𝐋𝐓\n━━━━━━━━━━━━━━━━━━\n`;
      msg += `📝 𝐓𝐢𝐭𝐥𝐞: ${top.title}\n`;
      msg += `👤 𝐂𝐡𝐚𝐧𝐧𝐞𝐥: ${top.channel}\n`;
      msg += `⏳ 𝐃𝐮𝐫𝐚𝐭𝐢𝐨𝐧: ${top.duration}\n`;
      msg += `👀 𝐕𝐢𝐞𝐰𝐬: ${top.views}\n`;
      msg += `📅 𝐔𝐩𝐥𝐨𝐚𝐝: ${top.upload_at}\n`;
      msg += `🔗 𝐋𝐢𝐧𝐤: ${top.url}\n\n`;
      
      msg += `📂 𝐎𝐭𝐡𝐞𝐫 𝐑𝐞𝐬𝐮𝐥𝐭𝐬:\n`;
      for (let i = 1; i < Math.min(results.length, 6); i++) {
        msg += `${i}. ${results[i].title} (${results[i].duration})\n`;
      }

      msg += `\n━━━━━━━━━━━━━━━━━━\n👑 𝐎𝐰𝐧𝐞𝐫: 𝗧𝗮𝗵𝗮 𝗞𝗵𝗮𝗻`;

      // Download thumbnail to send as attachment
      const tempPath = path.join(__dirname, "cache", `yt_${Date.now()}.jpg`);
      const imageRes = await axios.get(top.image_url, { responseType: 'arraybuffer' });
      fs.writeFileSync(tempPath, Buffer.from(imageRes.data));

      api.sendMessage({
        body: msg,
        attachment: fs.createReadStream(tempPath)
      }, threadID, () => {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in video command: ${error.message}`);
      return api.sendMessage("❌ An error occurred while fetching YouTube results.", threadID, messageID);
    }
  }
};
