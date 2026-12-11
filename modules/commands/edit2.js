const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "edit2",
    aliases: ["editfoto2", "aiedit2"],
    version: "1.0.0",
    description: "AI Photo Edit V2 - reply to a photo with a prompt",
    usage: "{prefix}edit2 [prompt] (reply to a photo)",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 10,
    category: "UTILITY"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, messageReply } = message;
    const prompt = args.join(" ").trim();

    // Check if the user replied to a photo
    const photo = messageReply?.attachments?.find(a => a.type === "photo");

    if (!photo || !prompt) {
      return api.sendMessage(
        `🎨 AI Photo Edit V2\n\n` +
        `1. Pehle koi photo bhejo (ya kisi photo par reply karo)\n` +
        `2. Us photo par reply karke likho:\n   ${global.config.prefix}edit2 <prompt>\n\n` +
        `Example: ${global.config.prefix}edit2 change background to nature`,
        threadID,
        messageID
      );
    }

    // Ensure cache directory exists
    const cacheDir = path.join(__dirname, "cache");
    if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
    
    const tempPath = path.join(cacheDir, `edit2_${Date.now()}.png`);

    try {
      api.setMessageReaction("⏳", messageID);

      const API_URL = "https://api-faa.my.id/faa/editfoto";
      const response = await axios.get(API_URL, {
        params: { url: photo.url, prompt: prompt },
        responseType: "arraybuffer",
        headers: { "User-Agent": "Mozilla/5.0" }
      });

      let buffer;
      const contentType = response.headers["content-type"] || "";

      // If API returns direct image
      if (contentType.includes("image")) {
        buffer = Buffer.from(response.data);
      } else {
        // If API returns JSON containing a link
        const textData = Buffer.from(response.data).toString("utf8");
        let jsonData;
        try {
          jsonData = JSON.parse(textData);
        } catch (e) {
          throw new Error("Invalid API response format");
        }

        // Search for image link in common JSON fields
        const imgUrl = jsonData.result || jsonData.url || jsonData.image || jsonData.link || jsonData.data;
        
        if (!imgUrl || typeof imgUrl !== "string") {
          throw new Error("Could not find edited image link in response");
        }

        const imgRes = await axios.get(imgUrl, { responseType: "arraybuffer" });
        buffer = Buffer.from(imgRes.data);
      }

      fs.writeFileSync(tempPath, buffer);

      api.setMessageReaction("✅", messageID);
      return api.sendMessage({
        body: `✨ 
»»𝐎𝐖𝐍𝐄𝐑««★™ »»𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍««
🥀𝒀𝑬 𝑳𝑶 𝑩𝑨𝑩𝒀 𝑨𝑷𝑲𝑰👉 IMAGE (V2)!\n📝 Prompt: ${prompt}`,
        attachment: fs.createReadStream(tempPath)
      }, threadID, () => {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      }, messageID);

    } catch (error) {
      api.setMessageReaction("❌", messageID);
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      global.logger.error(`Error in edit2 command: ${error.message}`);
      return api.sendMessage("❌ Photo edit nahi ho saki. Prompt badal kar dobara try karein.", threadID, messageID);
    }
  }
};
