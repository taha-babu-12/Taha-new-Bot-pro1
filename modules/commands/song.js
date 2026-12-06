const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "song",
    aliases: ["sing", "music", "gaana"],
    version: "1.0.0",
    description: "Apna pasandida gana suniye (Audio)",
    usage: "{prefix}sing [ganay ka naam]",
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
      return api.sendMessage("❌ Please kisi ganay ka naam likhen. Maslan: #sing Pasoori", threadID, messageID);
    }

    const searchingMsg = await api.sendMessage(`🎵 "${query}" dhoonda ja raha hai, sabr karein...`, threadID);

    try {
      // API Call
      const res = await axios.get(`https://azadx69x.is-a.dev/api/sing?q=${encodeURIComponent(query)}`);
      
      // Farz karein API response mein 'downloadUrl' aur 'title' aata hai
      // Agar API ka structure thora mukhtalif ho toh yahan adjust kiya ja sakta hai
      const songData = res.data;
      const downloadUrl = songData.downloadUrl || songData.link || songData.url;
      const title = songData.title || "audio";

      if (!downloadUrl) {
        return api.sendMessage("❌ Maaf kijiye, ye gana nahi mil saka.", threadID, messageID);
      }

      // File path setup
      const fileName = `${Date.now()}.mp3`;
      const filePath = path.join(__dirname, "cache", fileName);

      // Audio file download karna
      const response = await axios({
        method: 'get',
        url: downloadUrl,
        responseType: 'stream'
      });

      const writer = fs.createWriteStream(filePath);
      response.data.pipe(writer);

      writer.on('finish', () => {
        // Purana "searching" message delete karna (optional) ya direct send karna
        api.sendMessage({
          body: `✅ Aapka gana taiyar hai!\n\n🎧 Title: ${title}\n👤 Credit: 𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭`,
          attachment: fs.createReadStream(filePath)
        }, threadID, () => {
          // Cleanup: 30 seconds baad file delete kar dein
          setTimeout(() => {
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
          }, 30000);
        }, messageID);
      });

      writer.on('error', (err) => {
        global.logger.error(`Download error: ${err.message}`);
        api.sendMessage("❌ File download karne mein masla hua.", threadID, messageID);
      });

    } catch (error) {
      global.logger.error(`Error in sing command: ${error.message}`);
      return api.sendMessage("❌ System mein kuch masla aa gaya hai ya API down hai. Baad mein koshish karein.", threadID, messageID);
    }
  }
};