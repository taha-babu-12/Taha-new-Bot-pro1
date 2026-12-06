const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "editor",
    aliases: ["edit", "photo", "nameart"],
    version: "1.0.0",
    description: "Apne naam ki khoobsurat photo banaiye",
    usage: "{prefix}editor [aapka naam]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "FUN"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID } = message;
    const text = args.join(" ");

    // Agar user ne naam nahi likha
    if (!text) {
      return api.sendMessage("❌ Please apna naam ya koi text likhen.\nMaslan: #editor Priyanshu", threadID, messageID);
    }

    const waitMsg = await api.sendMessage("🎨 Aapki photo banai ja rahi hai, thora intezar karein...", threadID);

    try {
      // API URL setup (Assuming 'text' is the parameter)
      const apiUrl = `https://azadx69x.is-a.dev/api/editor?text=${encodeURIComponent(text)}`;
      
      // Image download path
      const filePath = path.join(__dirname, "cache", `editor_${Date.now()}.png`);

      // API se image hasil karna
      const response = await axios({
        method: 'get',
        url: apiUrl,
        responseType: 'arraybuffer'
      });

      // File ko save karna
      fs.writeFileSync(filePath, Buffer.from(response.data, 'utf-8'));

      // Image ko chat mein bhejna
      return api.sendMessage({
        body: `✨ Ye rahi aapki photo: "${text}"`,
        attachment: fs.createReadStream(filePath)
      }, threadID, () => {
        // Cleanup: File delete karna
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
        // Purana waiting message delete karna agar zaroorat ho
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in editor command: ${error.message}`);
      return api.sendMessage("❌ Maaf kijiye, photo banane mein masla hua. Shayad API down hai.", threadID, messageID);
    }
  }
};