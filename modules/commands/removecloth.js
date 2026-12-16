const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "removecloth",
    aliases: ["clothremove", "strip"],
    version: "1.0.0",
    description: "Remove clothing from an image using the OmegaTech API.",
    usage: "{prefix}removecloth (reply to an image or provide an image URL)",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 10,
    category: "NSFW"
  },
  run: async function({ api, message, args }) {
    const { threadID, messageID, messageReply, attachments } = message;

    try {
      let imageUrl = "";

      // Check if user replied to an image
      if (messageReply && messageReply.attachments && messageReply.attachments.length > 0) {
        const attachment = messageReply.attachments[0];
        if (attachment.type === "photo" || attachment.type === "image") {
          imageUrl = attachment.url;
        }
      } 
      // Check if user attached an image in the current message
      else if (attachments && attachments.length > 0) {
        const attachment = attachments[0];
        if (attachment.type === "photo" || attachment.type === "image") {
          imageUrl = attachment.url;
        }
      } 
      // Check if user provided a URL in args
      else if (args.length > 0 && args[0].startsWith("http")) {
        imageUrl = args[0];
      }

      if (!imageUrl) {
        return api.sendMessage("❌ Please reply to an image, attach an image, or provide an image URL to use this command.", threadID, messageID);
      }

      api.sendMessage("⏳ Processing image, please wait...", threadID, messageID);

      const apiUrl = `https://api.omegatech.app/api/tools/remove-cloth?url=${encodeURIComponent(imageUrl)}`;
      const response = await axios.get(apiUrl, { responseType: "arraybuffer" });

      const cacheDir = path.join(__dirname, "cache");
      if (!fs.existsSync(cacheDir)) {
        fs.mkdirSync(cacheDir, { recursive: true });
      }

      const tempPath = path.join(cacheDir, `removecloth_${Date.now()}.png`);
      fs.writeFileSync(tempPath, Buffer.from(response.data));

      return api.sendMessage(
        {
          body: "✨ Here is your processed image:",
          attachment: fs.createReadStream(tempPath)
        },
        threadID,
        () => {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        },
        messageID
      );

    } catch (error) {
      global.logger.error(`Error in removecloth command: ${error.message}`);
      return api.sendMessage("❌ An error occurred while processing the image. Please try again later.", threadID, messageID);
    }
  }
};
