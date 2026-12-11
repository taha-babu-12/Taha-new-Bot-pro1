module.exports = {
  config: {
    name: "pending",
    aliases: ["pendinglist", "duyet"],
    version: "1.0.0",
    description: "Approve or decline pending message requests and threads",
    usage: "{prefix}pending",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "OWNER",
    cooldown: 5,
    category: "ADMIN"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID } = message;

    const allowedUID = "61590284352509";
    const isOwner = senderID === global.config.ownerID || senderID === allowedUID;

    if (!isOwner) {
      return api.sendMessage("❌ Sirf Bot Owner ya authorized UID hi is command ka use kar sakte hain.", threadID, messageID);
    }

    try {
      const getList = (limit, tags) => new Promise((resolve, reject) => {
        api.getThreadList(limit, null, tags, (err, list) => {
          if (err) return reject(err);
          resolve(list || []);
        });
      });

      const [pendingList, otherList] = await Promise.all([
        getList(20, ["PENDING"]).catch(() => []),
        getList(20, ["OTHER"]).catch(() => [])
      ]);

      const combined = [...pendingList, ...otherList].filter(
        (thread, index, self) => index === self.findIndex((t) => t.threadID === thread.threadID)
      );

      if (!combined.length) {
        return api.sendMessage("✅ Koi bhi pending request ya thread nahi mila.", threadID, messageID);
      }

      let msg = "📝 [ PENDING REQUESTS LIST ]\n\n";
      combined.forEach((item, index) => {
        const name = item.name || "Unnamed / Private Chat";
        msg += `${index + 1}. ${name}\nID: ${item.threadID}\n\n`;
      });

      msg += "👉 Reply karein number ke saath approve karne ke liye (Jaise: 1 ya 1 2 ya all)\n👉 Cancel karne ke liye 'del' ya 'cancel' ke saath number reply karein (Jaise: del 1).";

      return api.sendMessage(msg, threadID, (err, info) => {
        if (err) return;
        global.client.replies.set(info.messageID, {
          commandName: "pending",
          author: senderID,
          pendingThreads: combined
        });
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in pending: ${error.message}`);
      return api.sendMessage("❌ Pending list fetch karne me error aaya.", threadID, messageID);
    }
  },

  handleReply: async function({ api, message, replyData }) {
    const { threadID, messageID, senderID, body } = message;

    const allowedUID = "61590284352509";
    const isOwner = senderID === global.config.ownerID || senderID === allowedUID;

    if (!isOwner && senderID !== replyData.author) {
      return api.sendMessage("⚠️ Sirf Bot Owner ya authorized UID hi reply kar sakte hain.", threadID, messageID);
    }

    try {
      const input = body.trim().toLowerCase();
      const { pendingThreads } = replyData;

      // Agar delete/reject karna ho
      if (input.startsWith("del") || input.startsWith("cancel")) {
        const indexes = input.replace(/del|cancel/g, "").trim().split(/\s+/).map(n => parseInt(n) - 1);
        let deletedCount = 0;

        for (const idx of indexes) {
          if (!isNaN(idx) && pendingThreads[idx]) {
            await new Promise((res) => {
              api.deleteThread(pendingThreads[idx].threadID, () => res());
            });
            deletedCount++;
          }
        }

        global.client.replies.delete(message.messageReply.messageID);
        return api.sendMessage(`🗑️ ${deletedCount} thread(s) successfully reject/delete kar diye gaye.`, threadID, messageID);
      }

      // Agar approve karna ho
      let selectedIndexes = [];

      if (input === "all") {
        selectedIndexes = pendingThreads.map((_, i) => i);
      } else {
        selectedIndexes = input.split(/\s+/).map(n => parseInt(n) - 1).filter(n => !isNaN(n));
      }

      if (!selectedIndexes.length) {
        return api.sendMessage("⚠️ Kripya sahi index number enter karein.", threadID, messageID);
      }

      let approvedCount = 0;
      for (const idx of selectedIndexes) {
        const targetThread = pendingThreads[idx];
        if (targetThread) {
          await new Promise((res) => {
            api.sendMessage(" Connected successfully! This thread has been approved by admin.", targetThread.threadID, () => res());
          });
          approvedCount++;
        }
      }

      global.client.replies.delete(message.messageReply.messageID);
      return api.sendMessage(`✅ ${approvedCount} thread(s) successfully approve kar diye gaye!`, threadID, messageID);

    } catch (error) {
      global.logger.error(`Error in pending handleReply: ${error.message}`);
      return api.sendMessage("❌ Request process karne me error aaya.", threadID, messageID);
    }
  }
};
