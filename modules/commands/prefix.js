const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "prefix",
    aliases: [],
    version: "1.0.0",
    description: "View or change bot prefix",
    usage: "{prefix}prefix [newPrefix] | {prefix}prefix reset",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "SYSTEM"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID } = message;
    
    try {
      if (!args[0]) {
        return api.sendMessage(`Usage:\n${global.config.prefix}prefix <new prefix>\n${global.config.prefix}prefix reset`, threadID, messageID);
      }

      // Handle Reset
      if (args[0] === "reset") {
        const threadData = await global.Thread.getData(threadID);
        if (threadData) {
          threadData.settings.prefix = null;
          await global.Thread.setData(threadID, threadData);
        }
        return api.sendMessage(`✅ Prefix has been reset to default: ${global.config.prefix}`, threadID, messageID);
      }

      // Handle Prefix Change
      const newPrefix = args[0];
      const isGlobal = args[1] === "-g";

      // Check permission for global change
      if (isGlobal) {
        const isAdmin = global.config.adminIDs.includes(senderID) || senderID === global.config.ownerID;
        if (!isAdmin) {
          return api.sendMessage("⛔ Only bot admins can change the global prefix!", threadID, messageID);
        }
      }

      const msg = isGlobal ? "React to this message to confirm GLOBAL prefix update." : "React to this message to confirm this chat's prefix update.";

      return api.sendMessage(msg, threadID, (err, info) => {
        global.client.reactions.set(info.messageID, {
          command: this.config.name,
          messageID: info.messageID,
          author: senderID,
          newPrefix: newPrefix,
          setGlobal: isGlobal
        });
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in prefix command: ${error.message}`);
      return api.sendMessage("❌ An error occurred while processing prefix change.", threadID, messageID);
    }
  },

  handleReaction: async function({ api, message, reaction, reactionData }) {
    const { threadID, messageID, userID } = reaction;
    const { author, newPrefix, setGlobal } = reactionData;

    if (userID !== author) return;

    try {
      if (setGlobal) {
        // This usually requires writing to config.json
        global.config.prefix = newPrefix;
        // In a real environment, you'd use fs.writeFileSync to global.client.configPath
        return api.sendMessage(`✅ Global prefix changed to: ${newPrefix}`, threadID, messageID);
      } else {
        // Change for current thread
        const threadData = await global.Thread.getData(threadID) || { settings: {} };
        threadData.settings.prefix = newPrefix;
        await global.Thread.setData(threadID, threadData);
        
        return api.sendMessage(`✅ Chat prefix changed to: ${newPrefix}`, threadID, messageID);
      }
    } catch (error) {
      return api.sendMessage("❌ Failed to update prefix.", threadID, messageID);
    }
  },

  handleEvent: async function({ api, message }) {
    const { threadID, messageID, body, senderID } = message;
    if (!body) return;

    if (body.toLowerCase() === "prefix") {
      try {
        const threadData = await global.Thread.getData(threadID);
        const threadPrefix = threadData?.settings?.prefix || global.config.prefix;
        const globalPrefix = global.config.prefix;
        
        const userInfo = await api.getUserInfo(senderID);
        const name = userInfo[senderID].name;

        const currentTime = new Date().toLocaleTimeString("en-US", {
          hour12: true,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          timeZone: "Asia/Karachi"
        });

        const videoUrl = "https://files.catbox.moe/5ygqm3.mp4";
        const tempPath = path.join(__dirname, "cache", `prefix_video_${Date.now()}.mp4`);

        // Download video
        const response = await axios.get(videoUrl, { responseType: 'arraybuffer' });
        fs.writeFileSync(tempPath, Buffer.from(response.data));

        const msg = {
          body: `🌐 𝐆𝐥𝐨𝐛𝐚𝐥 𝐩𝐫𝐞𝐟𝐢𝐱: ${globalPrefix}\n👨‍💻 𝐘𝐨𝐮𝐫 𝐠𝐫𝐨𝐮𝐩 𝐩𝐫𝐞𝐟𝐢𝐱: ${threadPrefix}\n\n╭‣ 𝐀𝐝𝐦𝐢𝐧 👑\n╰‣  TAHA KHAN\n\n╭‣ 𝐅𝐚𝐜𝐞𝐛𝐨𝐨𝐤 ⓕ\n╰‣ m.facebook.com/100075933317520`,
          attachment: fs.createReadStream(tempPath)
        };

        return api.sendMessage(msg, threadID, () => {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        }, messageID);

      } catch (error) {
        global.logger.error("Error in prefix handleEvent: " + error.message);
      }
    }
  }
};