const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

function rgba(hex, alpha) {
    const h = hex.replace("#", "");
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

function cleanName(str) {
    if (!str) return str;
    const out = String(str)
        .normalize("NFKD")
        .replace(/[\p{Cn}\p{Co}\p{Cs}\p{Mn}]/gu, "")
        .replace(/\s+/g, " ")
        .trim();
    return out || String(str);
}

function setFont(ctx, size, weight = "bold") {
    ctx.font = `${weight} ${size}px ${FONT}`;
}

function fitText(ctx, text, maxWidth, size, weight = "bold", minSize = 16) {
    let s = size;
    setFont(ctx, s, weight);
    while (ctx.measureText(text).width > maxWidth && s > minSize) {
        s -= 1;
        setFont(ctx, s, weight);
    }
    if (ctx.measureText(text).width > maxWidth) {
        let t = text;
        while (t.length > 1 && ctx.measureText(t + "...").width > maxWidth) t = t.slice(0, -1);
        return t + "...";
    }
    return text;
}

function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function hexPath(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 6;
        const px = x + r * Math.cos(ang);
        const py = y + r * Math.sin(ang);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
}

function shapePath(ctx, shape, x, y, r) {
    if (shape === "hex") return hexPath(ctx, x, y, r);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
}

function glowStroke(ctx, color, width, blur) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.stroke();
    ctx.restore();
}

function neonText(ctx, text, x, y, color, blur = 25, core = "#ffffff") {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
    ctx.fillStyle = core;
    ctx.fillText(text, x, y);
    ctx.restore();
}

async function fetchImage(url) {
    if (!url) return null;
    try {
        const res = await axios.get(url, {
            responseType: "arraybuffer",
            headers: { "User-Agent": "Mozilla/5.0" },
            timeout: 15000
        });
        return await loadImage(Buffer.from(res.data));
    } catch (e) {
        return null;
    }
}

function buildTheme() {
    return { a: "#ff3d57", b: "#ff8c00", c: "#a855ff", sky: ["#22050b", "#66101b", "#a82f3a"], moon: "#ff90a0" };
}

function drawBackground(ctx, W, H, t) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, t.sky[0]);
    bgGrad.addColorStop(0.5, t.sky[1]);
    bgGrad.addColorStop(1, t.sky[2]);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.fillStyle = rgba(t.moon, 0.04);
    ctx.beginPath();
    ctx.arc(W - 200, 200, 350, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawFrame(ctx, W, H, t) {
    ctx.save();
    roundRectPath(ctx, 25, 25, W - 50, H - 50, 30);
    ctx.strokeStyle = rgba(t.a, 0.4);
    ctx.lineWidth = 3;
    ctx.stroke();

    roundRectPath(ctx, 35, 35, W - 70, H - 70, 24);
    ctx.strokeStyle = rgba(t.b, 0.2);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
}

function drawDivider(ctx, x1, x2, y, t) {
    ctx.save();
    const grad = ctx.createLinearGradient(x1, y, x2, y);
    grad.addColorStop(0, "transparent");
    grad.addColorStop(0.2, t.a);
    grad.addColorStop(0.5, t.b);
    grad.addColorStop(0.8, t.a);
    grad.addColorStop(1, "transparent");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();
}

function drawAvatar(ctx, img, x, y, r, shape, colorA, colorB) {
    ctx.save();
    shapePath(ctx, shape, x, y, r + 28);
    glowStroke(ctx, colorB, 3, 25);
    shapePath(ctx, shape, x, y, r + 13);
    glowStroke(ctx, colorA, 6, 35);
    ctx.restore();

    ctx.save();
    shapePath(ctx, shape, x, y, r);
    ctx.clip();
    if (img) {
        const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
        const iw = img.width * s;
        const ih = img.height * s;
        ctx.drawImage(img, x - iw / 2, y - ih / 2, iw, ih);
    } else {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, rgba(colorA, 0.6));
        rg.addColorStop(1, "#180a0a");
        ctx.fillStyle = rg;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();

    shapePath(ctx, shape, x, y, r);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.stroke();
}

function drawMiniAvatar(ctx, img, x, y, r, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    if (img) {
        const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
        const iw = img.width * s;
        const ih = img.height * s;
        ctx.drawImage(img, x - iw / 2, y - ih / 2, iw, ih);
    } else {
        ctx.fillStyle = rgba(color, 0.4);
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r + 6, 0, Math.PI * 2);
    glowStroke(ctx, color, 3, 14);
}

function drawInfoBox(ctx, x, y, w, h, label, value, color, avatar) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 14);
    ctx.fillStyle = "rgba(28,12,12,0.85)";
    ctx.fill();
    glowStroke(ctx, color, 2.5, 14);

    roundRectPath(ctx, x + 14, y + 18, 6, h - 36, 3);
    ctx.shadowColor = color;
    ctx.shadowBlur = 15;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    setFont(ctx, 18);
    ctx.fillStyle = rgba("#ffffff", 0.55);
    ctx.fillText(label, x + 38, y + 32);

    let maxW = w - 38 - 24;
    if (avatar) maxW -= 80;
    const text = fitText(ctx, value, maxW, h >= 100 ? 34 : 30);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, x + 38, y + h - 20);

    if (avatar) drawMiniAvatar(ctx, avatar.img, x + w - 58, y + h / 2, 30, color);
}

async function createLeaveCard(d) {
    const W = 1600;
    const H = 900;
    const t = buildTheme();
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    d.groupName = cleanName(d.groupName);
    d.userName = cleanName(d.userName);
    d.actorName = cleanName(d.actorName);

    drawBackground(ctx, W, H, t);
    drawFrame(ctx, W, H, t);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 100);
    neonText(ctx, d.isKicked ? "REMOVED" : "GOODBYE", W / 2, 120, t.a, 45);
    const sub = fitText(ctx, "FROM  " + d.groupName.toUpperCase(), 1100, 42);
    neonText(ctx, sub, W / 2, 190, t.b, 28);
    drawDivider(ctx, 160, W - 160, 236, t);

    drawAvatar(ctx, d.groupImg, 290, 425, 125, "hex", t.a, t.b);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const gName = fitText(ctx, d.groupName, 420, 36);
    neonText(ctx, gName, 290, 625, t.a, 18);
    setFont(ctx, 20, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.5);
    ctx.fillText("GROUP", 290, 667);

    drawAvatar(ctx, d.userImg, 1310, 425, 150, "circle", t.b, t.a);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const uName = fitText(ctx, d.userName, 460, 46);
    neonText(ctx, uName, 1310, 650, t.b, 20);

    drawInfoBox(ctx, 520, 285, 560, 100, "REMAINING MEMBERS", String(d.memberCount), t.a);
    drawInfoBox(ctx, 520, 400, 560, 100, d.isKicked ? "REMOVED BY" : "ACTION", d.isKicked ? d.actorName : "Left Group", t.b, d.isKicked ? { img: d.actorImg } : null);
    drawInfoBox(ctx, 520, 515, 560, 100, "TIME OF DEPARTURE", `${d.dateStr}  |  ${d.timeStr}`, t.c);

    drawDivider(ctx, 160, W - 160, 788, t);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 22, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.55);
    ctx.fillText("Created By TAHA KHAN", W / 2, 828);

    return canvas.toBuffer("image/png");
}

async function getGroupInfo(api, threadID, threadData) {
    let info = null;
    try {
        info = await api.getThreadInfo(threadID);
    } catch (e) { }

    const fallbackCount = () => {
        const m = threadData && threadData.members;
        if (!m) return 1;
        const arr = Array.isArray(m) ? m : Object.values(m);
        return arr.filter((x) => x && x.inGroup !== false).length || 1;
    };

    return {
        name: (info && (info.threadName || info.name)) || (threadData && threadData.threadName) || "this group",
        memberCount: (info && info.participantIDs && info.participantIDs.length) || fallbackCount(),
        image: (info && info.imageSrc) || (threadData && threadData.imageSrc) || `https://graph.facebook.com/${threadID}/picture?width=720&height=720`
    };
}

async function sendCard(api, threadID, messageID, buffer, body, mentions) {
    const dir = path.join(__dirname, "cache");
    await fs.ensureDir(dir);
    const filePath = path.join(dir, `leave_${Date.now()}.png`);
    await fs.writeFile(filePath, buffer);

    const payload = { attachment: fs.createReadStream(filePath) };
    if (body) payload.body = body;
    if (mentions) payload.mentions = mentions;
    
    await api.sendMessage(payload, threadID, () => {
        setTimeout(() => fs.remove(filePath).catch(() => {}), 10000);
    }, messageID);
}

module.exports = {
  config: {
    name: "userleave",
    aliases: ["goodbye", "left"],
    version: "1.0.0",
    description: "Send a custom neon goodbye card when someone leaves or is removed",
    usage: "{prefix}leave",
    credit: "𝐏𝐫𝐢𝐲𝐚𝐧𝐬𝐡 𝐑𝐚𝐣𝐩𝐮𝐭",
    hasPrefix: false,
    permission: "PUBLIC",
    cooldown: 0,
    category: "SYSTEM"
  },

  run: async function({ api, message, args }) {
    const { threadID, messageID } = message;
    return api.sendMessage("👋 Leave event handler is active.", threadID, messageID);
  },

  handleEvent: async function({ api, message }) {
    const { threadID, messageID } = message;
    const event = message;

    if (event.logMessageType !== "log:unsubscribe") return;

    try {
        const leftParticipantFbId = event.logMessageData?.leftParticipantFbId;
        const botID = global.client?.botID || api.getCurrentUserID();

        if (leftParticipantFbId == botID) return;

        let threadData = null;
        if (global.Thread) {
            threadData = await global.Thread.findOne({ threadID });
        }

        if (threadData && threadData.settings && threadData.settings.leave === false) return;

        const group = await getGroupInfo(api, threadID, threadData);
        const threadName = group.name;
        const actorID = event.author;
        const isKicked = actorID !== leftParticipantFbId;

        let userName = "Member";
        let actorName = "Admin";

        if (global.User) {
            const userDoc = await global.User.findOne({ userID: leftParticipantFbId });
            if (userDoc && userDoc.name) userName = userDoc.name;

            if (isKicked) {
                const actorDoc = await global.User.findOne({ userID: actorID });
                if (actorDoc && actorDoc.name) actorName = actorDoc.name;
            }
        }

        let userAvatar = `https://graph.facebook.com/${leftParticipantFbId}/picture?width=720&height=720`;
        let actorAvatar = `https://graph.facebook.com/${actorID}/picture?width=720&height=720`;

        let leaveMessage = isKicked
            ? `『 ᴍᴇᴍʙᴇʀ ʀᴇᴍᴏᴠᴇᴅ 』\n━━━━━━━━━━━━━━━━━━\n❌ ${userName} has been removed from ${threadName} by ${actorName}.`
            : `『 ɢᴏᴏᴅʙʏᴇ 』\n━━━━━━━━━━━━━━━━━━\n👋 Goodbye, ${userName}! Thanks for being part of ${threadName}.`;

        const mentions = [{ tag: userName, id: leftParticipantFbId }];

        try {
            const [userImg, actorImg, groupImg] = await Promise.all([
                fetchImage(userAvatar),
                isKicked ? fetchImage(actorAvatar) : Promise.resolve(null),
                fetchImage(group.image)
            ]);

            const buffer = await createLeaveCard({
                groupImg,
                userImg,
                actorImg,
                userName,
                actorName,
                isKicked,
                memberCount: group.memberCount,
                groupName: threadName,
                dateStr: new Date().toLocaleDateString(),
                timeStr: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            });

            await sendCard(api, threadID, messageID, buffer, leaveMessage, mentions);
        } catch (error) {
            global.logger.error(`[LEAVE] Card creation error: ${error.message}`);
            await api.sendMessage({
                body: leaveMessage,
                mentions: mentions
            }, threadID, messageID);
        }

    } catch (err) {
        global.logger.error(`Error in leave handleEvent: ${err.message}`);
    }
  }
};
