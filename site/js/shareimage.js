// The weekly share image: a 1080 × 1350 picture (the portrait size LinkedIn and Instagram show
// largest) drawn in the browser from the same facts as the Weekly piece, to download and post by hand.
import { kitBadge } from "./teams.js";

export const SITE_NAME = "SERIE A ANALYTICS"; // change here (and in tools/make_share_image.py) if the site is renamed
const SITE_URL = "sofiaroveda.github.io/Serie_A_Analytics";

const W = 1080;
const H = 1350;
const PAD = 72;
// The site's floodlights palette (fixed, so the image looks the same in light and dark mode)
const PITCH = "#0c1210";
const WHITE = "#ffffff";
const MUTED = "#9fb3a8";
const NEON = "#3ddc84";
const LINE = "#2c3a33";
const FLAG = ["#009246", "#ffffff", "#ce2b37"];
const DISPLAY = '"Barlow Condensed", "Barlow", sans-serif';
const TEXT = '"Barlow", sans-serif';

/** A team's kit shirt as an image, from the same drawing the site uses. */
function kitImage(team) {
  const svg = kitBadge(team);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", "88");
  svg.setAttribute("height", "84");
  svg.querySelector(".kit-outline")?.setAttribute("stroke", "rgba(255,255,255,0.55)");
  const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: "image/svg+xml" }));
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => resolve(null); // no shirt is better than no image
    img.src = url;
  });
}

/** Split text into lines that fit `width` at the context's current font. */
function wrap(ctx, text, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > width && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Faint pitch markings in the background, like the site's header. */
function pitchLines(ctx) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 3;
  const [x, y, w, h] = [-120, 300, W + 240, 760];
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(W / 2, y);
  ctx.lineTo(W / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, y + h / 2, 130, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * piece: { n, dates, headline, tiles: [{ label, big, small }], next: { home, away, p, date } | null }
 * Returns a canvas.
 */
export async function drawWeeklyImage(piece) {
  await Promise.all([
    document.fonts.load(`700 100px ${DISPLAY}`),
    document.fonts.load(`600 30px ${TEXT}`),
    document.fonts.load(`400 30px ${TEXT}`),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Background: night pitch, two soft floodlights, faint markings, the flag stripe
  ctx.fillStyle = PITCH;
  ctx.fillRect(0, 0, W, H);
  for (const [cx, alpha] of [[80, 0.16], [W - 80, 0.12]]) {
    const glow = ctx.createRadialGradient(cx, 0, 0, cx, 0, 700);
    glow.addColorStop(0, `rgba(214,255,232,${alpha})`);
    glow.addColorStop(1, "rgba(214,255,232,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }
  pitchLines(ctx);
  FLAG.forEach((colour, i) => {
    ctx.fillStyle = colour;
    ctx.fillRect((W / 3) * i, 0, W / 3 + 1, 14);
  });

  // Top line: the site's name and the matchday
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 34px ${DISPLAY}`;
  ctx.fillStyle = WHITE;
  ctx.fillText(SITE_NAME, PAD, 100);
  ctx.textAlign = "right";
  ctx.fillStyle = NEON;
  ctx.fillText(`MATCHDAY ${piece.n}`, W - PAD, 100);
  ctx.textAlign = "left";
  ctx.font = `400 26px ${TEXT}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(piece.dates, PAD, 140);

  // Headline: big, up to three lines (shrinks if it would need more)
  let size = 112;
  let lines;
  do {
    ctx.font = `700 ${size}px ${DISPLAY}`;
    lines = wrap(ctx, piece.headline.toUpperCase(), W - 2 * PAD);
    size -= 8;
  } while (lines.length > 3 && size > 60);
  ctx.fillStyle = WHITE;
  let y = 250;
  for (const line of lines) {
    ctx.fillText(line, PAD, y);
    y += size * 0.98;
  }

  // Up to four tiles, two by two
  const tiles = piece.tiles.slice(0, 4);
  const gap = 24;
  const tileW = (W - 2 * PAD - gap) / 2;
  const tileH = 240;
  // Just under the headline, but never down into the "Next up" box
  const rows = Math.ceil(tiles.length / 2);
  const top = Math.min(y - 50, H - 330 - rows * tileH - (rows - 1) * gap);
  tiles.forEach((tile, i) => {
    const x = PAD + (i % 2) * (tileW + gap);
    const ty = top + Math.floor(i / 2) * (tileH + gap);
    roundRect(ctx, x, ty, tileW, tileH, 24);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `600 24px ${TEXT}`;
    ctx.fillStyle = NEON;
    ctx.fillText(tile.label.toUpperCase(), x + 30, ty + 52);
    let bigSize = 84;
    ctx.font = `700 ${bigSize}px ${DISPLAY}`;
    while (ctx.measureText(tile.big).width > tileW - 60 && bigSize > 44) {
      bigSize -= 4;
      ctx.font = `700 ${bigSize}px ${DISPLAY}`;
    }
    ctx.fillStyle = WHITE;
    ctx.fillText(tile.big, x + 30, ty + 135);
    ctx.font = `400 27px ${TEXT}`;
    ctx.fillStyle = MUTED;
    wrap(ctx, tile.small, tileW - 60).slice(0, 2).forEach((line, k) => ctx.fillText(line, x + 30, ty + 182 + k * 34));
  });

  // Next up: the game to watch, with both shirts and our chances
  if (piece.next) {
    const { home, away, p, date } = piece.next;
    const boxY = H - 300;
    roundRect(ctx, PAD, boxY, W - 2 * PAD, 160, 24);
    ctx.fillStyle = "rgba(61,220,132,0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(61,220,132,0.35)";
    ctx.stroke();
    ctx.font = `600 24px ${TEXT}`;
    ctx.fillStyle = NEON;
    ctx.fillText(`NEXT UP · ${date.toUpperCase()}`, PAD + 30, boxY + 48);
    const [homeKit, awayKit] = await Promise.all([kitImage(home), kitImage(away)]);
    const rowY = boxY + 118;
    ctx.font = `700 46px ${DISPLAY}`;
    ctx.fillStyle = WHITE;
    if (homeKit) ctx.drawImage(homeKit, PAD + 28, rowY - 52, 58, 55);
    const homeText = `${home.toUpperCase()} ${Math.round(p.home * 100)}%`;
    ctx.fillText(homeText, PAD + 100, rowY);
    ctx.textAlign = "right";
    if (awayKit) ctx.drawImage(awayKit, W - PAD - 86, rowY - 52, 58, 55);
    ctx.fillText(`${Math.round(p.away * 100)}% ${away.toUpperCase()}`, W - PAD - 100, rowY);
    // The draw goes on the label line, so long team names never run into it
    ctx.font = `600 24px ${TEXT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(`DRAW ${Math.round(p.draw * 100)}%`, W - PAD - 30, boxY + 48);
    ctx.textAlign = "left";
  }

  // Footer: where to find it
  ctx.font = `400 26px ${TEXT}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(SITE_URL, PAD, H - 70);
  ctx.textAlign = "right";
  ctx.fillText("Predictions from our goals model", W - PAD, H - 70);
  ctx.textAlign = "left";
  return canvas;
}
