const fs = require("fs");
const { downloadVideo } = require("sagor-video-downloader");

const RESPONSE_DELAY_MS = 500;
const handledMessages = new Map();

function getBotID(api) {
    try {
        if (api && typeof api.getCurrentUserID === "function") {
            const id = api.getCurrentUserID();
            if (id) return String(id);
        }
    } catch (e) {}
    if (global.GoatBot && global.GoatBot.botID) return String(global.GoatBot.botID);
    if (global.client && global.client.botID) return String(global.client.botID);
    return null;
}

function cleanupHandledMap() {
    const now = Date.now();
    for (const [key, timestamp] of handledMessages.entries()) {
        if (now - timestamp > 5 * 60 * 1000) {
            handledMessages.delete(key);
        }
    }
}

function markHandled(messageID) {
    if (!messageID) return;
    handledMessages.set(messageID, Date.now());
    cleanupHandledMap();
}

function wasHandled(messageID) {
    if (!messageID) return false;
    cleanupHandledMap();
    return handledMessages.has(messageID);
}

async function runAutoLink({ api, message }) {
    if (!message) return;
    const threadID = message.threadID;
    const senderID = message.senderID;
    const messageID = message.messageID;
    const body = message.body || "";

    const botID = getBotID(api);
    if (botID && String(senderID) === String(botID)) return;
    if (messageID && wasHandled(messageID)) return;

    const linkMatches = body.match(/(https?:\/\/[^\s]+)/g);
    if (!linkMatches || linkMatches.length === 0) return;

    if (messageID) markHandled(messageID);

    const uniqueLinks = [...new Set(linkMatches)];

    for (const url of uniqueLinks) {
        let filePath = null;

        try {
            const result = await downloadVideo(url);

            filePath = result.filePath;

            if (!filePath || !fs.existsSync(filePath)) {
                throw new Error("Video file not found");
            }

            const stats = fs.statSync(filePath);
            const fileSizeInMB = stats.size / (1024 * 1024);

            if (fileSizeInMB > 25) {
                fs.unlinkSync(filePath);
                filePath = null;
                continue;
            }

            await api.sendMessage(
                {
                    body:
`🎞️ 𝐇𝐞𝐫𝐞'𝐬 𝐘𝐨𝐮𝐫 𝐃𝐨𝐰𝐧𝐥𝐨𝐚𝐝𝐞𝐝 𝐕𝐢𝐝𝐞𝐨 ✨
𓆩♡𓆪 𝐄𝐧𝐣𝐨𝐲 𝐖𝐚𝐭𝐜𝐡𝐢𝐧𝐠! 🎬
    👑 𝐁𝐨𝐭 𝐨𝐰𝐧𝐞𝐫 » ✰𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍 💫🪽`,
                    attachment: fs.createReadStream(filePath)
                },
                threadID,
                () => {
                    if (filePath && fs.existsSync(filePath)) {
                        fs.unlinkSync(filePath);
                    }
                }
            );

        } catch (error) {
            if (filePath && fs.existsSync(filePath)) {
                try {
                    fs.unlinkSync(filePath);
                } catch {}
            }
        }
    }
}

module.exports = {
    config: {
        name: "autodownload",
        version: "2.0.0",
        credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
        description: "Auto-download & send videos",
        usage: "<paste video link>",
        hasPrefix: false,
        permission: "PUBLIC",
        cooldown: 5,
        category: "media"
    },

    run: async function ({ api, message }) {
        return runAutoLink({ api, message });
    },

    handleEvent: async function ({ api, message, event }) {
        const msg = message || event;
        if (!msg?.body || wasHandled(msg.messageID)) return;
        if (!/(https?:\/\/[^\s]+)/i.test(String(msg.body))) return;

        await new Promise((resolve) => setTimeout(resolve, RESPONSE_DELAY_MS));
        if (wasHandled(msg.messageID)) return;
        return runAutoLink({ api, message: msg });
    }
};
