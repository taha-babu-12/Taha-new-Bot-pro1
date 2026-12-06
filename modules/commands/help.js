const axios = require("axios");
const fs = require("fs");
const path = require("path");

module.exports = {
  config: {
    name: "help",
    aliases: ["menu", "commands", "cmds"],
    version: "1.0.0",
    description: "Show the list of available commands or details of a specific command.",
    usage: "{prefix}help [command name]",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "SYSTEM"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID } = message;
    const prefix = global.config.prefix;
    const allCommands = global.client.commands;

    // Fancy Font Utility Functions
    const fancyFont = (str) =>
      str.replace(/[A-Za-z]/g, (c) => {
        const map = {
          A:"𝐀",B:"𝐁",C:"𝐂",D:"𝐃",E:"𝐄",F:"𝐅",G:"𝐆",H:"𝐇",I:"𝐈",J:"𝐉",K:"𝐊",L:"𝐋",M:"𝐌",N:"𝐍",O:"𝐎",P:"𝐏",Q:"𝐐",R:"𝐑",S:"𝐒",T:"𝐓",U:"𝐔",V:"𝐕",W:"𝐖",X:"𝐗",Y:"𝐘",Z:"𝐙",
          a:"𝐚",b:"𝐛",c:"𝐜",d:"𝐝",e:"𝐞",f:"𝐟",g:"𝐠",h:"𝐡",i:"𝐢",j:"𝐣",k:"𝐤",l:"𝐥",m:"𝐦",n:"𝐧",o:"𝐨",p:"𝐩",q:"𝐪",r:"𝐫",s:"𝐬",t:"𝐭",u:"𝐮",v:"𝐯",w:"𝐰",x:"𝐱",y:"𝐲",z:"𝐳"
        };
        return map[c] || c;
      });

    const categoryFont = (str) =>
      str.split("").map(c => {
        const map = {
          A:"𝐀",B:"𝐁",C:"𝐂",D:"𝐃",E:"𝐄",F:"𝐅",G:"𝐆",H:"𝐇",I:"𝐈",J:"𝐉",K:"𝐊",L:"𝐋",M:"𝐌",N:"𝐍",O:"𝐎",P:"𝐏",Q:"𝐐",R:"𝐑",S:"𝐒",T:"𝐓",U:"𝐔",V:"𝐕",W:"𝐖",X:"𝐗",Y:"𝐘",Z:"𝐙"
        };
        return map[c] || c;
      }).join("");

    try {
      // CASE 1: Help for a specific command
      if (args[0]) {
        const cmdName = args[0].toLowerCase();
        const cmd = allCommands.get(cmdName) || [...allCommands.values()].find(c => c.config.aliases?.includes(cmdName));

        if (!cmd) {
          return api.sendMessage(`❌ ${fancyFont(`Command '${cmdName}' not found!`)}\n➤ Type ${prefix}help to see the full list.`, threadID, messageID);
        }

        const config = cmd.config;
        const infoMsg = `┏━━━━━━━━━━━━━┓\n 🧩 𝐂𝐌𝐃 𝐈𝐍𝐅𝐎\n┗━━━━━━━━━━━━━┛\n` +
          ` ✦ Name     : ${config.name}\n` +
          ` ✦ Aliases  : ${config.aliases?.join(", ") || "None"}\n` +
          ` ✦ Category : ${categoryFont((config.category || "GENERAL").toUpperCase())}\n` +
          ` ✦ Version  : v${config.version}\n` +
          ` ✦ Credit   : ${config.credit}\n` +
          ` ✦ Usage    : ${config.usage.replace(/{prefix}/g, prefix)}\n` +
          `━━━━━━━━━━━━━━━\n` +
          ` 📝 ${config.description || "No description available."}`;

        return api.sendMessage(infoMsg, threadID, messageID);
      }

      // CASE 2: General Help Menu
      const categories = {};
      for (const [name, cmd] of allCommands) {
        const cat = (cmd.config.category || "GENERAL").toLowerCase();
        if (!categories[cat]) categories[cat] = [];
        categories[cat].push(name);
      }

      let msg = `╭─ 𝐂𝐎𝐌𝐌𝐀𝐍𝐃𝐒 𝐌𝐄𝐍𝐔\n├ Prefix : ${prefix}\n├ Total  : ${allCommands.size}\n├ Author : TAHA KHAN\n`;

      for (const cat of Object.keys(categories).sort()) {
        const catTitle = categoryFont(cat.toUpperCase());
        msg += `\n┌─ ${catTitle} ─┐\n`;
        for (const cmdName of categories[cat].sort()) {
          msg += `│ 📁 ${fancyFont(cmdName)}\n`;
        }
        msg += `└─────────────┘\n`;
      }

      msg += `\n╰─ Use: ${prefix}help <command>`;

      // Random GIF Attachment Logic
      const gifURLs = [
        "https://i.imgur.com/Xw6JTfn.gif",
        "https://i.imgur.com/mW0yjZb.gif",
        "https://i.imgur.com/KQBcxOV.gif"
      ];
      const randomGifURL = gifURLs[Math.floor(Math.random() * gifURLs.length)];
      const cachePath = path.join(__dirname, "cache", `help_${Date.now()}.gif`);

      if (!fs.existsSync(path.join(__dirname, "cache"))) fs.mkdirSync(path.join(__dirname, "cache"));

      const response = await axios.get(randomGifURL, { responseType: "arraybuffer" });
      fs.writeFileSync(cachePath, Buffer.from(response.data));

      return api.sendMessage({
        body: msg,
        attachment: fs.createReadStream(cachePath)
      }, threadID, (err) => {
        if (fs.existsSync(cachePath)) fs.unlinkSync(cachePath);
      }, messageID);

    } catch (error) {
      global.logger.error(`Error in help command: ${error.message}`);
      return api.sendMessage("❌ An error occurred while generating the help menu.", threadID, messageID);
    }
  }
};