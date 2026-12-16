// Share images: 1080 × 1350 pictures (the portrait size LinkedIn and Instagram show largest), drawn in
// the browser from the same facts as the page, opened from each page's Share button (share.js).
// One shared frame (night pitch, flag stripe, name, footer); one drawing per page:
// the Weekly piece, a match (prediction, then result), the Upsets top 5 and a team's season.
import { kitBadge } from "./teams.js";

export const SITE_NAME = "CALCIOMETRICS"; // change here (and in tools/make_share_image.py) if the site is renamed
const SITE_URL = "sofiaroveda.github.io/Calciometrics";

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

const HOME = "#5b9cf0"; // lighter versions of the site's home / away colours, readable on the dark pitch
const AWAY = "#f3a27f";
const DRAWC = "#c9c8c2";

/** A blank image with the shared frame: background, flag stripe, the name, a label on the right and a subline. */
async function frame(rightLabel, subline) {
  await Promise.all([
    document.fonts.load(`700 100px ${DISPLAY}`),
    document.fonts.load(`600 30px ${TEXT}`),
    document.fonts.load(`400 30px ${TEXT}`),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = PITCH;
  ctx.fillRect(0, 0, W, H);
  for (const [cx, alpha] of [[80, 0.16], [W - 80, 0.12]]) { // two soft floodlights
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
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 34px ${DISPLAY}`;
  ctx.fillStyle = WHITE;
  ctx.fillText(SITE_NAME, PAD, 100);
  ctx.textAlign = "right";
  ctx.fillStyle = NEON;
  ctx.fillText(rightLabel.toUpperCase(), W - PAD, 100);
  ctx.textAlign = "left";
  if (subline) {
    ctx.font = `400 26px ${TEXT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(subline, PAD, 140);
  }
  return { canvas, ctx };
}

/** A big headline from y, up to `maxLines` lines (shrinking to fit). Returns the y below it. */
function headline(ctx, text, y, { size = 112, maxLines = 3 } = {}) {
  let lines;
  do {
    ctx.font = `700 ${size}px ${DISPLAY}`;
    lines = wrap(ctx, text.toUpperCase(), W - 2 * PAD);
    if (lines.length > maxLines) size -= 8;
  } while (lines.length > maxLines && size > 56);
  ctx.fillStyle = WHITE;
  for (const line of lines) {
    ctx.fillText(line, PAD, y);
    y += size * 0.98;
  }
  return y;
}

/** Up to four tiles, two by two, from `top`: { label, big, small }. Returns the y below them. */
function tiles(ctx, list, top, tileH = 240) {
  const gap = 24;
  const tileW = (W - 2 * PAD - gap) / 2;
  list.slice(0, 4).forEach((tile, i) => {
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
  const rows = Math.ceil(Math.min(list.length, 4) / 2);
  return top + rows * tileH + (rows - 1) * gap;
}

/** A highlighted box with a label line (left and right) and free drawing inside. */
function box(ctx, y, h, label, right = "") {
  roundRect(ctx, PAD, y, W - 2 * PAD, h, 24);
  ctx.fillStyle = "rgba(61,220,132,0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(61,220,132,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `600 24px ${TEXT}`;
  ctx.fillStyle = NEON;
  ctx.fillText(label.toUpperCase(), PAD + 30, y + 48);
  if (right) {
    ctx.textAlign = "right";
    ctx.fillStyle = MUTED;
    ctx.fillText(right.toUpperCase(), W - PAD - 30, y + 48);
    ctx.textAlign = "left";
  }
}

/** Win / draw / win bar in the site's colours. */
function chanceBar(ctx, p, y, h = 22) {
  const width = W - 2 * PAD;
  let x = PAD;
  ctx.save();
  roundRect(ctx, PAD, y, width, h, h / 2);
  ctx.clip();
  for (const [share, colour] of [[p.home, HOME], [p.draw, DRAWC], [p.away, AWAY]]) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, share * width - 3, h);
    x += share * width;
  }
  ctx.restore();
}

function footer(ctx, note = "Predictions from our goals model") {
  ctx.font = `400 26px ${TEXT}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(SITE_URL, PAD, H - 70);
  ctx.textAlign = "right";
  ctx.fillText(note, W - PAD, H - 70);
  ctx.textAlign = "left";
}

const pct = (x) => `${Math.round(x * 100)}%`;

// ---------- The Weekly piece ----------

/** piece: { n, dates, headline, tiles: [{ label, big, small }], next: { home, away, p, date } | null } */
export async function drawWeeklyImage(piece) {
  const { canvas, ctx } = await frame(`Matchday ${piece.n}`, piece.dates);
  const y = headline(ctx, piece.headline, 250);
  // Tiles just under the headline, but never down into the "Next up" box
  const rows = Math.ceil(Math.min(piece.tiles.length, 4) / 2);
  tiles(ctx, piece.tiles, Math.min(y - 50, H - 330 - rows * 240 - (rows - 1) * 24));

  if (piece.next) {
    const { home, away, p, date } = piece.next;
    const boxY = H - 300;
    // The draw goes on the label line, so long team names never run into it
    box(ctx, boxY, 160, `Next up · ${date}`, `Draw ${pct(p.draw)}`);
    const [homeKit, awayKit] = await Promise.all([kitImage(home), kitImage(away)]);
    const rowY = boxY + 118;
    ctx.font = `700 46px ${DISPLAY}`;
    ctx.fillStyle = WHITE;
    if (homeKit) ctx.drawImage(homeKit, PAD + 28, rowY - 52, 58, 55);
    ctx.fillText(`${home.toUpperCase()} ${pct(p.home)}`, PAD + 100, rowY);
    ctx.textAlign = "right";
    if (awayKit) ctx.drawImage(awayKit, W - PAD - 86, rowY - 52, 58, 55);
    ctx.fillText(`${pct(p.away)} ${away.toUpperCase()}`, W - PAD - 100, rowY);
    ctx.textAlign = "left";
  }
  footer(ctx);
  return canvas;
}

// ---------- One match: our prediction, and after full time the result ----------

/**
 * m: { home, away, matchday, date, p: { home, draw, away }, score: "2–1" | null,
 *      verdict: { title: "Called it" | "Upset" | "Not this time", text: "We gave Lazio a 44% chance of winning" } | null }
 */
export async function drawMatchImage(m) {
  const { canvas, ctx } = await frame(`Matchday ${m.matchday}`, m.date);
  const [homeKit, awayKit] = await Promise.all([kitImage(m.home), kitImage(m.away)]);
  // The two shirts, big, with the names under them and the score (or "v") between
  const kitW = 240;
  const kitY = 220;
  const leftX = PAD + 40;
  const rightX = W - PAD - 40 - kitW;
  if (homeKit) ctx.drawImage(homeKit, leftX, kitY, kitW, kitW * 0.955);
  if (awayKit) ctx.drawImage(awayKit, rightX, kitY, kitW, kitW * 0.955);
  ctx.textAlign = "center";
  const nameY = kitY + kitW + 70;
  for (const [name, x] of [[m.home, leftX + kitW / 2], [m.away, rightX + kitW / 2]]) {
    let size = 64;
    ctx.font = `700 ${size}px ${DISPLAY}`;
    while (ctx.measureText(name.toUpperCase()).width > 380 && size > 36) ctx.font = `700 ${(size -= 4)}px ${DISPLAY}`;
    ctx.fillStyle = WHITE;
    ctx.fillText(name.toUpperCase(), x, nameY);
  }
  ctx.font = `700 ${m.score ? 120 : 70}px ${DISPLAY}`;
  ctx.fillStyle = m.score ? WHITE : MUTED;
  ctx.fillText(m.score ?? "V", W / 2, kitY + kitW / 2 + 40);
  ctx.textAlign = "left";

  // Our prediction: three big numbers and the bar
  const predY = nameY + 90;
  ctx.font = `600 24px ${TEXT}`;
  ctx.fillStyle = NEON;
  ctx.fillText(m.score ? "OUR PREDICTION BEFORE KICK-OFF" : "OUR PREDICTION", PAD, predY);
  const cols = [[`${m.home} win`, m.p.home, HOME, "left", PAD], ["Draw", m.p.draw, DRAWC, "center", W / 2], [`${m.away} win`, m.p.away, AWAY, "right", W - PAD]];
  for (const [label, value, colour, align, x] of cols) {
    ctx.textAlign = align;
    ctx.font = `700 110px ${DISPLAY}`;
    ctx.fillStyle = colour;
    ctx.fillText(pct(value), x, predY + 120);
    ctx.font = `400 26px ${TEXT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(label, x, predY + 160);
  }
  ctx.textAlign = "left";
  chanceBar(ctx, m.p, predY + 190);

  // After full time: did we call it?
  if (m.verdict) {
    const boxY = H - 300;
    box(ctx, boxY, 160, m.verdict.title);
    ctx.font = `600 38px ${TEXT}`;
    ctx.fillStyle = WHITE;
    wrap(ctx, m.verdict.text, W - 2 * PAD - 60).slice(0, 2).forEach((line, k) => ctx.fillText(line, PAD + 30, boxY + 100 + k * 44));
  }
  footer(ctx);
  return canvas;
}

// ---------- The Upsets top 5 ----------

/** rows: [{ home, away, score: "1–0", index: "1 in 9.6", detail: "Matchday 7" }, ...] (biggest first) */
export async function drawUpsetsImage(rows, season) {
  const { canvas, ctx } = await frame("Surprise Index", season);
  let y = headline(ctx, "The biggest upsets of the season", 250, { size: 100, maxLines: 2 });
  const list = rows.slice(0, 5);
  const kits = await Promise.all(list.flatMap((r) => [kitImage(r.home), kitImage(r.away)]));
  const rowH = 150;
  y = Math.max(y - 30, 420);
  list.forEach((r, i) => {
    const top = y + i * (rowH + 16);
    roundRect(ctx, PAD, top, W - 2 * PAD, rowH, 22);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `700 52px ${DISPLAY}`;
    ctx.fillStyle = NEON;
    ctx.fillText(`${i + 1}`, PAD + 30, top + 92);
    const [hk, ak] = [kits[2 * i], kits[2 * i + 1]];
    if (hk) ctx.drawImage(hk, PAD + 90, top + 30, 46, 44);
    if (ak) ctx.drawImage(ak, PAD + 90, top + 82, 46, 44);
    ctx.font = `700 40px ${DISPLAY}`;
    ctx.fillStyle = WHITE;
    const [hg, ag] = r.score.split("–");
    ctx.fillText(`${r.home.toUpperCase()}  ${hg}`, PAD + 150, top + 66);
    ctx.fillText(`${r.away.toUpperCase()}  ${ag}`, PAD + 150, top + 118);
    ctx.textAlign = "right";
    ctx.font = `700 56px ${DISPLAY}`;
    ctx.fillStyle = WHITE;
    ctx.fillText(r.index, W - PAD - 30, top + 84);
    ctx.font = `400 24px ${TEXT}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(r.detail, W - PAD - 30, top + 120);
    ctx.textAlign = "left";
  });
  footer(ctx, "“1 in 10” = we gave it a 10% chance");
  return canvas;
}

// ---------- A team's season ----------

/** t: { team, summary: "1st · 39 points from 15 games", tiles: [{ label, big, small }] } */
export async function drawTeamImage(t) {
  const { canvas, ctx } = await frame("Season so far", t.summary);
  const kit = await kitImage(t.team);
  if (kit) ctx.drawImage(kit, PAD, 190, 150, 143);
  ctx.font = `700 120px ${DISPLAY}`;
  let size = 120;
  while (ctx.measureText(t.team.toUpperCase()).width > W - 2 * PAD - 190 && size > 60) ctx.font = `700 ${(size -= 8)}px ${DISPLAY}`;
  ctx.fillStyle = WHITE;
  ctx.fillText(t.team.toUpperCase(), PAD + 180, 300);
  tiles(ctx, t.tiles, 420, 270);
  if (t.verdict) {
    const boxY = H - 330; // room for three lines
    box(ctx, boxY, 190, t.verdict.title);
    ctx.font = `600 32px ${TEXT}`;
    ctx.fillStyle = WHITE;
    wrap(ctx, t.verdict.text, W - 2 * PAD - 60).slice(0, 3).forEach((line, k) => ctx.fillText(line, PAD + 30, boxY + 94 + k * 40));
  }
  footer(ctx, "Chances from 10,000 simulated seasons");
  return canvas;
}
