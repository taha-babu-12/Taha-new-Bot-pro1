const axios = require("axios");

module.exports = {
  config: {
    name: "edit",
    aliases: [],
    version: "1.0.0",
    description: "AI image editor - reply to an image with a prompt",
    usage: "{prefix}edit [prompt]",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "IMAGE"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, messageReply } = message;

    try {
      const prompt = args.join(" ").trim();

      // Check if prompt is provided
      if (!prompt) {
        api.setMessageReaction("⚠️", messageID);
        return api.sendMessage("⚠️ | Please provide a prompt to edit the image.", threadID, messageID);
      }

      // Check if the user replied to an image
      if (!messageReply || !messageReply.attachments || messageReply.attachments.length === 0 || messageReply.attachments[0].type !== "photo") {
        api.setMessageReaction("🖼️", messageID);
        return api.sendMessage("🖼️ | Please reply to an image to use this command.", threadID, messageID);
      }

      api.setMessageReaction("⏳", messageID);

      const imageUrl = messageReply.attachments[0].url;
      const apiUrl = `https://azadx69x.is-a.dev/api/editor?url=${encodeURIComponent(imageUrl)}&prompt=${encodeURIComponent(prompt)}`;

      const response = await axios.get(apiUrl, { responseType: "stream" });

      api.setMessageReaction("✅", messageID);

      return api.sendMessage({
        body: `✨ ───────────────── ✨\n` +
              `𝐀𝐏𝐊𝐈 𝐏𝐈𝐂 𝐑𝐄𝐀𝐃𝐘 𝐇𝐀 👉 IMAGE 🥀\n` +
              `📝 Prompt: ${prompt}\n` +
              `»»𝐎𝐖𝐍𝐄𝐑««★™ »»𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍««\n` +
              `✨ ───────────────── ✨`,
        attachment: response.data
      }, threadID, messageID);

    } catch (error) {
      global.logger.error(`Error in edit command: ${error.message}`);
      api.setMessageReaction("❌", messageID);
      return api.sendMessage("❌ | Failed to process the image. API might be down.", threadID, messageID);
    }
  }
};
