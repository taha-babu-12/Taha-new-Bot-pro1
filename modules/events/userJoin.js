const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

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
  } catch (_) {
    return null;
  }
}

const PALETTES = [
  { name: "violet-night", a: "#a855ff", b: "#00ffa3", c: "#ff3d81", sky: ["#0b0522", "#2b1066", "#7a2fa8"] },
  { name: "cyber-pink", a: "#00f0ff", b: "#ff2bd6", c: "#7b61ff", sky: ["#050a24", "#1b1466", "#6a2aa8"] },
  { name: "sunset-fire", a: "#ffb020", b: "#ff3d6e", c: "#b46bff", sky: ["#1a0630", "#6b1b5e", "#ff6a3d"] }
];

function buildTheme(d) {
  const seed = d && d.groupName
    ? String(d.groupName).split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
    : 12345;
  const rnd = seeded(seed);
  return PALETTES[Math.floor(rnd() * PALETTES.length)];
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

async function createWelcomeCardBuffer(d) {
  const W = 1600;
  const H = 900;
  const t = buildTheme(d);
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
  
