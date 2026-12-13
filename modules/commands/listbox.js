module.exports = {
  config: {
    name: "listbox",
    aliases: ["grouplist", "listgroup"],
    version: "2.7",
    description: "List all group chats the bot is in with options to leave or join.",
    usage: "{prefix}listbox [page_number]",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "ADMIN",
    cooldown: 5,
    category: "ADMIN"
  },

  run: async function ({ api, message, args }) {
    const { threadID, messageID, senderID } = message;
    try {
      const allThreads = await api.getThreadList(1000, null, ["INBOX"]);
      const filteredList = allThreads.filter(group => group.isGroup === true);

      if (filteredList.length === 0) {
        return api.sendMessage("No group chats found.", threadID, messageID);
      }

      const page = parseInt(args[0]) || 1;
      const limit = 10;
      const totalPages = Math.ceil(filteredList.length / limit);

      const msg = getPageMessage(filteredList, page, limit, totalPages);

      return api.sendMessage(msg, threadID, (err, info) => {
        if (err) return;
        const replies = global.client.replies.get(threadID) || [];
        replies.push({
          command: this.config.name,
          messageID: info.messageID,
          expectedSender: senderID,
          data: {
            allGroups: filteredList,
            page: page
          }
        });
        global.client.replies.set(threadID, replies);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in listbox: ${error.message}`);
      return api.sendMessage("❌ Error fetching group list.", threadID, messageID);
    }
  },

  handleReply: async function ({ api, message, args, replyData }) {
    const { threadID, messageID, senderID, body } = message;
    const { allGroups, page } = replyData;
    
    const input = body.trim();
    const inputArgs = input.split(/\s+/);
    const action = inputArgs[0].toLowerCase();

    const limit = 10;
    const totalPages = Math.ceil(allGroups.length / limit);

    if (action === "left" || action === "out") {
      const indexes = inputArgs.slice(1).map(n => parseInt(n)).filter(n => !isNaN(n));
      if (indexes.length === 0) {
        return api.sendMessage("⚠️ Please provide group number(s). Example: left 1 or left 1 2 3", threadID, messageID);
      }

      let leftCount = 0;
      for (const index of indexes) {
        const groupIndex = (page - 1) * limit + (index - 1);
        if (groupIndex >= 0 && groupIndex < allGroups.length) {
          const targetGroup = allGroups[groupIndex];
          try {
            await api.removeUserFromGroup(api.getCurrentUserID(), targetGroup.threadID);
            leftCount++;
          } catch (e) {
            global.logger.error(`Failed to leave thread ${targetGroup.threadID}: ${e.message}`);
          }
        }
      }
      return api.sendMessage(`✅ Left ${leftCount} group(s) successfully.`, threadID, messageID);
    }

    if (action === "join") {
      const index = parseInt(inputArgs[1]);
      if (isNaN(index)) {
        return api.sendMessage("⚠️ Please provide a group number. Example: join 1", threadID, messageID);
      }

      const groupIndex = (page - 1) * limit + (index - 1);
      if (groupIndex < 0 || groupIndex >= allGroups.length) {
        return api.sendMessage("⚠️ Invalid group number!", threadID, messageID);
      }

      const targetGroup = allGroups[groupIndex];
      const targetName = targetGroup.threadName || targetGroup.name || "Group";

      try {
        const threadInfo = await api.getThreadInfo(targetGroup.threadID);
        await api.addUserToGroup(senderID, targetGroup.threadID);

        if (threadInfo.approvalMode) {
          return api.sendMessage(`⚠️ The group's approval feature is on. The admin will approve you. You are on the pending list.`, threadID, messageID);
        } else {
          return api.sendMessage(`✅ You have been added to "${targetName}"!`, threadID, messageID);
        }
      } catch (err) {
        global.logger.error(`Join error: ${err.message}`);
        return api.sendMessage(`❌ Failed to add you to "${targetName}". Please check your privacy settings or bot permissions.`, threadID, messageID);
      }
    }

    let newPage = page;
    if (action === "next") {
      newPage = page + 1;
    } else if (action === "back") {
      newPage = page - 1;
    } else if (!isNaN(action)) {
      newPage = parseInt(action);
    } else {
      return;
    }

    if (newPage > totalPages || newPage < 1) {
      return api.sendMessage(`Invalid page! Please choose between 1 and ${totalPages}`, threadID, messageID);
    }

    const msg = getPageMessage(allGroups, newPage, limit, totalPages);

    try {
      await api.unsendMessage(messageID);
    } catch (e) {}

    return api.sendMessage(msg, threadID, (err, info) => {
      if (err) return;
      const replies = global.client.replies.get(threadID) || [];
      replies.push({
        command: this.config.name,
        messageID: info.messageID,
        expectedSender: senderID,
        data: {
          allGroups: allGroups,
          page: newPage
        }
      });
      global.client.replies.set(threadID, replies);
    }, messageID);
  }
};

function getPageMessage(groups, page, limit, totalPages) {
  const start = (page - 1) * limit;
  const end = start + limit;
  const pagedGroups = groups.slice(start, end);

  let message = `╭──────╮\n│ 𝐆𝐑𝐎𝐔𝐏 𝐋𝐈𝐒𝐓\n├──────┤\n`;
  pagedGroups.forEach((group, index) => {
    const groupName = group.threadName || group.name || "Unnamed Group";
    message += `│${index + 1}. ${groupName}\n│𝐓𝐈𝐃: ${group.threadID}\n├──────┤\n`;
  });
  message += `│ Page: ${page}/${totalPages}\n╰──────╯\n\n💡 Reply with:\n"next" - Next page\n"back" - Previous page\n"left [num]" - Leave group (e.g. left 1)\n"join [num]" - Add you to group (e.g. join 1)`;
  return message;
}
