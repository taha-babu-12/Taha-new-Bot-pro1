module.exports = {
config: {
    name: "antichange",
    aliases: ["antilockdown", "lockdown"],
    version: "1.0.0",
    description: "Controls anti-change lock system for threads",
    usage: "{prefix}antichange [on|off|groupname|groupimage|nickname] [on|off]",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "ADMIN",
    cooldown: 5,
    category: "MODERATION"
  },
  run: async function ({
    api: api,
    message: message,
    args: args
  }) {
    const {
      threadID: threadID,
      senderID: senderID
    } = message;
    try {
      const hasPermission = await global.permissions.checkPermission(senderID, "ADMIN");
      if (!hasPermission) {
        return api.sendMessage("⚠️ You do not have permission to use this command. Only bot owner and bot admin can use it.", threadID);
      }
      if (args.length === 0) {
        return showStatus(api, threadID);
      }
      const action = args[0].toLowerCase();
      const lockState = args[1] ? args[1].toLowerCase() : null;
      switch (action) {
        case "on":
          return enableFullLock(api, threadID, senderID);
        case "off":
          return disableAllLocks(api, threadID);
        case "groupname":
          return handleGroupNameLock(api, threadID, senderID, lockState);
        case "groupimage":
          return handleGroupImageLock(api, threadID, senderID, lockState);
        case "nickname":
          return handleNicknameLock(api, threadID, senderID, lockState);
        default:
          return api.sendMessage("⚠️ Invalid option. Available options:\n- antichange on: Enable full lock mode\n- antichange off: Disable all locks\n- antichange groupname [on|off]: Lock group name\n- antichange groupimage [on|off]: Lock group image\n- antichange nickname [on|off]: Lock all nicknames\n\nNote: When any lock is enabled, only bot owner and bot admin can make changes. Everyone else (including group admins and supporters) will be blocked.", threadID);
      }
    } catch (error) {
      global.logger.error("Error in antichange command:", error.message);
      return api.sendMessage("❌ An error occurred while processing your request.", threadID);
    }
  }
};
async function showStatus(api, threadID) {
  try {
    const lockRecord = await global.AntiThread.findOne({
      threadID: threadID
    });
    if (!lockRecord) {
      return api.sendMessage("🔓 Anti-change system is not enabled for this group.", threadID);
    }
    let statusText = "🔒 **Anti-Change System Status**\n\n";
    statusText += "- Full Lock: " + (lockRecord.fullLock ? "✅ ON" : "❌ OFF") + "\n";
    if (lockRecord.fullLock) {
      statusText += "  • Only bot owner and bot admin can interact with the bot\n";
      statusText += "  • Bot will not respond to regular users' messages or commands\n";
    }
    statusText += "- Group Name Lock: " + (lockRecord.groupNameLock ? "✅ ON" : "❌ OFF") + "\n";
    if (lockRecord.groupNameLock) {
      statusText += "  • Only bot owner and bot admin can change the group name\n";
      statusText += "  • Update notifications are suppressed when this is enabled\n";
    }
    statusText += "- Group Image Lock: " + (lockRecord.groupImageLock ? "✅ ON" : "❌ OFF") + "\n";
    if (lockRecord.groupImageLock) {
      statusText += "  • Only bot owner and bot admin can change the group image\n";
      statusText += "  • Update notifications are suppressed when this is enabled\n";
    }
    statusText += "- Nickname Lock: " + (lockRecord.nicknameLock ? "✅ ON" : "❌ OFF") + "\n";
    if (lockRecord.nicknameLock) {
      statusText += "  • Only bot owner and bot admin can change nicknames\n";
      statusText += "  • Update notifications are suppressed when this is enabled\n";
    }
    if (lockRecord.originalGroupName) {
      statusText += "\nProtected Group Name: \"" + lockRecord.originalGroupName + "\"";
    }
    return api.sendMessage(statusText, threadID);
  } catch (error) {
    global.logger.error("Error showing anti-change status:", error.message);
    return api.sendMessage("❌ An error occurred while retrieving anti-change status.", threadID);
  }
}
async function enableFullLock(api, threadID, actorID) {
  try {
    const threadInfo = await new Promise((resolve, reject) => {
      api.getThreadInfo(threadID, (error, info) => {
        if (error) {
          return reject(error);
        }
        resolve(info);
      });
    });
    const threadRecord = await global.Thread.findOne({
      threadID: threadID
    });
    if (!threadRecord) {
      return api.sendMessage("❌ Thread not found in database.", threadID);
    }
    let lockRecord = await global.AntiThread.findOne({
      threadID: threadID
    });
    if (!lockRecord) {
      lockRecord = new global.AntiThread({
        threadID: threadID,
        fullLock: true,
        groupNameLock: true,
        groupImageLock: true,
        nicknameLock: true,
        originalGroupName: threadInfo.threadName || threadRecord.threadName,
        originalGroupImage: threadInfo.imageSrc || null,
        originalNicknames: []
      });
      if (threadInfo.nicknames) {
        for (const userID in threadInfo.nicknames) {
          lockRecord.originalNicknames.push({
            userID: userID,
            nickname: threadInfo.nicknames[userID]
          });
        }
      } else if (threadRecord.users) {
        for (const user of threadRecord.users) {
          if (user.nickname) {
            lockRecord.originalNicknames.push({
              userID: user.id,
              nickname: user.nickname
            });
          }
        }
      }
    } else {
      lockRecord.fullLock = true;
      lockRecord.groupNameLock = true;
      lockRecord.groupImageLock = true;
      lockRecord.nicknameLock = true;
      lockRecord.lastUpdated = new Date();
    }
    await lockRecord.save();
    return api.sendMessage("🔒 Full lock mode enabled. Only bot owner and bot admin can interact with this group.\n\n- Group name is locked\n- Group image is locked\n- All nicknames are locked\n- Bot will not respond to any messages or commands from regular users\n- Only bot owner and bot admin can use commands", threadID);
  } catch (error) {
    global.logger.error("Error enabling full lock:", error.message);
    return api.sendMessage("❌ An error occurred while enabling full lock mode.", threadID);
  }
}
async function disableAllLocks(api, threadID) {
  try {
    const result = await global.AntiThread.deleteOne({
      threadID: threadID
    });
    if (result.deletedCount > 0) {
      return api.sendMessage("🔓 All locks have been disabled for this group.", threadID);
    } else {
      return api.sendMessage("ℹ️ Anti-change system was not enabled for this group.", threadID);
    }
  } catch (error) {
    global.logger.error("Error disabling all locks:", error.message);
    return api.sendMessage("❌ An error occurred while disabling locks.", threadID);
  }
}
async function handleGroupNameLock(api, threadID, actorID, lockState) {
  try {
    if (!lockState || lockState !== "on" && lockState !== "off") {
      return api.sendMessage("⚠️ Please specify either \"on\" or \"off\" for group name lock.", threadID);
    }
    if (lockState === "off") {
      const lockRecord = await global.AntiThread.findOne({
        threadID: threadID
      });
      if (!lockRecord) {
        return api.sendMessage("ℹ️ Group name lock is not enabled.", threadID);
      }
      lockRecord.groupNameLock = false;
      if (!lockRecord.fullLock && !lockRecord.groupNameLock && !lockRecord.groupImageLock && !lockRecord.nicknameLock) {
        await global.AntiThread.deleteOne({
          threadID: threadID
        });
        return api.sendMessage("🔓 Group name lock has been disabled. All locks are now off.", threadID);
      }
      await lockRecord.save();
      return api.sendMessage("🔓 Group name lock has been disabled.", threadID);
    } else {
      const threadInfo = await new Promise((resolve, reject) => {
        api.getThreadInfo(threadID, (error, info) => {
          if (error) {
            return reject(error);
          }
          resolve(info);
        });
      });
      const threadRecord = await global.Thread.findOne({
        threadID: threadID
      });
      if (!threadRecord) {
        return api.sendMessage("❌ Thread not found in database.", threadID);
      }
      let lockRecord = await global.AntiThread.findOne({
        threadID: threadID
      });
      if (!lockRecord) {
        lockRecord = new global.AntiThread({
          threadID: threadID,
          fullLock: false,
          groupNameLock: true,
          groupImageLock: false,
          nicknameLock: false,
          originalGroupName: threadInfo.threadName || threadRecord.threadName,
          originalGroupImage: null,
          originalNicknames: []
        });
      } else {
        lockRecord.groupNameLock = true;
        lockRecord.originalGroupName = threadInfo.threadName || threadRecord.threadName;
        lockRecord.lastUpdated = new Date();
      }
      await lockRecord.save();
      return api.sendMessage("🔒 Group name lock has been enabled.\n\n" + ("Protected Group Name: \"" + lockRecord.originalGroupName + "\"\n\n") + "Only bot owner and bot admin can change the group name.", threadID);
    }
  } catch (error) {
    global.logger.error("Error handling group name lock:", error.message);
    return api.sendMessage("❌ An error occurred while processing your request.", threadID);
  }
}
async function handleGroupImageLock(api, threadID, actorID, lockState) {
  try {
    if (!lockState || lockState !== "on" && lockState !== "off") {
      return api.sendMessage("⚠️ Please specify either \"on\" or \"off\" for group image lock.", threadID);
    }
    if (lockState === "off") {
      const lockRecord = await global.AntiThread.findOne({
        threadID: threadID
      });
      if (!lockRecord) {
        return api.sendMessage("ℹ️ Group image lock is not enabled.", threadID);
      }
      lockRecord.groupImageLock = false;
      if (!lockRecord.fullLock && !lockRecord.groupNameLock && !lockRecord.groupImageLock && !lockRecord.nicknameLock) {
        await global.AntiThread.deleteOne({
          threadID: threadID
        });
        return api.sendMessage("🔓 Group image lock has been disabled. All locks are now off.", threadID);
      }
      await lockRecord.save();
      return api.sendMessage("🔓 Group image lock has been disabled.", threadID);
    } else {
      const threadInfo = await new Promise((resolve, reject) => {
        api.getThreadInfo(threadID, (error, info) => {
          if (error) {
            return reject(error);
          }
          resolve(info);
        });
      });
      let lockRecord = await global.AntiThread.findOne({
        threadID: threadID
      });
      if (!lockRecord) {
        lockRecord = new global.AntiThread({
          threadID: threadID,
          fullLock: false,
          groupNameLock: false,
          groupImageLock: true,
          nicknameLock: false,
          originalGroupName: null,
          originalGroupImage: threadInfo.imageSrc || null,
          originalNicknames: []
        });
      } else {
        lockRecord.groupImageLock = true;
        lockRecord.originalGroupImage = threadInfo.imageSrc || null;
        lockRecord.lastUpdated = new Date();
      }
      await lockRecord.save();
      return api.sendMessage("🔒 Group image lock has been enabled.\n\nThe current group image is now protected.\n\nOnly bot owner and bot admin can change the group image.", threadID);
    }
  } catch (error) {
    global.logger.error("Error handling group image lock:", error.message);
    return api.sendMessage("❌ An error occurred while processing your request.", threadID);
  }
}
async function handleNicknameLock(api, threadID, actorID, lockState) {
  try {
    if (!lockState || lockState !== "on" && lockState !== "off") {
      return api.sendMessage("⚠️ Please specify either \"on\" or \"off\" for nickname lock.", threadID);
    }
    if (lockState === "off") {
      const lockRecord = await global.AntiThread.findOne({
        threadID: threadID
      });
      if (!lockRecord) {
        return api.sendMessage("ℹ️ Nickname lock is not enabled.", threadID);
      }
      lockRecord.nicknameLock = false;
      if (!lockRecord.fullLock && !lockRecord.groupNameLock && !lockRecord.groupImageLock && !lockRecord.nicknameLock) {
        await global.AntiThread.deleteOne({
          threadID: threadID
        });
        return api.sendMessage("🔓 Nickname lock has been disabled. All locks are now off.", threadID);
      }
      await lockRecord.save();
      return api.sendMessage("🔓 Nickname lock has been disabled.", threadID);
    } else {
      const threadInfo = await new Promise((resolve, reject) => {
        api.getThreadInfo(threadID, (error, info) => {
          if (error) {
            return reject(error);
          }
          resolve(info);
        });
      });
      const threadRecord = await global.Thread.findOne({
        threadID: threadID
      });
      if (!threadRecord) {
        return api.sendMessage("❌ Thread not found in database.", threadID);
      }
      let lockRecord = await global.AntiThread.findOne({
        threadID: threadID
      });
      if (!lockRecord) {
        lockRecord = new global.AntiThread({
          threadID: threadID,
          fullLock: false,
          groupNameLock: false,
          groupImageLock: false,
          nicknameLock: true,
          originalGroupName: null,
          originalGroupImage: null,
          originalNicknames: []
        });
        if (threadInfo.nicknames) {
          for (const userID in threadInfo.nicknames) {
            lockRecord.originalNicknames.push({
              userID: userID,
              nickname: threadInfo.nicknames[userID]
            });
          }
        } else if (threadRecord.users) {
          for (const user of threadRecord.users) {
            if (user.nickname) {
              lockRecord.originalNicknames.push({
                userID: user.id,
                nickname: user.nickname
              });
            }
          }
        }
      } else {
        lockRecord.nicknameLock = true;
        lockRecord.lastUpdated = new Date();
        lockRecord.originalNicknames = [];
        if (threadInfo.nicknames) {
          for (const userID in threadInfo.nicknames) {
            lockRecord.originalNicknames.push({
              userID: userID,
              nickname: threadInfo.nicknames[userID]
            });
          }
        } else if (threadRecord.users) {
          for (const user of threadRecord.users) {
            if (user.nickname) {
              lockRecord.originalNicknames.push({
                userID: user.id,
                nickname: user.nickname
              });
            }
          }
        }
      }
      await lockRecord.save();
      return api.sendMessage("🔒 Nickname lock has been enabled.\n\nAll current nicknames are now protected.\n\nOnly bot owner and bot admin can change nicknames.", threadID);
    }
  } catch (error) {
    global.logger.error("Error handling nickname lock:", error.message);
    return api.sendMessage("❌ An error occurred while processing your request.", threadID);
  }
}
