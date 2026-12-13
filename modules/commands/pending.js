module.exports = {
  config: {
    name: "pending",
    aliases: [],
    version: "1.0.5",
    description: "Manage bot's waiting messages and pending threads",
    usage: "{prefix}pending",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "ADMIN",
    cooldown: 5,
    category: "SYSTEM"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID } = message;
    const commandName = this.config.name;
    let msg = "", index = 1;

    try {
      const spam = await api.getThreadList(100, null, ["OTHER"]) || [];
      const pending = await api.getThreadList(100, null, ["PENDING"]) || [];
      const list = [...spam, ...pending].filter(group => group.isSubscribed && group.isGroup);

      if (list.length === 0) {
        return api.sendMessage("「PENDING」𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍 Koi Pending List Nahi Hai", threadID, messageID);
      }

      for (const single of list) {
        msg += `${index++}/ ${single.name || "Unnamed"}(${single.threadID})\n`;
      }

      return api.sendMessage(`»「PENDING」«❮ The whole number of threads to approve is: ${list.length} thread ❯\n\n${msg}`, threadID, (error, info) => {
        const replies = global.client.replies.get(threadID) || [];
        replies.push({
          command: commandName,
          messageID: info.messageID,
          expectedSender: senderID,
          data: { pending: list }
        });
        global.client.replies.set(threadID, replies);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in pending command: ${error.message}`);
      return api.sendMessage("Can't get the pending list!", threadID, messageID);
    }
  },

  handleReply: async function({ api, message, args, replyData }) {
    const { threadID, messageID, body } = message;
    const { pending } = replyData;
    let count = 0;

    try {
      if (isNaN(body) && (body.indexOf("c") === 0 || body.indexOf("cancel") === 0)) {
        const index = body.slice(1).trim().split(/\s+/);
        for (const singleIndex of index) {
          const num = parseInt(singleIndex);
          if (isNaN(num) || num <= 0 || num > pending.length) {
            return api.sendMessage(`${singleIndex} is not a valid number`, threadID, messageID);
          }
          await api.removeUserFromGroup(api.getCurrentUserID(), pending[num - 1].threadID);
          count += 1;
        }
        return api.sendMessage(`Refused ${count} thread!`, threadID, messageID);
      } else {
        const index = body.split(/\s+/);
        for (const singleIndex of index) {
          const num = parseInt(singleIndex);
          if (isNaN(num) || num <= 0 || num > pending.length) {
            return api.sendMessage(`${singleIndex} is not a valid number`, threadID, messageID);
          }
          await api.sendMessage("𝐓𝐀𝐇𝐀-𝐁𝐀𝐁𝐔 𝐁𝐎𝐒𝐒 𝐍𝐄 𝐀𝐏𝐏𝐑𝐎𝐕𝐄 𝐃𝐄 𝐃𝐈𝐘𝐀 𝐀𝐏𝐊𝐄 𝐆𝐑𝐎𝐔𝐏 𝐊𝐎 𝐀𝐁 𝐌𝐀𝐙𝐘 𝐊𝐀𝐑𝐎 𝐄𝐍𝐉𝐎𝐘 𝐊𝐀𝐑𝐎 𝐁𝐎𝐓 𝐉𝐀𝐍𝐔 𝐊𝐎🥀!\nuse .help for more info :>", pending[num - 1].threadID);
          count += 1;
        }
        return api.sendMessage(`Approved successfully ${count} threads!`, threadID, messageID);
      }
    } catch (error) {
      global.logger.error(`Error in pending handleReply: ${error.message}`);
      return api.sendMessage("❌ An error occurred while processing your request.", threadID, messageID);
    }
  }
};
