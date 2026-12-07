const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const { loadImage, createCanvas } = require("canvas");

async function fetchImageSafe(url, timeout = 12000) {
  try {
    const res = await axios.get(url, {
      responseType: "arraybuffer",
      timeout,
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    const buf = Buffer.from(res.data);
    if (!buf.byteLength) return null;
    return await loadImage(buf);
  } catch { return null; }
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBubbleWithCorner(ctx, x, y, w, h, color, isMine, isLast) {
  const r = 22, small = 6;
  const radii = [r, r, r, r];
  if (isMine && isLast) radii[2] = small;
  if (!isMine && isLast) radii[3] = small;
  ctx.beginPath();
  ctx.moveTo(x + radii[0], y);
  ctx.lineTo(x + w - radii[1], y);
  ctx.arcTo(x + w, y, x + w, y + radii[1], radii[1]);
  ctx.lineTo(x + w, y + h - radii[2]);
  ctx.arcTo(x + w, y + h, x + w - radii[2], y + h, radii[2]);
  ctx.lineTo(x + radii[3], y + h);
  ctx.arcTo(x, y + h, x, y + h - radii[3], radii[3]);
  ctx.lineTo(x, y + radii[0]);
  ctx.arcTo(x, y, x + radii[0], y, radii[0]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function wrapTextByWidth(ctx, text, maxWidth) {
  const paragraphs = String(text || "").split(/\n+/);
  const lines = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current); current = word;
      } else current = test;
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [""];
}

function fitTextToWidth(ctx, text, maxWidth, font) {
  ctx.font = font;
  const str = String(text || "");
  if (ctx.measureText(str).width <= maxWidth) return str;
  let truncated = str;
  while (truncated.length > 0 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}…`;
}

function drawCoverImage(ctx, img, x, y, w, h) {
  if (!img) { ctx.fillStyle = "#334155"; ctx.fillRect(x, y, w, h); return; }
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale, dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawCircleImage(ctx, img, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  drawCoverImage(ctx, img, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

/* ---------- Icons ---------- */
function drawBackArrow(ctx, x, y, size, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + size * 0.65, y);
  ctx.lineTo(x + size * 0.15, y + size / 2);
  ctx.lineTo(x + size * 0.65, y + size);
  ctx.stroke();
}

function drawVideoIcon(ctx, x, y, size, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineJoin = "round";
  roundRectPath(ctx, x, y + size * 0.25, size * 0.65, size * 0.5, 4); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + size * 0.65, y + size * 0.4);
  ctx.lineTo(x + size, y + size * 0.22);
  ctx.lineTo(x + size, y + size * 0.78);
  ctx.lineTo(x + size * 0.65, y + size * 0.6);
  ctx.closePath(); ctx.stroke();
}

function drawCallIcon(ctx, x, y, size, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + size * 0.15, y + size * 0.15);
  ctx.lineTo(x + size * 0.35, y + size * 0.35);
  ctx.lineTo(x + size * 0.28, y + size * 0.5);
  ctx.quadraticCurveTo(x + size * 0.5, y + size * 0.72, x + size * 0.5, y + size * 0.72);
  ctx.lineTo(x + size * 0.65, y + size * 0.65);
  ctx.lineTo(x + size * 0.85, y + size * 0.85);
  ctx.lineTo(x + size * 0.75, y + size);
  ctx.quadraticCurveTo(x + size * 0.3, y + size * 0.9, x, y + size * 0.6);
  ctx.lineTo(x + size * 0.15, y + size * 0.15);
  ctx.closePath(); ctx.stroke();
}

function drawInfoIcon(ctx, x, y, size, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size * 0.28, size * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x + size * 0.44, y + size * 0.42, size * 0.12, size * 0.35);
}

function drawCameraIcon(ctx, x, y, size, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2;
  roundRectPath(ctx, x + size * 0.1, y + size * 0.28, size * 0.8, size * 0.55, 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + size * 0.5, y + size * 0.55, size * 0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + size * 0.32, y + size * 0.28);
  ctx.lineTo(x + size * 0.35, y + size * 0.18);
  ctx.lineTo(x + size * 0.65, y + size * 0.18);
  ctx.lineTo(x + size * 0.68, y + size * 0.28);
  ctx.stroke();
}

function drawGalleryIcon(ctx, x, y, size, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2;
  roundRectPath(ctx, x + size * 0.1, y + size * 0.18, size * 0.8, size * 0.65, 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + size * 0.18, y + size * 0.7);
  ctx.lineTo(x + size * 0.4, y + size * 0.42);
  ctx.lineTo(x + size * 0.55, y + size * 0.58);
  ctx.lineTo(x + size * 0.68, y + size * 0.48);
  ctx.lineTo(x + size * 0.82, y + size * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + size * 0.68, y + size * 0.35, size * 0.06, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMicIcon(ctx, x, y, size, color) {
  ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineCap = "round";
  roundRectPath(ctx, x + size * 0.35, y + size * 0.15, size * 0.3, size * 0.5, size * 0.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + size * 0.5, y + size * 0.5, size * 0.32, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + size * 0.5, y + size * 0.82);
  ctx.lineTo(x + size * 0.5, y + size * 0.9);
  ctx.stroke();
}

function drawLikeIcon(ctx, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + size * 0.35, y + size * 0.55);
  ctx.lineTo(x + size * 0.35, y + size * 0.9);
  ctx.lineTo(x + size * 0.15, y + size * 0.9);
  ctx.lineTo(x + size * 0.15, y + size * 0.55);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + size * 0.35, y + size * 0.6);
  ctx.quadraticCurveTo(x + size * 0.35, y + size * 0.15, x + size * 0.5, y + size * 0.15);
  ctx.quadraticCurveTo(x + size * 0.62, y + size * 0.15, x + size * 0.62, y + size * 0.3);
  ctx.quadraticCurveTo(x + size * 0.62, y + size * 0.4, x + size * 0.65, y + size * 0.4);
  ctx.lineTo(x + size * 0.85, y + size * 0.4);
  ctx.quadraticCurveTo(x + size * 0.92, y + size * 0.4, x + size * 0.92, y + size * 0.5);
  ctx.lineTo(x + size * 0.92, y + size * 0.72);
  ctx.quadraticCurveTo(x + size * 0.92, y + size * 0.82, x + size * 0.85, y + size * 0.82);
  ctx.lineTo(x + size * 0.35, y + size * 0.82);
  ctx.closePath(); ctx.fill();
}

function parseOptionsAndText(args) {
  let theme = "dark", showSeen = true;
  const cleanArgs = [];
  for (const arg of args) {
    const low = String(arg || "").toLowerCase();
    if (low === "--light" || low === "-l") theme = "light";
    else if (low === "--dark" || low === "-d") theme = "dark";
    else if (low === "--noseen") showSeen = false;
    else cleanArgs.push(arg);
  }
  return { theme, showSeen, rawText: cleanArgs.join(" ").trim() };
}

module.exports = {
  config: {
    name: "fakechat",
    aliases: ["fchat"],
    version: "4.0.0",
    author: "ZYNX",
    countDown: 5,
    role: 0,
    description: {
      en: "Realistic Messenger screenshot generator",
      bn: "রিয়েলিস্টিক মেসেঞ্জার স্ক্রিনশট জেনারেটর"
    },
    category: "fun",
    guide: {
      en: "Reply to a message with:\n• {pn} <reply>\n• {pn} --light <reply>\n• {pn} <r1> | <r2>"
    }
  },

  langs: {
    en: {
      noReply: "❌ Reply to a message with your text!",
      error: "❌ Failed to generate. Try again."
    },
    bn: {
      noReply: "❌ কারো মেসেজে reply করে টেক্সট দিন!",
      error: "❌ তৈরি করতে সমস্যা হয়েছে।"
    }
  },

  onStart: async function ({ api, event, message, getLang, usersData, args }) {
    const cacheDir = path.join(__dirname, "cache");
    const ts = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const outputPath = path.join(cacheDir, `fc_out_${ts}.jpg`);

    try {
      if (!event.messageReply) return message.reply(getLang("noReply"));

      const friendID = String(event.messageReply.senderID || "");
      const friendText = String(event.messageReply.body || "").trim();
      const { theme, showSeen, rawText } = parseOptionsAndText(args || []);

      if (!friendText || !rawText) return message.reply(getLang("noReply"));

      const myReplies = rawText.split("|").map(s => s.trim()).filter(Boolean).slice(0, 3);

      const isLight = theme === "light";
      const palette = isLight ? {
        bg: "#ffffff", headerBg: "#ffffff",
        textPrimary: "#050505", textMuted: "#65676b",
        friendBubble: "#e4e6eb", friendText: "#050505",
        myBubble: "#0084ff", myText: "#ffffff",
        border: "rgba(0,0,0,0.10)", inputBg: "#f0f2f5", accent: "#0084ff"
      } : {
        bg: "#000000", headerBg: "#000000",
        textPrimary: "#ffffff", textMuted: "#b0b3b8",
        friendBubble: "#303030", friendText: "#e4e6eb",
        myBubble: "#0084ff", myText: "#ffffff",
        border: "rgba(255,255,255,0.10)", inputBg: "#3a3b3c", accent: "#0084ff"
      };

      await fs.ensureDir(cacheDir);

      let botID = "";
      try { botID = String(api.getCurrentUserID?.() || ""); } catch {}

      const [friendName, friendImg, myImg] = await Promise.all([
        usersData.getName(friendID).catch(() => "Friend"),
        fetchImageSafe(`https://graph.facebook.com/${friendID}/picture?height=400&width=400&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`),
        botID ? fetchImageSafe(`https://graph.facebook.com/${botID}/picture?height=200&width=200&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`) : Promise.resolve(null)
      ]);

      const W = 720;
      const STATUSBAR_H = 52;
      const HEADER_H = 96;
      const INPUTBAR_H = 108;

      const fontSize = 24, lineHeight = 32;
      const bubblePadX = 20, bubblePadY = 14;
      const maxBubbleWidth = W * 0.68;
      const avatarSize = 44, gapBetween = 8;

      const measureCanvas = createCanvas(10, 10);
      const mctx = measureCanvas.getContext("2d");
      mctx.font = `${fontSize}px Arial`;

      const friendLines = wrapTextByWidth(mctx, friendText, maxBubbleWidth - bubblePadX * 2);
      const friendBubbleW = Math.min(maxBubbleWidth, Math.max(90, ...friendLines.map(l => mctx.measureText(l).width)) + bubblePadX * 2);
      const friendBubbleH = friendLines.length * lineHeight + bubblePadY * 2;

      const myBlocks = myReplies.map(replyStr => {
        const lines = wrapTextByWidth(mctx, replyStr, maxBubbleWidth - bubblePadX * 2);
        const w = Math.min(maxBubbleWidth, Math.max(80, ...lines.map(l => mctx.measureText(l).width)) + bubblePadX * 2);
        const h = lines.length * lineHeight + bubblePadY * 2;
        return { lines, w, h };
      });

      const chatTop = STATUSBAR_H + HEADER_H + 40;
      const chatNeeded = friendBubbleH + gapBetween
        + myBlocks.reduce((acc, b) => acc + b.h + gapBetween, 0)
        + (showSeen ? 44 : 0) + 40;

      const minH = 1560;
      const neededH = chatTop + chatNeeded + INPUTBAR_H;
      const H = Math.max(minH, neededH);

      const canvas = createCanvas(W, H);
      const ctx = canvas.getContext("2d");

      // Background
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, W, H);

      // ══════ STATUS BAR ══════
      ctx.fillStyle = palette.headerBg;
      ctx.fillRect(0, 0, W, STATUSBAR_H);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = "bold 22px Arial";
      ctx.textAlign = "left";
      const timeStr = new Date().toLocaleTimeString("en-US", {
        hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Dhaka"
      });
      ctx.fillText(timeStr, 30, 36);

      let rx = W - 30;
      // Battery
      ctx.strokeStyle = palette.textPrimary; ctx.lineWidth = 1.8;
      roundRectPath(ctx, rx - 34, 20, 28, 14, 3); ctx.stroke();
      ctx.fillStyle = palette.textPrimary;
      ctx.fillRect(rx - 32, 22, 20, 10);
      ctx.fillRect(rx - 4, 24, 2, 6);
      rx -= 44;
      // WiFi
      ctx.strokeStyle = palette.textPrimary; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rx - 10, 32, 11, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke();
      ctx.beginPath(); ctx.arc(rx - 10, 32, 7, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke();
      ctx.fillStyle = palette.textPrimary;
      ctx.beginPath(); ctx.arc(rx - 10, 33, 1.8, 0, Math.PI * 2); ctx.fill();
      rx -= 36;
      // Signal bars
      for (let i = 0; i < 4; i++) {
        const bh = 5 + i * 3;
        ctx.fillStyle = palette.textPrimary;
        ctx.fillRect(rx - 22 + i * 6, 34 - bh, 4, bh);
      }

      // ══════ HEADER ══════
      const headY = STATUSBAR_H;
      ctx.fillStyle = palette.headerBg;
      ctx.fillRect(0, headY, W, HEADER_H);
      ctx.fillStyle = palette.border;
      ctx.fillRect(0, headY + HEADER_H - 1, W, 1);

      drawBackArrow(ctx, 24, headY + HEADER_H / 2 - 12, 24, palette.accent);

      const avtSize = 64, avtX = 76, avtCy = headY + HEADER_H / 2;
      if (friendImg) drawCircleImage(ctx, friendImg, avtX + avtSize / 2, avtCy, avtSize / 2);
      else {
        ctx.fillStyle = palette.accent;
        ctx.beginPath(); ctx.arc(avtX + avtSize / 2, avtCy, avtSize / 2, 0, Math.PI * 2); ctx.fill();
      }

      const dotR = 8;
      const dotCx = avtX + avtSize - 2;
      const dotCy = avtCy + avtSize / 2 - 8;
      ctx.fillStyle = palette.headerBg;
      ctx.beginPath(); ctx.arc(dotCx, dotCy, dotR + 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#31a24c";
      ctx.beginPath(); ctx.arc(dotCx, dotCy, dotR, 0, Math.PI * 2); ctx.fill();

      const nameX = avtX + avtSize + 16;
      ctx.textAlign = "left";
      ctx.fillStyle = palette.textPrimary;
      const fittedName = fitTextToWidth(ctx, friendName, 260, "bold 26px Arial");
      ctx.font = "bold 26px Arial";
      ctx.fillText(fittedName, nameX, avtCy - 4);
      ctx.fillStyle = palette.textMuted;
      ctx.font = "17px Arial";
      ctx.fillText("Active now", nameX, avtCy + 22);

      const iconSize = 28, iconY = avtCy - iconSize / 2, rightPad = 24;
      drawVideoIcon(ctx, W - rightPad - iconSize, iconY, iconSize, palette.accent);
      drawCallIcon(ctx, W - rightPad - iconSize * 2 - 24, iconY, iconSize, palette.accent);
      drawInfoIcon(ctx, W - rightPad - iconSize * 3 - 48, iconY, iconSize, palette.accent);

      // ══════ CHAT ══════
      let curY = chatTop;

      // Friend bubble
      const friendAvtX = 24;
      const friendAvtCy = curY + friendBubbleH / 2;
      const friendBubbleX = friendAvtX + avatarSize + 12;

      if (friendImg) drawCircleImage(ctx, friendImg, friendAvtX + avatarSize / 2, friendAvtCy, avatarSize / 2);
      else {
        ctx.fillStyle = "#65676b";
        ctx.beginPath(); ctx.arc(friendAvtX + avatarSize / 2, friendAvtCy, avatarSize / 2, 0, Math.PI * 2); ctx.fill();
      }

      drawBubbleWithCorner(ctx, friendBubbleX, curY, friendBubbleW, friendBubbleH, palette.friendBubble, false, true);
      ctx.fillStyle = palette.friendText;
      ctx.font = `${fontSize}px Arial`;
      ctx.textAlign = "left";
      friendLines.forEach((line, i) => {
        ctx.fillText(line, friendBubbleX + bubblePadX, curY + bubblePadY + (i + 1) * lineHeight - 8);
      });
      curY += friendBubbleH + gapBetween;

      // My bubbles
      for (let idx = 0; idx < myBlocks.length; idx++) {
        const blk = myBlocks[idx];
        const isLast = idx === myBlocks.length - 1;
        const myBubbleX = W - 24 - blk.w;

        drawBubbleWithCorner(ctx, myBubbleX, curY, blk.w, blk.h, palette.myBubble, true, isLast);
        ctx.fillStyle = palette.myText;
        ctx.font = `${fontSize}px Arial`;
        blk.lines.forEach((line, i) => {
          ctx.fillText(line, myBubbleX + bubblePadX, curY + bubblePadY + (i + 1) * lineHeight - 8);
        });
        curY += blk.h + gapBetween;
      }

      // Seen indicator
      if (showSeen && myBlocks.length > 0) {
        curY += 6;
        const seenR = 9;
        const seenCx = W - 24 - seenR;
        const seenCy = curY + seenR;
        if (friendImg) drawCircleImage(ctx, friendImg, seenCx, seenCy, seenR);
        else {
          ctx.fillStyle = palette.textMuted;
          ctx.beginPath(); ctx.arc(seenCx, seenCy, seenR, 0, Math.PI * 2); ctx.fill();
        }
      }

      // ══════ INPUT BAR ══════
      const inputY = H - INPUTBAR_H;
      ctx.fillStyle = palette.headerBg;
      ctx.fillRect(0, inputY, W, INPUTBAR_H);
      ctx.fillStyle = palette.border;
      ctx.fillRect(0, inputY, W, 1);

      const inputCy = inputY + INPUTBAR_H / 2;
      const circleR = 22;

      const camCx = 24 + circleR;
      ctx.fillStyle = palette.accent;
      ctx.beginPath(); ctx.arc(camCx, inputCy, circleR, 0, Math.PI * 2); ctx.fill();
      drawCameraIcon(ctx, camCx - 14, inputCy - 14, 28, "#ffffff");

      const galCx = camCx + circleR * 2 + 12;
      ctx.fillStyle = palette.accent;
      ctx.beginPath(); ctx.arc(galCx, inputCy, circleR, 0, Math.PI * 2); ctx.fill();
      drawGalleryIcon(ctx, galCx - 14, inputCy - 14, 28, "#ffffff");

      const likeCx = W - 24 - circleR;
      const micCx = likeCx - circleR * 2 - 12;
      const fieldX = galCx + circleR + 12;
      const fieldW = micCx - circleR - 12 - fieldX;
      const fieldH = 50, fieldY = inputCy - fieldH / 2;

      ctx.fillStyle = palette.inputBg;
      roundRectPath(ctx, fieldX, fieldY, fieldW, fieldH, 25);
      ctx.fill();
      ctx.fillStyle = palette.textMuted;
      ctx.font = "20px Arial";
      ctx.textAlign = "left";
      ctx.fillText("Aa", fieldX + 20, inputCy + 7);

      ctx.fillStyle = palette.accent;
      ctx.beginPath(); ctx.arc(micCx, inputCy, circleR, 0, Math.PI * 2); ctx.fill();
      drawMicIcon(ctx, micCx - 14, inputCy - 14, 28, "#ffffff");

      ctx.fillStyle = palette.accent;
      ctx.beginPath(); ctx.arc(likeCx, inputCy, circleR, 0, Math.PI * 2); ctx.fill();
      drawLikeIcon(ctx, likeCx - 14, inputCy - 14, 28, "#ffffff");

      // ══════ SAVE & SEND ══════
      await fs.writeFile(outputPath, canvas.toBuffer("image/jpeg", { quality: 0.93 }));

      await new Promise((resolve, reject) => {
        const stream = fs.createReadStream(outputPath);
        stream.on("error", reject);
        message.reply({ attachment: stream }, (err, info) => {
          if (err) return reject(err);
          resolve(info);
        });
      });
    } catch (err) {
      console.error("[FAKECHAT ERROR]", err?.message || err);
      return message.reply(getLang("error"));
    } finally {
      setTimeout(() => { fs.remove(outputPath).catch(() => {}); }, 4000);
    }
  }
};
