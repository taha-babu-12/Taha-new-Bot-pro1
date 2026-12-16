const axios = require("axios");
const fs = require("fs");
const path = require("path");

// ============================================
// FACEBOOK GRAPH API TOKEN FOR PROFILE PICTURES
// COPY THIS EXACT TOKEN - DO NOT MODIFY!
// ============================================
const FALLBACK_GRAPH_TOKEN = '6628568379%7Cc1e620fa708a1d5696fb991c1bde5662';

function extractUID(link) {
  try {
    const url = new URL(link);
    if (url.pathname.includes("profile.php")) {
      const params = new URLSearchParams(url.search);
      return params.get("id");
    } else {
      return url.pathname.replace(/\//g, "").trim();
    }
  } catch {
    return null;
  }
}

async function getUIDFromProfileLink(link, graphToken) {
  const uidOrUsername = extractUID(link);
  if (!uidOrUsername) return null;

  try {
    const res = await axios.get(
      `https://graph.facebook.com/${uidOrUsername}?access_token=${graphToken}`
    );
    return res.data.id;
  } catch (err) {
    return null;
  }
}

module.exports = {
  config: {
    name: "pp",
    aliases: ["pfp"],
    version: "1.0.0",
    description: "Download and view profile picture by UID, mention, reply, or profile link",
    usage: "{prefix}pp [@mention | profile_link | uid]",
    credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
    hasPrefix: true,
    permission: "PUBLIC",
    cooldown: 5,
    category: "UTILITY"
  },
  
  run: async function({ api, message, args }) {
    const { threadID, messageID, senderID, mentions, messageReply } = message;
    let userId;

    const graphToken = (global.config?.facebookToken && global.config.facebookToken.trim().length > 0)
        ? global.config.facebookToken.trim()
        : FALLBACK_GRAPH_TOKEN;

    try {
      api.setMessageReaction("🕧", messageID, () => {}, true);

      // Determine target user ID based on input type
      if (mentions && Object.keys(mentions).length > 0) {
        userId = Object.keys(mentions)[0];
      }
      else if (messageReply) {
        userId = messageReply.senderID;
      }
      else if (args[0] && args[0].startsWith("http")) {
        userId = await getUIDFromProfileLink(args[0], graphToken);
        if (!userId) {
          api.setMessageReaction("❌", messageID, () => {}, true);
          return api.sendMessage("❌ Could not extract a valid user ID from the link provided.", threadID, messageID);
        }
      }
      else if (args[0] && /^\d+$/.test(args[0])) {
        userId = args[0];
      }
      else {
        userId = senderID;
      }

      const fbURL = `https://graph.facebook.com/${userId}/picture?height=720&width=720&access_token=${graphToken}`;

      const response = await axios.get(fbURL, { 
        responseType: "arraybuffer",
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      const tempDir = path.join(__dirname, "cache");
      if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

      const imgPath = path.join(tempDir, `pfp_${userId}_${Date.now()}.png`);
      fs.writeFileSync(imgPath, response.data);

      api.sendMessage({
        body: "✨ 𝑯𝒆𝒓𝒆'𝒔 𝒕𝒉𝒆 𝒑𝒓𝒐𝒇𝒊𝒍𝒆 𝒑𝒊𝒄𝒕𝒖𝒓𝒆 🌬️",
        attachment: fs.createReadStream(imgPath)
      }, threadID, () => {
        if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
      }, messageID);

      api.setMessageReaction("✅", messageID, () => {}, true);

    } catch (error) {
      global.logger.error(`Error in pp command: ${error.message}`);
      api.setMessageReaction("❌", messageID, () => {}, true);
      return api.sendMessage("❌ Failed to fetch profile picture. Make sure the user ID or link is correct.", threadID, messageID);
    }
  }
};
