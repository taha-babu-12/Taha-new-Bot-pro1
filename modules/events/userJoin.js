const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

if (!global.temp) global.temp = {};
if (!global.temp.welcomeEvent) global.temp.welcomeEvent = {};
if (!global.temp.leaveEvent) global.temp.leaveEvent = {};

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const CREATOR = "Created By TAHA KHAN";

function rgba(hex, alpha) {
    if (!hex || typeof hex !== "string") return `rgba(168,85,255,${alpha})`;
    const h = hex.replace("#", "");
    const r = parseInt(h.slice(0, 2), 16) || 0;
    const g = parseInt(h.slice(2, 4), 16) || 0;
    const b = parseInt(h.slice(4, 6), 16) || 0;
    return `rgba(${r},${g},${b},${alpha})`;
}

function ordinal(n) {
    const num = Number(n) || 1;
    const s = ["th", "st", "nd", "rd"];
    const v = num % 100;
    return num + (s[(v - 20) % 10] || s[v] || s[0]);
}

function cleanName(str) {
    if (!str) return "";
    const out = String(str)
        .normalize("NFKD")
        .replace(/[\p{Cn}\p{Co}\p{Cs}\p{Mn}]/gu, "")
        .replace(/\s+/g, " ")
        .trim();
    return out || String(str).trim();
}

function seeded(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function setFont(ctx, size, weight = "bold") {
    ctx.font = `${weight} ${size}px ${FONT}`;
}

function fitText(ctx, text, maxWidth, size, weight = "bold", minSize = 16) {
    const safe = String(text || "");
    let s = size;
    setFont(ctx, s, weight);
    while (ctx.measureText(safe).width > maxWidth && s > minSize) {
        s -= 1;
        setFont(ctx, s, weight);
    }
    if (ctx.measureText(safe).width > maxWidth) {
        let t = safe;
        while (t.length > 1 && ctx.measureText(t + "...").width > maxWidth) {
            t = t.slice(0, -1);
        }
        return t + "...";
    }
    return safe;
}

function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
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
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
            },
            timeout: 12000
        });
        if (!res || !res.data) return null;
        return await loadImage(Buffer.from(res.data));
    } catch (e) {
        return null;
    }
}

const PALETTES = [
    { name: "violet-night", a: "#a855ff", b: "#00ffa3", c: "#ff3d81", sky: ["#0b0522", "#2b1066", "#7a2fa8"], moon: "#ffa0e0" },
    { name: "cyber-pink", a: "#00f0ff", b: "#ff2bd6", c: "#7b61ff", sky: ["#050a24", "#1b1466", "#6a2aa8"], moon: "#ff9be8" },
    { name: "sunset-fire", a: "#ffb020", b: "#ff3d6e", c: "#b46bff", sky: ["#1a0630", "#6b1b5e", "#ff6a3d"], moon: "#ffd27a" }
];

const LEAVE_PALETTES = [
    { name: "crimson-void", a: "#ff3d6e", b: "#ff9e2c", c: "#a855ff", sky: ["#160416", "#3d0d2e", "#7a163b"] },
    { name: "ember-night", a: "#ff5533", b: "#ff2bd6", c: "#00f0ff", sky: ["#14051a", "#3a1038", "#6e1d36"] }
];

function buildTheme(d, isLeave = false) {
    const seed = (d && d.groupName)
        ? String(d.groupName).split("").reduce((acc, c) => acc + c.charCodeAt(0), 0)
        : 12345;
    const rnd = seeded(seed);
    const list = isLeave ? LEAVE_PALETTES : PALETTES;
    return list[Math.floor(rnd() * list.length)];
}

function drawBackground(ctx, W, H, t) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, t.sky[0]);
    bg.addColorStop(0.5, t.sky[1]);
    bg.addColorStop(1, t.sky[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = rgba(t.a, 0.08);
    ctx.lineWidth = 1;
    const step = 80;
    for (let x = step; x < W; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
    }
    for (let y = step; y < H; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
    }
    ctx.restore();
}

function drawFrame(ctx, W, H, t) {
    ctx.save();
    roundRectPath(ctx, 25, 25, W - 50, H - 50, 30);
    ctx.strokeStyle = rgba(t.a, 0.4);
    ctx.lineWidth = 3;
    ctx.stroke();
    glowStroke(ctx, t.a, 1, 15);
    ctx.restore();
}

function drawDivider(ctx, x1, x2, y, t) {
    ctx.save();
    const g = ctx.createLinearGradient(x1, y, x2, y);
    g.addColorStop(0, rgba(t.a, 0));
    g.addColorStop(0.5, t.a);
    g.addColorStop(1, rgba(t.b, 0));
    ctx.strokeStyle = g;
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
    if (img && img.width > 0 && img.height > 0) {
        const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
        const iw = img.width * s;
        const ih = img.height * s;
        ctx.drawImage(img, x - iw / 2, y - ih / 2, iw, ih);
    } else {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, rgba(colorA, 0.6));
        rg.addColorStop(1, "#0a0a18");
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
    if (img && img.width > 0 && img.height > 0) {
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
    ctx.fillStyle = "rgba(12,12,28,0.85)";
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
    ctx.fillText(String(label || ""), x + 38, y + 32);

    let maxW = w - 38 - 24;
    if (avatar) maxW -= 80;
    const text = fitText(ctx, String(value ?? ""), maxW, h >= 100 ? 34 : 30);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, x + 38, y + h - 20);

    if (avatar && avatar.img) {
        drawMiniAvatar(ctx, avatar.img, x + w - 58, y + h / 2, 30, color);
    }
}

function drawBanner(ctx, cx, cy, text, color, maxW) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fitted = fitText(ctx, String(text || ""), maxW - 90, 32);
    const tw = ctx.measureText(fitted).width;
    const w = tw + 90;
    const h = 58;
    ctx.save();
    roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fillStyle = "rgba(10,10,26,0.9)";
    ctx.fill();
    glowStroke(ctx, color, 3, 20);
    ctx.restore();
    neonText(ctx, fitted, cx, cy + 2, color, 15);
}

async function createWelcomeCard(d) {
    const W = 1600;
    const H = 900;
    const t = buildTheme(d, false);
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    const groupName = cleanName(d.groupName) || "Group";
    const userName = cleanName(d.userName) || "Member";
    const adderName = cleanName(d.adderName) || "Admin";
    const memberCount = Number(d.memberCount) || 1;
    const dateStr = d.dateStr || new Date().toLocaleDateString();
    const timeStr = d.timeStr || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    drawBackground(ctx, W, H, t);
    drawFrame(ctx, W, H, t);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 100);
    neonText(ctx, "WELCOME", W / 2, 120, t.a, 45);
    const sub = fitText(ctx, "TO  " + groupName.toUpperCase(), 1100, 42);
    neonText(ctx, sub, W / 2, 190, t.b, 28);
    drawDivider(ctx, 160, W - 160, 236, t);

    drawAvatar(ctx, d.groupImg, 290, 425, 125, "hex", t.a, t.b);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const gName = fitText(ctx, groupName, 420, 36);
    neonText(ctx, gName, 290, 625, t.a, 18);
    setFont(ctx, 20, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.5);
    ctx.fillText("GROUP", 290, 667);

    drawAvatar(ctx, d.userImg, 1310, 425, 150, "circle", t.b, t.a);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const uName = fitText(ctx, userName, 460, 46);
    neonText(ctx, uName, 1310, 650, t.b, 20);
    drawBanner(ctx, 1310, 725, `${ordinal(memberCount)} MEMBER`, t.a, 460);

    drawInfoBox(ctx, 520, 285, 560, 100, "TOTAL MEMBERS", String(memberCount), t.a);
    drawInfoBox(ctx, 520, 400, 560, 100, "ADDED BY", adderName, t.b, { img: d.adderImg });
    drawInfoBox(ctx, 520, 515, 560, 100, "JOINED ON", `${dateStr}  |  ${timeStr}`, t.c);

    drawDivider(ctx, 160, W - 160, 788, t);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 22, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.55);
    ctx.fillText(CREATOR, W / 2, 828);

    return canvas.toBuffer("image/png");
}

async function createLeaveCard(d) {
    const W = 1600;
    const H = 900;
    const t = buildTheme(d, true);
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    const groupName = cleanName(d.groupName) || "Group";
    const userName = cleanName(d.userName) || "Member";
    const actorName = cleanName(d.actorName) || (d.isKicked ? "Admin" : userName);
    const memberCount = Number(d.memberCount) || 0;
    const dateStr = d.dateStr || new Date().toLocaleDateString();
    const timeStr = d.timeStr || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    drawBackground(ctx, W, H, t);
    drawFrame(ctx, W, H, t);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 100);
    neonText(ctx, "GOODBYE", W / 2, 120, t.a, 45);
    const sub = fitText(ctx, "FROM  " + groupName.toUpperCase(), 1100, 42);
    neonText(ctx, sub, W / 2, 190, t.b, 28);
    drawDivider(ctx, 160, W - 160, 236, t);

    drawAvatar(ctx, d.groupImg, 290, 425, 125, "hex", t.a, t.b);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const gName = fitText(ctx, groupName, 420, 36);
    neonText(ctx, gName, 290, 625, t.a, 18);
    setFont(ctx, 20, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.5);
    ctx.fillText("GROUP", 290, 667);

    drawAvatar(ctx, d.userImg, 1310, 425, 150, "circle", t.b, t.a);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const uName = fitText(ctx, userName, 460, 46);
    neonText(ctx, uName, 1310, 650, t.b, 20);
    drawBanner(ctx, 1310, 725, d.isKicked ? "KICKED OUT" : "LEFT GROUP", t.a, 460);

    drawInfoBox(ctx, 520, 285, 560, 100, "REMAINING MEMBERS", String(memberCount), t.a);
    drawInfoBox(ctx, 520, 400, 560, 100, d.isKicked ? "KICKED BY" : "LEFT BY", actorName, t.b, { img: d.actorImg });
    drawInfoBox(ctx, 520, 515, 560, 100, "LEFT ON", `${dateStr}  |  ${timeStr}`, t.c);

    drawDivider(ctx, 160, W - 160, 788, t);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 22, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.55);
    ctx.fillText(CREATOR, W / 2, 828);

    return canvas.toBuffer("image/png");
}

async function createBotCard(d) {
    const W = 1600;
    const H = 900;
    const t = buildTheme(d, false);
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext("2d");

    const botName = cleanName(d.botName) || "BOT";
    const groupName = cleanName(d.groupName) || "Group";
    const adderName = cleanName(d.adderName) || "Admin";
    const memberCount = Number(d.memberCount) || 1;
    const adminCount = Number(d.adminCount) || 0;
    const prefix = d.prefix || "#";
    const dateStr = d.dateStr || new Date().toLocaleDateString();

    drawBackground(ctx, W, H, t);
    drawFrame(ctx, W, H, t);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 80);
    neonText(ctx, "THANKS FOR INVITING ME", W / 2, 115, t.a, 40);
    const sub = fitText(ctx, `I AM ${botName.toUpperCase()}`, 900, 40);
    neonText(ctx, sub, W / 2, 185, t.b, 26);
    drawDivider(ctx, 160, W - 160, 230, t);

    drawAvatar(ctx, d.groupImg, 280, 395, 110, "hex", t.a, t.b);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const gName = fitText(ctx, groupName, 400, 34);
    neonText(ctx, gName, 280, 575, t.a, 16);
    setFont(ctx, 20, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.5);
    ctx.fillText("GROUP", 280, 612);

    drawAvatar(ctx, d.botImg, 800, 395, 140, "circle", t.b, t.a);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const bName = fitText(ctx, botName, 440, 44);
    neonText(ctx, bName, 800, 590, t.b, 20);
    setFont(ctx, 20, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.5);
    ctx.fillText("BOT", 800, 627);

    drawAvatar(ctx, d.adderImg, 1320, 395, 110, "hex", t.a, t.b);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const aName = fitText(ctx, adderName, 400, 34);
    neonText(ctx, aName, 1320, 575, t.a, 16);
    setFont(ctx, 20, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.5);
    ctx.fillText("ADDED BY", 1320, 612);

    const bw = 322;
    const gap = 30;
    const bx = 110;
    const by = 655;
    drawInfoBox(ctx, bx, by, bw, 90, "TOTAL MEMBERS", String(memberCount), t.a);
    drawInfoBox(ctx, bx + (bw + gap), by, bw, 90, "ADMINS", String(adminCount), t.b);
    drawInfoBox(ctx, bx + (bw + gap) * 2, by, bw, 90, "PREFIX", `[ ${prefix} ]`, t.c);
    drawInfoBox(ctx, bx + (bw + gap) * 3, by, bw, 90, "ADDED ON", dateStr, t.a);

    drawBanner(ctx, W / 2, 790, `TYPE  [ ${prefix}help ]  TO SEE MY MENU`, t.b, 1000);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFont(ctx, 18, "normal");
    ctx.fillStyle = rgba("#ffffff", 0.5);
    ctx.fillText(CREATOR, W / 2, 836);

    return canvas.toBuffer("image/png");
}

async function getGroupInfo(api, threadID, threadData) {
    let info = null;
    try {
        if (api && typeof api.getThreadInfo === "function") {
            info = await api.getThreadInfo(threadID);
        }
    } catch (e) {}

    const fallbackCount = () => {
        const m = threadData && threadData.members;
        if (!m) return 1;
        const arr = Array.isArray(m) ? m : Object.values(m);
        return arr.filter((x) => x && x.inGroup !== false).length || 1;
    };

    const participantCount = (info && Array.isArray(info.participantIDs) && info.participantIDs.length)
        || (info && Number(info.participantCount))
        || fallbackCount();

    const adminCount = (info && Array.isArray(info.adminIDs) && info.adminIDs.length)
        || (threadData && Array.isArray(threadData.adminIDs) && threadData.adminIDs.length)
        || 0;

    return {
        name: (info && (info.threadName || info.name)) || (threadData && threadData.threadName) || "this group",
        memberCount: participantCount,
        adminCount,
        image: (info && info.imageSrc) || (threadData && threadData.imageSrc) || `https://graph.facebook.com/${threadID}/picture?width=720&height=720`
    };
}

function safeLog(level, msg) {
    if (global.logger && typeof global.logger[level] === "function") {
        global.logger[level](msg);
    } else if (level === "error") {
        console.error(msg);
    } else {
        console.log(msg);
    }
}

async function sendCard(api, threadID, messageID, buffer, body, mentions, prefixName = "welcome") {
    const dir = path.join(__dirname, "cache");
    await fs.ensureDir(dir);
    const filePath = path.join(dir, `${prefixName}_${Date.now()}_${Math.floor(Math.random() * 10000)}.png`);
    await fs.writeFile(filePath, buffer);

    const payload = { attachment: fs.createReadStream(filePath) };
    if (body) payload.body = body;
    if (mentions) payload.mentions = mentions;

    return new Promise((resolve, reject) => {
        api.sendMessage(payload, threadID, (err, info) => {
            setTimeout(() => fs.remove(filePath).catch(() => {}), 10000);
            if (err) return reject(err);
            return resolve(info);
        }, messageID);
    });
}

async function resolveUserName(api, userID, fallback = "Member") {
    if (!userID) return fallback;
    try {
        if (global.User && typeof global.User.findOne === "function") {
            const u = await global.User.findOne({ userID: String(userID) });
            if (u && u.name) return u.name;
        }
    } catch (e) {}

    try {
        if (api && typeof api.getUserInfo === "function") {
            const info = await api.getUserInfo(String(userID));
            if (info && info[String(userID)] && info[String(userID)].name) {
                return info[String(userID)].name;
            }
        }
    } catch (e) {}

    return fallback;
}

function normalizeEvent(input) {
    if (!input) return null;
    if (input.event && (input.event.logMessageType || input.event.threadID)) {
        return input.event;
    }
    if (input.message && (input.message.logMessageType || input.message.threadID)) {
        return input.message;
    }
    return input;
}

async function processEvent(api, rawEvent) {
    const event = normalizeEvent(rawEvent);
    if (!event) return;

    const threadID = event.threadID || event.threadId;
    const messageID = event.messageID || event.messageId;
    if (!threadID || !api || typeof api.sendMessage !== "function") return;

    const logType = event.logMessageType || event.type;

    let botID = global.client?.botID || global.GoatBot?.botID;
    if (!botID && typeof api.getCurrentUserID === "function") {
        try {
            botID = api.getCurrentUserID();
        } catch (e) {}
    }

    if (logType === "log:unsubscribe" || logType === "event:unsubscribe") {
        try {
            const leftID = event.logMessageData?.leftParticipantFbId || event.leftParticipantFbId;
            if (!leftID || (botID && String(leftID) === String(botID))) return;

            let threadData = null;
            try {
                if (global.Thread && typeof global.Thread.findOne === "function") {
                    threadData = await global.Thread.findOne({ threadID });
                }
            } catch (e) {}

            if (threadData && threadData.settings && threadData.settings.leave === false) return;

            const actorID = event.author || leftID;
            const isKicked = String(actorID) !== String(leftID);

            const userNameRaw = await resolveUserName(api, leftID, "Member");
            const actorNameRaw = isKicked
                ? await resolveUserName(api, actorID, "Admin")
                : userNameRaw;

            const group = await getGroupInfo(api, threadID, threadData);
            const userAvatar = `https://graph.facebook.com/${leftID}/picture?width=720&height=720`;
            const actorAvatar = `https://graph.facebook.com/${actorID}/picture?width=720&height=720`;

            const leaveText = isKicked
                ? `『 ᴍᴇᴍʙᴇʀ ʀᴇᴍᴏᴠᴇᴅ 』\n━━━━━━━━━━━━━━━━━━\n🚪 ${userNameRaw} was removed from ${group.name}.`
                : `『 ɢᴏᴏᴅʙʏᴇ 』\n━━━━━━━━━━━━━━━━━━\n👋 ${userNameRaw} left ${group.name}.`;

            try {
                const [userImg, actorImg, groupImg] = await Promise.all([
                    fetchImage(userAvatar),
                    fetchImage(actorAvatar),
                    fetchImage(group.image)
                ]);

                const buffer = await createLeaveCard({
                    groupImg,
                    userImg,
                    actorImg,
                    userName: userNameRaw,
                    actorName: actorNameRaw,
                    isKicked,
                    memberCount: group.memberCount,
                    groupName: group.name,
                    dateStr: new Date().toLocaleDateString(),
                    timeStr: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                });

                return await sendCard(api, threadID, messageID, buffer, leaveText, null, "leave");
            } catch (error) {
                safeLog("error", `[USERLEAVE] Card creation error: ${error.message}`);
                return api.sendMessage(leaveText, threadID, messageID);
            }
        } catch (err) {
            safeLog("error", `Error in userjoin leave handler: ${err.message}`);
        }
        return;
    }

    if (logType !== "log:subscribe" && logType !== "event:subscribe") return;

    try {
        const hours = new Date().getHours();
        const prefix = global.config?.prefix || "#";
        const nickNameBot = global.config?.nickNameBot || "";
        const dataAddedParticipants = event.logMessageData?.addedParticipants || event.addedParticipants || [];

        if (botID && dataAddedParticipants.some((item) => String(item.userFbId || item.id) === String(botID))) {
            if (nickNameBot && typeof api.changeNickname === "function") {
                try { api.changeNickname(nickNameBot, threadID, botID); } catch (e) {}
            }

            try {
                let threadData = null;
                try {
                    if (global.Thread && typeof global.Thread.findOne === "function") {
                        threadData = await global.Thread.findOne({ threadID });
                    }
                } catch (e) {}

                const group = await getGroupInfo(api, threadID, threadData);
                const adderID = event.author;

                const botAvatar = `https://graph.facebook.com/${botID}/picture?width=720&height=720`;
                const adderAvatar = adderID ? `https://graph.facebook.com/${adderID}/picture?width=720&height=720` : null;

                const botNameRaw = await resolveUserName(api, botID, "BOT");
                const adderNameRaw = await resolveUserName(api, adderID, "Admin");

                const [botImg, groupImg, adderImg] = await Promise.all([
                    fetchImage(botAvatar),
                    fetchImage(group.image),
                    fetchImage(adderAvatar)
                ]);

                const buffer = await createBotCard({
                    botImg,
                    groupImg,
                    adderImg,
                    botName: nickNameBot || botNameRaw || "BOT",
                    groupName: group.name,
                    adderName: adderNameRaw || "Unknown",
                    memberCount: group.memberCount,
                    adminCount: group.adminCount,
                    prefix,
                    dateStr: new Date().toLocaleDateString()
                });

                return await sendCard(api, threadID, messageID, buffer, null, null, "botjoin");
            } catch (error) {
                safeLog("error", `[USERJOIN] Bot card error: ${error.message}`);
                return api.sendMessage(
                    `╔═════════════════╗\n       📥 ɪɴᴠɪᴛᴀᴛɪᴏɴ ᴀᴄᴄᴇᴘᴛᴇᴅ\n╚═════════════════╝\n━━━━━━━━━━━━━━━━━━\n✨ ᴘʀᴇꜰɪx: [ ${prefix} ]\n📖 ᴛʏᴘᴇ [ ${prefix}help ] ᴛᴏ ꜱᴇᴇ ᴍʏ ᴍᴇɴᴜ`,
                    threadID,
                    messageID
                );
            }
        }

        if (!global.temp.welcomeEvent[threadID]) {
            global.temp.welcomeEvent[threadID] = {
                joinTimeout: null,
                dataAddedParticipants: []
            };
        }

        global.temp.welcomeEvent[threadID].dataAddedParticipants.push(...dataAddedParticipants);
        clearTimeout(global.temp.welcomeEvent[threadID].joinTimeout);

        global.temp.welcomeEvent[threadID].joinTimeout = setTimeout(async function () {
            try {
                let threadData = null;
                try {
                    if (global.Thread && typeof global.Thread.findOne === "function") {
                        threadData = await global.Thread.findOne({ threadID });
                    }
                } catch (e) {}

                if (threadData && threadData.settings && threadData.settings.welcome === false) {
                    delete global.temp.welcomeEvent[threadID];
                    return;
                }

                const addedParticipants = (global.temp.welcomeEvent[threadID] && global.temp.welcomeEvent[threadID].dataAddedParticipants) || [];
                delete global.temp.welcomeEvent[threadID];

                const userName = [];
                const mentions = [];

                for (const user of addedParticipants) {
                    const uid = user.userFbId || user.id;
                    const resolved = user.fullName || user.name || await resolveUserName(api, uid, "Member");
                    userName.push(resolved);
                    if (uid) {
                        mentions.push({ tag: resolved, id: String(uid) });
                    }
                }

                if (userName.length === 0) return;

                const group = await getGroupInfo(api, threadID, threadData);
                const threadName = group.name;
                const session = hours <= 10 ? "morning" : hours <= 12 ? "noon" : hours <= 18 ? "afternoon" : "evening";

                const welcomeMessage = `『 ᴡᴇʟᴄᴏᴍᴇ ᴛᴏ ᴛʜᴇ ɢʀᴏᴜᴘ 』\n━━━━━━━━━━━━━━━━━━\n👋 ʜᴇʟʟᴏ, ${userName.join(", ")}!\n🏘️ ᴡᴇʟᴄᴏᴍᴇ ᴛᴏ: ${threadName}\n🕒 ʜᴀᴠᴇ 𝒶 𝑔𝑜𝑜𝒹 ${session}\n\n[ 📝 ɴᴏᴛᴇ: ᴘʟᴇᴀꜱᴇ ʀᴇᴀᴅ ᴛʜᴇ ɢʀᴏᴜᴘ ʀᴜʟᴇꜱ ᴄᴀʀᴇꜰᴜʟʟʏ ]`;

                try {
                    const firstUser = addedParticipants[0] || {};
                    const firstUid = firstUser.userFbId || firstUser.id;
                    const adderID = event.author;

                    const userAvatar = firstUid
                        ? `https://graph.facebook.com/${firstUid}/picture?width=720&height=720`
                        : null;
                    const adderAvatar = adderID
                        ? `https://graph.facebook.com/${adderID}/picture?width=720&height=720`
                        : null;

                    const adderNameRaw = await resolveUserName(api, adderID, "Admin");

                    const [userImg, adderImg, groupImg] = await Promise.all([
                        fetchImage(userAvatar),
                        fetchImage(adderAvatar),
                        fetchImage(group.image)
                    ]);

                    const displayName = userName.length > 1
                        ? `${userName[0]} +${userName.length - 1}`
                        : userName[0];

                    const buffer = await createWelcomeCard({
                        groupImg,
                        userImg,
                        adderImg,
                        userName: displayName,
                        memberCount: group.memberCount,
                        groupName: threadName,
                        adderName: adderNameRaw || "Unknown",
                        dateStr: new Date().toLocaleDateString(),
                        timeStr: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    });

                    await sendCard(api, threadID, messageID, buffer, welcomeMessage, mentions, "welcome");
                } catch (error) {
                    safeLog("error", `[USERJOIN] Card creation error: ${error.message}`);
                    await api.sendMessage({
                        body: welcomeMessage,
                        mentions
                    }, threadID, messageID);
                }
            } catch (innerErr) {
                delete global.temp.welcomeEvent[threadID];
                safeLog("error", `Error inside welcome timeout: ${innerErr.message}`);
            }
        }, 400);
    } catch (err) {
        safeLog("error", `Error in userjoin event handler: ${err.message}`);
    }
}

module.exports = {
    config: {
        name: "userjoin",
        aliases: ["welcome", "leave"],
        version: "1.3.0",
        description: "Welcome and leave custom generated neon cards",
        usage: "{prefix}userjoin",
        credit: "𝐓𝐀𝐇𝐀 𝐊𝐇𝐀𝐍",
        hasPrefix: false,
        permission: "PUBLIC",
        cooldown: 0,
        category: "SYSTEM"
    },

    onStart: async function ({ api, event, message }) {
        const ev = event || message;
        if (!ev || !ev.threadID) return;
        return api.sendMessage("User join & leave event handler is active.", ev.threadID, ev.messageID);
    },

    run: async function ({ api, event, message }) {
        const ev = event || message;
        if (!ev || !ev.threadID) return;
        return api.sendMessage("User join & leave event handler is active.", ev.threadID, ev.messageID);
    },

    onEvent: async function (ctx) {
        return processEvent(ctx.api, ctx);
    },

    handleEvent: async function (ctx) {
        return processEvent(ctx.api, ctx);
    }
};
