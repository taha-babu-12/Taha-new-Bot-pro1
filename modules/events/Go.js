module.exports = {
  config: {
    name: "go",
    aliases: ["gomode", "adminbypass"],
    version: "1.0.0",
    description: "Allows specified God/Admin UIDs to execute any command without prefix",
    usage: "god",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: false,
    permission: "ADMIN",
    cooldown: 0,
    category: "SYSTEM"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID } = message;
    
    // Aap yahan apni ya baaki trusted admins ki UIDs daal sakte hain
    const godUIDs = [
      global.config.ownerID,
      ...(global.config.adminIDs || []),
      "ADD_EXTRA_ADMIN_UID_HERE" // Yahan apni ya kisi aur ki UID string format mein add kar sakte hain
    ];

    if (!godUIDs.includes(senderID)) {
      return api.sendMessage("❌ You do not have God permission to use this.", threadID, messageID);
    }

    return api.sendMessage("⚡ God Mode (Admin Noprefix) is active! You can execute any command without prefix.", threadID, messageID);
  },

  handleEvent: async function({ api, message }) {
    const { threadID, messageID, senderID, body } = message;
    
    try {
      if (!body) return;

      // Define God/Admin UIDs list (Config + Custom Hardcoded UIDs)
      const godUIDs = [
        global.config.ownerID,
        ...(global.config.adminIDs || []),
        "ADD_EXTRA_ADMIN_UID_HERE" // Yahan extra UID daal sakte hain
      ];

      // Check if sender is in the god/admin list
      if (!godUIDs.includes(senderID)) return;

      // Get prefix from config
      const prefix = global.config.prefix || "#";

      // If message starts with prefix, let normal handler manage it
      if (body.startsWith(prefix)) return;

      // Split message body into command name and arguments
      const args = body.trim().split(/\s+/);
      const commandName = args.shift().toLowerCase();

      // Find the command in global client commands or aliases
      const command = global.client.commands.get(commandName) || 
                      Array.from(global.client.commands.values()).find(cmd => cmd.config.aliases && cmd.config.aliases.includes(commandName));

      if (command) {
        // Execute the command directly for the God/Admin user without prefix
        await command.run({ api, message, args });
        global.logger.system(`God/Admin (${senderID}) executed command '${commandName}' without prefix via god.js.`);
      }
    } catch (error) {
      global.logger.error(`Error in god.js handleEvent: ${error.message}`);
    }
  }
};
