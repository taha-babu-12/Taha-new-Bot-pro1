const axios = require("axios");

module.exports = {
  config: {
    name: "xvsearch",
    aliases: ["xvideos", "xv"],
    version: "1.0.0",
    description: "XVideos par video search karein (Sirf Admins ke liye)",
    usage: "{prefix}xvsearch [query]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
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

    api.sendMessage(`🔍 "${query}" ke liye results dhoonde ja rahe hain...`, threadID, messageID);

    try {
      // API se data mangwana
      const res = await axios.get(`https://azadx69x.is-a.dev/api/xvideossearch?q=${encodeURIComponent(query)}`);
      const results = res.data;

      if (!results || results.length === 0) {
        return api.sendMessage("❌ Maaf kijiye, koi result nahi mila.", threadID, messageID);
      }

      // Results ko Roman Urdu mein format karna
      let msg = `🔞 XVideos Search Results (Admin Access):\n\n`;
      const limit = results.length > 5 ? 5 : results.length;

      for (let i = 0; i < limit; i++) {
        const video = results[i];
        msg += `${i + 1}. 📺 Unwan: ${video.title}\n`;
        msg += `⏱️ Waqt: ${video.duration || 'N/A'}\n`;
        msg += `🔗 Link: ${video.url}\n\n`;
      }

      msg += `💡 Tip: Video dekhne ke liye link ko copy kar ke browser mein paste karein.`;

      return api.sendMessage(msg, threadID, messageID);

    } catch (error) {
      global.logger.error(`Error in xvsearch command: ${error.message}`);
      return api.sendMessage("❌ API se contact karne mein masla ho raha hai. Thori der baad koshish karein.", threadID, messageID);
    }
  }
};