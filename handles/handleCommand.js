module.exports = async function ({
  api: param_001,
  message: param_002
}) {
  try {
    const {
      body: local_003,
      senderID: local_004,
      threadID: local_005,
      messageID: local_006
    } = param_002;
    if (!global.config.commandEnabled) {
      return global.logger.debug("Commands are disabled");
    }
    if (!local_003) {
      return;
    }
    const local_007 = await global.AntiThread.findOne({
      threadID: local_005,
      fullLock: true
    });
    if (local_007) {
      const local_030 = await global.permissions.checkPermission(local_004, "SUPPORTER");
      if (!local_030) {
        return;
      }
    }
    let local_008;
    let local_009;
    let local_010 = false;
    if (local_003.startsWith(global.config.prefix)) {
      local_008 = local_003.slice(global.config.prefix.length).trim().split(/\s+/);
      local_009 = local_008.shift().toLowerCase();
      local_010 = true;
    } else {
      local_008 = local_003.trim().split(/\s+/);
      local_009 = local_008.shift().toLowerCase();
      local_010 = false;
    }
    const local_011 = global.client.commands.get(local_009) || [...global.client.commands.values()].find(param_031 => param_031.config.aliases && param_031.config.aliases.includes(local_009));
    if (local_011) {
      global.logger.debug("Found command: " + local_011.config.name);
    } else {
      global.logger.debug("Command not found: " + local_009);
      return;
    }
    if (!local_010 && local_011.config.hasPrefix === true) {
      global.logger.debug("Command " + local_011.config.name + " requires prefix but was called without one");
      return;
    }
    global.logger.system("Command " + local_009 + " proceeding to execution");
    if (global.config.adminOnlyMode && global.config.adminOnlyMode.global) {
      const local_032 = local_004 === global.config.ownerID;
      const local_033 = global.config.adminIDs.includes(local_004);
      const local_034 = global.config.supportIDs.includes(local_004);
      let local_035 = false;
      switch (global.config.adminOnlyMode.mode) {
        case "owner":
          local_035 = local_032;
          break;
        case "admin":
          local_035 = local_032 || local_033;
          break;
        case "support":
          local_035 = local_032 || local_033 || local_034;
          break;
        default:
          local_035 = true;
      }
      if (!local_035) {
        const local_036 = Date.now();
        const local_037 = 300000;
        if (!global.adminModeCooldowns) {
          global.adminModeCooldowns = new Map();
        }
        const local_038 = global.adminModeCooldowns.get(local_004);
        if (local_038 && local_036 - local_038 < local_037) {
          return;
        }
        global.adminModeCooldowns.set(local_004, local_036);
        return global.api.sendMessage("❌ Bot is in " + global.config.adminOnlyMode.mode + "-only mode globally.\nOnly " + global.config.adminOnlyMode.mode + "s can use commands.\n\n⏰ You can only receive this message once every 5 minutes.", local_005, local_006);
      }
    }
    const local_012 = await global.Thread.findOne({
      threadID: local_005
    });
    if (local_012 && local_012.settings && local_012.settings.adminOnlyMode) {
      const local_039 = local_004 === global.config.ownerID;
      const local_040 = global.config.adminIDs.includes(local_004);
      const local_041 = global.config.supportIDs.includes(local_004);
      let local_042 = false;
      switch (local_012.settings.adminOnlyMode) {
        case "owner":
          local_042 = local_039;
          break;
        case "admin":
          local_042 = local_039 || local_040;
          break;
        case "support":
          local_042 = local_039 || local_040 || local_041;
          break;
        default:
          local_042 = true;
      }
      if (!local_042) {
        const local_043 = Date.now();
        const local_044 = 300000;
        const local_045 = local_004 + "_" + local_005;
        if (!global.adminModeCooldowns) {
          global.adminModeCooldowns = new Map();
        }
        const local_046 = global.adminModeCooldowns.get(local_045);
        if (local_046 && local_043 - local_046 < local_044) {
          return;
        }
        global.adminModeCooldowns.set(local_045, local_043);
        return global.api.sendMessage("❌ This group is in " + local_012.settings.adminOnlyMode + "-only mode.\nOnly " + local_012.settings.adminOnlyMode + "s can use commands in this group.\n\n⏰ You can only receive this message once every 5 minutes in this group.", local_005, local_006);
      }
    }
    if (local_012?.settings?.bannedCommands?.length > 0) {
      const local_047 = local_011.config.name.toLowerCase();
      const local_048 = local_012.settings.bannedCommands.some(param_049 => param_049.toLowerCase() === local_047);
      if (local_048) {
        const local_050 = await global.permissions.checkPermission(local_004, "SUPPORTER");
        if (!local_050) {
          const local_051 = Date.now();
          const local_052 = 300000;
          const local_053 = "banned_cmd_" + local_004 + "_" + local_005;
          if (!global.bannedCommandCooldowns) {
            global.bannedCommandCooldowns = new Map();
          }
          const local_054 = global.bannedCommandCooldowns.get(local_053);
          if (local_054 && local_051 - local_054 < local_052) {
            return;
          }
          global.bannedCommandCooldowns.set(local_053, local_051);
          return global.api.sendMessage("🚫 The \"" + local_011.config.name + "\" command is banned in this group.", local_005, local_006);
        }
      }
    }
    const local_013 = await global.User.findOne({
      userID: local_004
    });
    const local_014 = local_004 === global.config.ownerID;
    const local_015 = global.config.adminIDs.includes(local_004);
    const local_016 = global.config.supportIDs.includes(local_004);
    if (local_013 && local_013.isBanned && !local_014) {
      const local_055 = 60000;
      const local_056 = Date.now();
      if (!global.banMessageTracker) {
        global.banMessageTracker = new Map();
      }
      const local_057 = global.banMessageTracker.get(local_004);
      if (!local_057 || local_056 - local_057 >= local_055) {
        global.banMessageTracker.set(local_004, local_056);
        for (const [local_058, local_059] of global.banMessageTracker.entries()) {
          if (local_056 - local_059 > 120000) {
            global.banMessageTracker.delete(local_058);
          }
        }
        return global.api.sendMessage("🚫 You are banned from using bot commands.\n\n📝 Reason: " + (local_013.banReason || "No reason provided") + "\n⏰ This message will only show once per minute.", local_005, local_006);
      }
      return;
    }
    const local_017 = await global.Thread.findOne({
      threadID: local_005
    });
    if (local_017 && local_017.isBanned && !local_014 && !local_015 && !local_016) {
      return global.api.sendMessage("This group is banned from using bot commands. Reason: " + (local_017.banReason || "No reason provided"), local_005, local_006);
    }
    const local_018 = local_011.config.category?.toUpperCase();
    if (local_018 === "NSFW") {
      const local_060 = await global.Thread.findOne({
        threadID: local_005
      });
      const local_061 = local_060?.settings?.nsfw || false;
      if (!local_061) {
        return global.api.sendMessage("🔞 This command requires NSFW to be enabled in this thread.\nAsk an admin to use: " + global.config.prefix + "nsfw on", local_005, local_006);
      }
    }
    const local_019 = local_011.config.permission || "PUBLIC";
    const local_020 = await global.permissions.checkPermission(local_004, local_019);
    if (!local_020) {
      return global.api.sendMessage("You do not have permission to use this command. Required permission: " + local_019, local_005, local_006);
    }
    let local_021 = (local_011.config.cooldown || 5) * 1000;
    const local_022 = Date.now();
    const local_023 = global.client.cooldowns;
    let local_024 = false;
    let local_025 = 0;
    const local_026 = await global.Currency.findOne({
      userID: local_004
    });
    if (local_026 && local_026.inventory && Array.isArray(local_026.inventory)) {
      const local_062 = new Date();
      const local_063 = local_026.inventory.find(param_064 => param_064.id === "vip" && param_064.expiry && new Date(param_064.expiry) > local_062);
      if (local_063) {
        local_024 = true;
        local_025 = 0.5;
        local_021 = Math.floor(local_021 * (1 - local_025));
      }
    }
    const local_027 = local_004 + "_" + local_009;
    if (local_023.has(local_027)) {
      const local_065 = local_023.get(local_027) + local_021;
      if (local_022 < local_065) {
        const local_066 = (local_065 - local_022) / 1000;
        let local_067 = "Please wait " + local_066.toFixed(1) + " more second(s) before using the " + local_009 + " command again.";
        if (local_024) {
          local_067 += "\n🌟 VIP Status: Cooldown reduced by " + local_025 * 100 + "%";
        }
        return global.api.sendMessage(local_067, local_005, local_006);
      }
    }
    local_023.set(local_027, local_022);
    setTimeout(() => local_023.delete(local_027), local_021);
    try {
      const local_068 = global.client.commands.get("spamban");
      if (local_068 && local_068.trackSpamUsage) {
        const local_069 = await local_068.trackSpamUsage(local_004, param_001, local_005);
        if (local_069) {
          return;
        }
      }
    } catch (local_070) {
      console.error("Spam tracking error:", local_070?.message || local_070 || "Unknown error");
    }
    global.logger.command(local_004 + " used command " + local_009 + " in thread " + local_005);
    try {
      const local_071 = global.client.commands.get("logs");
      if (local_071 && local_071.logMessage) {
        const local_072 = await new Promise((param_077, param_078) => {
          param_001.getUserInfo(local_004, (param_079, param_080) => {
            if (param_079) {
              return param_078(param_079);
            }
            param_077(param_080[local_004]);
          });
        });
        const local_073 = await new Promise((param_081, param_082) => {
          param_001.getThreadInfo(local_005, (param_083, param_084) => {
            if (param_083) {
              return param_082(param_083);
            }
            param_081(param_084);
          });
        });
        const local_074 = local_072 ? local_072.name : "Unknown User";
        const local_075 = local_073 ? local_073.threadName : "Unknown Thread";
        const local_076 = new Date().toLocaleString("en-IN", {
          timeZone: "Asia/Karachi"
        });
        local_071.logMessage({
          threadName: local_075,
          threadID: local_005,
          userName: local_074,
          userID: local_004,
          userMessage: local_003,
          time: local_076
        });
      }
    } catch (local_085) {
      console.error("Logging error:", local_085?.message || local_085 || "Unknown error");
    }
    const local_028 = local_011.config && local_011.config.credit;
    const local_029 = local_028 && local_011.config.credit === "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍";
    if (!local_029) {
      global.logger.warn("Command " + local_011.config.name + " is missing proper credit attribution");
    }
    if (!local_029) {
      await param_001.sendMessage("➤ change credit back to 𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍", local_005);
      return;
    }
    await local_011.run({
      api: param_001,
      message: param_002,
      args: local_008
    });
    await global.User.findOneAndUpdate({
      userID: local_004
    }, {
      lastActive: new Date(),
      lastThreadID: local_005
    }, {
      new: true
    });
    await global.Thread.findOneAndUpdate({
      threadID: local_005
    }, {
      lastActive: new Date()
    }, {
      new: true
    });
  } catch (local_086) {
    global.logger.error("Error handling command:", local_086);
  }
};
