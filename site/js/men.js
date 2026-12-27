// Calcio balilla (table football) players on a rod: how the site shows chances.
// Ten men stand for ten replays of the match: a 32% chance is three of the ten, in that club's
// shirt. The exact percentage is always written underneath.
import { el, percent } from "./common.js";
import { KITS, matchKits } from "./teams.js";

const NS = "http://www.w3.org/2000/svg";
let sprite = null; // one hidden drawing per shirt, reused by every man wearing it
const drawn = new Map();

/** The coloured parts of a shirt on a 20 x 40 player (his chest is x 4–16, y 10–24). */
function shirt({ pattern, base, detail }) {
  const r = (x, y, w, h, fill = detail) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const marks = {
    stripes: r(5, 10, 2, 14) + r(9, 10, 2, 14) + r(13, 10, 2, 14),
    halves: r(10, 10, 6, 14) + r(16, 11, 2.5, 10),
    plain: r(7, 10, 6, 2),
    trim: r(7, 10, 6, 2) + r(1.5, 18, 2.5, 3) + r(16, 18, 2.5, 3),
    cross: r(8.5, 10, 3, 14) + r(4, 14, 12, 3),
    band: r(4, 14, 12, 5) + r(4, 16, 12, 1.5, "#c8102e"),
  }[pattern] ?? "";
  return r(1.5, 11, 2.5, 10, base) + r(16, 11, 2.5, 10, base) + r(4, 10, 12, 14, base) + marks;
}

function symbolFor(kit) {
  const key = kit ? `${kit.pattern}${kit.base}${kit.detail}` : "nobody";
  if (drawn.has(key)) return drawn.get(key);
  if (!sprite) {
    sprite = document.createElementNS(NS, "svg");
    sprite.setAttribute("class", "men-sprite");
    sprite.setAttribute("aria-hidden", "true");
    document.body.append(sprite);
  }
  const id = `man-${drawn.size}`;
  const symbol = document.createElementNS(NS, "symbol");
  symbol.id = id;
  symbol.setAttribute("viewBox", "0 0 20 40");
  const outline = "M4 10h12v1h2.5v10H16v8h-2l-.8 7H15v4H5v-4h1.8l-.8-7H4v-8H1.5V11H4z";
  if (kit) {
    const light = [1, 3, 5].reduce((sum, i) => sum + parseInt(kit.base.slice(i, i + 2), 16), 0) > 380;
    symbol.innerHTML = `<circle cx="10" cy="5.5" r="4" fill="#d9a47c"/><path d="M6 5.5a4 4 0 0 1 8 0q-4-2.5-8 0z" fill="#2b1c14"/>${shirt(kit)}` +
      `<rect x="4" y="24" width="12" height="5" fill="${light ? "#1b1e21" : "#f2f2ec"}"/><path d="M6 29h8l-.8 7H6.8z" fill="#d9a47c"/>` +
      `<rect x="5" y="36" width="10" height="4" fill="#17191b"/><path class="man-line" d="${outline}"/>`;
  } else {
    symbol.innerHTML = `<g fill="var(--man-grey)"><circle cx="10" cy="5.5" r="4"/><path d="${outline}"/></g>`;
  }
  sprite.append(symbol);
  drawn.set(key, id);
  return id;
}

/** One player. `kit` is a shirt from teams.js; null draws a plain grey man. */
export function man(kit) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "man");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<use href="#${symbolFor(kit)}"/>`;
  return svg;
}
export const manOf = (team) => man(KITS[team] ?? null);

/** Share `n` men between chances that add up to 1, so the total is always exactly n. */
export function shareOut(chances, n = 10) {
  const men = chances.map((p) => Math.floor(p * n + 1e-9));
  const order = chances.map((p, i) => [p * n - men[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; men.reduce((a, b) => a + b, 0) < n; k++) men[order[k % order.length][1]]++;
  return men;
}

/**
 * A rod of men in groups: [{ men, kit, label, tip, off }]. `off` fades a group (what didn't happen).
 * `name` and `label` are written under the group.
 */
export function rod(groups, { cls = "", aria = "" } = {}) {
  const box = el("div", `rod ${cls}`.trim());
  if (aria) { box.setAttribute("role", "img"); box.setAttribute("aria-label", aria); }
  for (const g of groups) {
    const group = el("span", `rod-group${g.off ? " off" : ""}${g.pick ? " rod-pick" : ""}${g.men < 4 ? " few" : ""}${g.men ? "" : " empty"}`);
    group.style.flexGrow = g.men;
    if (g.tip) group.dataset.tip = g.tip;
    const line = el("span", "rod-men");
    for (let i = 0; i < g.men; i++) line.append(man(g.kit));
    group.append(line);
    if (g.name || g.label) {
      const label = el("span", "rod-label", g.label);
      if (g.name) label.prepend(el("span", "rod-name", g.name)); // the name on its own line, above the number
      group.append(label);
    }
    box.append(group);
  }
  return box;
}

/**
 * Our chances for a match, as ten men. The most likely result (after full time: what happened) is
 * the one written large; after full time only what happened stays in colour.
 */
export function chanceRod(p, match, happened, { names = false, cls = "" } = {}) {
  const [home, away] = matchKits(match.home_team, match.away_team);
  const sides = [["home", home, match.home_team], ["draw", null, "Draw"], ["away", away, match.away_team]];
  const men = shareOut(sides.map(([k]) => p[k]));
  const pick = happened ?? sides.reduce((a, [k]) => (p[k] > p[a] ? k : a), "home");
  return rod(sides.map(([k, kit, name], i) => ({
    men: men[i], kit, off: happened && happened !== k,
    pick: k === pick,
    name: names || men[i] > 1 ? name : null, // one man is too narrow for a name
    label: `${happened === k && (names || men[i] > 1) ? "✓ " : ""}${percent(p[k])}`,
    tip: `${k === "draw" ? "Draw" : `${name} win`}: ${percent(p[k])}${happened === k ? " (what happened)" : ""}`,
  })), { cls, aria: `Our prediction: ${match.home_team} win ${percent(p.home)}, draw ${percent(p.draw)}, ${match.away_team} win ${percent(p.away)}` });
}
