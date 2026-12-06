const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "undress",
    aliases: [],
    version: "1.0.0",
    description: "AI image editing (undress) - Reply to an image",
    usage: "{prefix}undress [reply to photo]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "ADMIN",
    cooldown: 10,
    category: "AI"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, messageReply } = message;
    const MIDDLEWARE_URL = "https://xrahat-dev-undress.vercel.app/undress";

    // Check if user is replying to a message
    if (!messageReply) {
      return api.sendMessage("❌ Please reply to an image to use this command.", threadID, messageID);
    }

    // Find the image attachment
    const attachments = messageReply.attachments || [];
    const imgAttach = attachments.find(a => a.type === "photo" || a.type === "image" || a.type === "sticker");

    if (!imgAttach) {
      return api.sendMessage("❌ No image found in the replied message.", threadID, messageID);
    }

    const imageUrl = imgAttach.url;
    if (!imageUrl) {
      return api.sendMessage("❌ Could not retrieve image URL.", threadID, messageID);
    }

    api.sendMessage("💦 Processing image... Please wait.", threadID, async (err, info) => {
      try {
        // API verification string (required for the middleware to work)
        const apiCredit = "🔰𝐗ʀᴀʜᴀᴛ-ᴅᴇᴠ🔰";

        const response = await axios.post(
          MIDDLEWARE_URL,
          { imageUrl, credit: apiCredit },
          {
            headers: { "Content-Type": "application/json" },
            timeout: 120000, // 2 minutes timeout for AI processing
          }
        );

        const data = response.data;

        if (!data.success || !data.resultUrl) {
          throw new Error(data.error || "The API failed to process the image.");
        }

        const { resultUrl } = data;
        const cacheDir = path.join(__dirname, "cache");
        if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
        
        const tempPath = path.join(cacheDir, `undress_${Date.now()}.png`);

        // Download the processed image
        const imgRes = await axios.get(resultUrl, { responseType: 'arraybuffer' });
        fs.writeFileSync(tempPath, Buffer.from(imgRes.data));

        // Send the final result
        await api.sendMessage({
          body: "Processed successfully 😛",
          attachment: fs.createReadStream(tempPath)
        }, threadID, () => {
          // Cleanup
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          if (info.messageID) api.unsendMessage(info.messageID);
        }, messageID);

      } catch (error) {
        if (info.messageID) api.unsendMessage(info.messageID);
        const errorMsg = error.response?.data?.error || error.message || "Unknown error";
        global.logger.error(`Error in undress: ${errorMsg}`);
        return api.sendMessage(`⚠️ Error: ${errorMsg}`, threadID, messageID);
      }
    }, messageID);
  }
};