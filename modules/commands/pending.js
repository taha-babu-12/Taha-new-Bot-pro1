const axios = require("axios");

module.exports = {
  config: {
    name: "pending",
    aliases: [],
    version: "1.0.0",
    description: "Pending groups ki list dekhein aur approve karein",
    usage: "{prefix}pending",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "ADMIN",
    cooldown: 5,
    category: "SYSTEM"
  },

  run: async function({ api, message }) {
    const { threadID, messageID, senderID } = message;

    try {
      // Pending aur Other messages ki list nikalna
      const spamThreads = await api.getThreadList(100, null, ["OTHER"]);
      const pendingThreads = await api.getThreadList(100, null, ["PENDING"]);
      const allPending = [...spamThreads, ...pendingThreads];

      if (allPending.length === 0) {
        return api.sendMessage("❌ Is waqt koi bhi pending group request nahi hai.", threadID, messageID);
      }

      let msg = "📝 Pending Groups ki List:\n\n";
      let listData = [];

      allPending.forEach((thread, index) => {
        const name = thread.name || "Unknown Group";
        const id = thread.threadID;
        msg += `${index + 1}. ${name}\n🆔 ID: ${id}\n\n`;
        listData.push({
          threadID: id,
          name: name
        });
      });

      msg += "👉 Kisi group ko approve karne ke liye uske number se reply karein.";

      return api.sendMessage(msg, threadID, (err, info) => {
        if (err) return global.logger.error(err);

        const replies = global.client.replies.get(threadID) || [];
        replies.push({
          command: this.config.name,
          messageID: info.messageID,
          author: senderID,
          pendingThreads: listData
        });
        global.client.replies.set(threadID, replies);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in pending command: ${error.message}`);
      return api.sendMessage("❌ Pending list check karne mein error aaya.", threadID, messageID);
    }
  },

  handleReply: async function({ api, message, replyData }) {
    const { threadID, messageID, body, senderID } = message;
    const { author, pendingThreads } = replyData;

    // Sirf wahi banda reply kar sake jisne command chalayi thi
    if (senderID !== author) {
      return api.sendMessage("❌ Sirf admin hi is list ko control kar sakta hai.", threadID, messageID);
    }

    const input = body.trim();
    const index = parseInt(input) - 1;

    if (isNaN(input) || index < 0 || index >= pendingThreads.length) {
      return api.sendMessage("❌ Galat number! List mein diye gaye sahi number ka chunav karein.", threadID, messageID);
    }

    const targetThread = pendingThreads[index];

    try {
      // Group ko approve karne ke liye usme ek message bhejna hota hai
      await api.sendMessage("✅ Bot successfully approved this group! Hello everyone.", targetThread.threadID);
      
      return api.sendMessage(`✅ Approved: ${targetThread.name}\nBot ab us group mein active hai.`, threadID, messageID);
    } catch (error) {
      global.logger.error(`Error approving thread: ${error.message}`);
      return api.sendMessage(`❌ ${targetThread.name} ko approve nahi kiya ja saka.`, threadID, messageID);
    }
  }
};
