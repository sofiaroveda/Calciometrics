// Match page (match.html?id=...): the report, scorers and stats after full time; our prediction,
// the most likely scores and the form guide before kick-off; past meetings either way.
import { loadData, el, formatDate, percent, probs, probabilityBar, enableTooltips, showError } from "./common.js";
import { RESULT_TO_OUTCOME, chanceText, favourite, verdict } from "./match.js";
import { shareButton } from "./share.js";
import { drawMatchImage } from "./shareimage.js";
import { kitBadge, teamColour } from "./teams.js";
import { teamLink } from "./stocks.js";

const MAIN = "dc"; // our prediction = the goals model

// Rows of the stats comparison: label and the key in match_details stats (home_/away_ prefix added)
const STAT_ROWS = [
  ["Expected goals (xG)", "xg", 1],
  ["Shots", "shots", 0],
  ["Shots on target", "on_target", 0],
  ["Corners", "corners", 0],
  ["Fouls", "fouls", 0],
  ["Yellow cards", "yellow", 0],
  ["Red cards", "red", 0],
];

function section(title, ...children) {
  const wrap = el("section", "match-section");
  wrap.append(el("h2", "", title), ...children);
  return wrap;
}

function renderHero(match) {
  const title = document.getElementById("match-title");
  const home = el("span", "hero-team");
  home.append(kitBadge(match.home_team), match.home_team);
  const away = el("span", "hero-team");
  away.append(match.away_team, kitBadge(match.away_team));
  const middle = el("span", "hero-score", match.status === "played" ? `${match.home_goals}–${match.away_goals}` : "v");
  title.replaceChildren(home, middle, away);
  // The hero is washed in the two clubs' colours (home from the left, away from the right)
  const hero = document.querySelector(".hero");
  hero.style.setProperty("--home-c", teamColour(match.home_team) ?? "#d9d9d9");
  hero.style.setProperty("--away-c", teamColour(match.away_team) ?? "#d9d9d9");
  hero.classList.add("match-hero");
  document.getElementById("match-meta").textContent =
    `Matchday ${match.matchday} · ${formatDate(match.date)}` + (match.status === "played" ? " · Full time" : match.time ? ` · ${match.time} kick-off (Italian time)` : "");
  document.title = `${match.home_team} v ${match.away_team} · Calciometrics`;
  const p = probs(match, MAIN);
  if (p) document.getElementById("match-meta").after(heroShare(match, p));
}

/** The Share button: our prediction before kick-off, and after full time whether we called it. */
function heroShare(match, p) {
  const played = match.status === "played";
  const happened = played ? RESULT_TO_OUTCOME[match.result] : null;
  let verdictLine = null;
  if (played) {
    const text = chanceText(match, happened, p[happened]);
    const upset = happened !== "draw" && p[happened] < 0.25;
    verdictLine = {
      title: favourite(p) === happened ? "Called it" : upset ? `Upset · 1 in ${(1 / p[happened]).toFixed(1).replace(/\.0$/, "")}` : "Not this time",
      text: text[0].toUpperCase() + text.slice(1),
    };
  }
  const name = `${match.home_team} v ${match.away_team}`;
  const wrap = el("div", "hero-actions");
  wrap.append(shareButton(() => ({
    title: name,
    filename: `calciometrics-${match.match_id.toLowerCase()}.png`,
    url: location.href,
    text: played ? `${match.home_team} ${match.home_goals}–${match.away_goals} ${match.away_team}: how our prediction did.` : `${name}: our prediction.`,
    draw: () => drawMatchImage({
      home: match.home_team, away: match.away_team, matchday: match.matchday,
      date: `${formatDate(match.date)}${played ? " · Full time" : match.time ? ` · ${match.time}` : ""}`,
      p, score: played ? `${match.home_goals}–${match.away_goals}` : null, verdict: verdictLine,
    }),
  })));
  return wrap;
}

function predictionBlock(match) {
  const p = probs(match, MAIN);
  if (!p) return el("p", "muted", "Prediction not available.");
  const happened = match.status === "played" ? RESULT_TO_OUTCOME[match.result] : null;
  const box = el("div", "match");
  box.append(probabilityBar(p, match, "Our prediction", happened, { big: true }), verdict(match, p, happened));
  return box;
}

function scorersBlock(match, scorers) {
  if (!scorers) {
    const total = match.home_goals + match.away_goals;
    return el("p", "muted", total === 0 ? "No goals." : "Goalscorers not available yet: they appear once our open data source adds them.");
  }
  const grid = el("div", "scorers");
  for (const side of ["home", "away"]) {
    const col = el("div", `scorers-col ${side}`);
    col.append(el("div", "scorers-team", match[`${side}_team`]));
    const byPlayer = new Map();
    for (const g of scorers[side]) {
      const label = `${g.minute}'${g.penalty ? " (pen)" : ""}${g.own_goal ? " (og)" : ""}`;
      byPlayer.set(g.player, [...(byPlayer.get(g.player) ?? []), label]);
    }
    if (!byPlayer.size) col.append(el("div", "muted small", "–"));
    for (const [player, minutes] of byPlayer) col.append(el("div", "scorer", `${player} ${minutes.join(", ")}`));
    grid.append(col);
  }
  return grid;
}

function statsBlock(match, stats) {
  const table = el("div", "stat-compare");
  const head = el("div", "stat-row head");
  head.append(el("span", "", match.home_team), el("span", ""), el("span", "", match.away_team));
  table.append(head);
  for (const [label, key, decimals] of STAT_ROWS) {
    const h = stats[`home_${key}`], a = stats[`away_${key}`];
    if (h === null || a === null || h === undefined) continue;
    const row = el("div", "stat-row");
    const bar = el("div", "stat-bar");
    const total = h + a;
    const left = el("span", "home"), right = el("span", "away");
    left.style.flexGrow = total ? h : 1;
    right.style.flexGrow = total ? a : 1;
    if (!total) bar.classList.add("empty"); // 0–0: a plain grey bar rather than a misleading half-and-half
    bar.append(left, right);
    const middle = el("div", "stat-label");
    middle.append(el("span", "", label), bar);
    row.append(el("strong", "", h.toFixed(decimals)), middle, el("strong", "", a.toFixed(decimals)));
    table.append(row);
  }
  // Results we get within hours arrive before their stats (those come a day or two later)
  if (table.children.length === 1) return el("p", "muted", "Match stats usually arrive a day or two after the game.");
  return table;
}

// The stats we predict: key in match_details.stat_predictions, label, and the match's actual-stat key
const PREDICTED_STATS = [
  ["corners", "Corners", "corners"],
  ["yellow_cards", "Yellow cards", "yellow"],
  ["shots", "Shots", "shots"],
  ["shots_on_target", "Shots on target", "on_target"],
];

/** Goals first (from the goals model), then corners, cards and shots, in one list of rows. */
function statPredictionRows(match, info) {
  const rows = [];
  if (match.dc_xg_home !== null && match.dc_xg_home !== undefined) {
    rows.push({ label: "Goals", home: match.dc_xg_home, away: match.dc_xg_away, line: 2.5, pOver: match.dc_over_2_5,
      actualHome: match.home_goals, actualAway: match.away_goals });
  }
  for (const [key, label, actualKey] of PREDICTED_STATS) {
    const p = info.stat_predictions?.[key];
    if (!p) continue;
    rows.push({ label, home: p.home, away: p.away, line: p.line, pOver: p.p_over,
      actualHome: info.stats?.[`home_${actualKey}`], actualAway: info.stats?.[`away_${actualKey}`] });
  }
  return rows;
}

/** Before kick-off: what we expect for each stat. After full time: expected vs what happened. */
function statPredictionsBlock(match, info) {
  const played = match.status === "played";
  const rows = statPredictionRows(match, info);
  if (!rows.length) return el("p", "muted", "Stat predictions aren't available for this match.");
  const table = el("table", "stat-predictions");
  const head = el("tr");
  const headings = played
    ? ["", "We expected", "Actual", "Over / under"]
    : ["", match.home_team, match.away_team, "Total", "Over / under"];
  for (const h of headings) head.append(el("th", h ? "" : "team", h));
  const thead = el("thead");
  thead.append(head);
  table.append(thead);
  const body = el("tbody");
  for (const r of rows) {
    const tr = el("tr");
    tr.append(el("td", "team", r.label));
    const expected = `${r.home.toFixed(1)}–${r.away.toFixed(1)}`;
    const total = r.home + r.away;
    if (played && r.actualHome !== null && r.actualHome !== undefined) {
      const actualTotal = r.actualHome + r.actualAway;
      tr.append(el("td", "", `${expected} (${total.toFixed(1)})`), el("td", "pts", `${r.actualHome}–${r.actualAway} (${actualTotal})`));
      const went = actualTotal > r.line ? "over" : "under";
      const called = (r.pOver > 0.5) === (actualTotal > r.line);
      const cell = el("td", `call ${called ? "good" : "bad"}`, `${called ? "✓" : "✗"} ${went} ${r.line}`);
      cell.title = `We gave over ${r.line} a ${percent(r.pOver)} chance; there were ${actualTotal}.`;
      tr.append(cell);
    } else if (played) {
      // Played, but this stat hasn't arrived yet (it comes a day or two after the score)
      tr.append(el("td", "", `${expected} (${total.toFixed(1)})`), el("td", "muted", "to follow"), el("td", "muted", "–"));
    } else {
      tr.append(el("td", "", r.home.toFixed(1)), el("td", "", r.away.toFixed(1)), el("td", "pts", total.toFixed(1)),
        el("td", "", `Over ${r.line}: ${percent(r.pOver)}`));
    }
    body.append(tr);
  }
  table.append(body);
  const wrap = el("div", "table-wrap");
  wrap.append(table);
  const note = el("p", "muted small", played
    ? "\"We expected\" is our prediction made before the match (home–away, total in brackets). ✓ means we called the over / under correctly."
    : "Expected numbers for each team. The over / under chance is for the match total.");
  return [wrap, note];
}

/* ---------- Every scoreline: a 6 x 6 grid ---------- */

const GRID_MAX = 5; // the grid shows 0-5 goals a side; the model goes to 10 (the rest is tiny)

/**
 * The goals model's chance of every score, rebuilt from the match's expected goals and the model's
 * small correction for low scores (rho), the same way pipeline/dixon_coles.py does it.
 */
function scoreMatrix(lam, mu, rho) {
  const pmf = (k, l) => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return Math.exp(-l) * l ** k / f; };
  const m = [];
  let total = 0;
  for (let i = 0; i <= 10; i++) {
    m.push([]);
    for (let j = 0; j <= 10; j++) {
      let p = pmf(i, lam) * pmf(j, mu);
      if (i === 0 && j === 0) p *= 1 - lam * mu * rho;
      if (i === 0 && j === 1) p *= 1 + lam * rho;
      if (i === 1 && j === 0) p *= 1 + mu * rho;
      if (i === 1 && j === 1) p *= 1 - rho;
      m[i].push(p);
      total += p;
    }
  }
  return m.map((row) => row.map((p) => p / total));
}

function scoreGridBlock(match, rho) {
  if (match.dc_xg_home == null) return [];
  const m = scoreMatrix(match.dc_xg_home, match.dc_xg_away, match.dc_rho ?? rho);
  const played = match.status === "played";
  const max = Math.max(...m.slice(0, GRID_MAX + 1).flatMap((row) => row.slice(0, GRID_MAX + 1)));
  const ranked = m.flatMap((row, i) => row.map((p, j) => ({ i, j, p }))).sort((a, b) => b.p - a.p);

  const grid = el("div", "score-grid");
  grid.style.setProperty("--n", GRID_MAX + 1);
  grid.setAttribute("role", "img");
  grid.setAttribute("aria-label", `Chance of each score. Most likely: ${ranked.slice(0, 3).map((r) => `${r.i}–${r.j} ${percent(r.p)}`).join(", ")}`);
  const corner = el("div", "sg-corner");
  corner.append(el("span", "sg-away-label", `${match.away_team} →`), el("span", "sg-home-label", `${match.home_team} ↓`));
  grid.append(corner);
  for (let j = 0; j <= GRID_MAX; j++) grid.append(el("div", "sg-head", j));
  for (let i = 0; i <= GRID_MAX; i++) {
    grid.append(el("div", "sg-head side", i));
    for (let j = 0; j <= GRID_MAX; j++) {
      const p = m[i][j];
      const outcome = i > j ? "home" : i === j ? "draw" : "away";
      const cell = el("div", `sg-cell ${outcome}`, p >= 0.005 ? percent(p) : "");
      cell.style.setProperty("--p", `${Math.round((p / max) * 100)}%`);
      if (p / max > 0.62) cell.classList.add("strong");
      const isActual = played && match.home_goals === i && match.away_goals === j;
      if (isActual) cell.classList.add("actual");
      cell.dataset.tip = `${match.home_team} ${i}–${j} ${match.away_team}: ${p < 0.005 ? "under 1%" : percent(p)}${isActual ? " (the final score)" : ""}`;
      grid.append(cell);
    }
  }
  const key = el("p", "muted small sg-key");
  key.append(
    el("span", "sg-swatch home"), `${match.home_team} win `, el("span", "sg-swatch draw"), "draw ",
    el("span", "sg-swatch away"), `${match.away_team} win. The darker the square, the likelier the score.`,
  );
  const out = [grid, key];
  if (played) {
    const rank = ranked.findIndex((r) => r.i === match.home_goals && r.j === match.away_goals) + 1;
    const p = m[match.home_goals]?.[match.away_goals];
    if (p !== undefined && rank) {
      out.unshift(el("p", "sg-verdict", rank === 1
        ? `The final score, ${match.home_goals}–${match.away_goals}, was the one we thought most likely (${percent(p)}).`
        : `We gave the final score, ${match.home_goals}–${match.away_goals}, a ${p < 0.005 ? "under 1%" : percent(p)} chance: the ${ordinal(rank)} most likely score.`));
    }
  }
  return out;
}

function ordinal(n) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

function topScoresBlock(match, rho) {
  const grid = scoreGridBlock(match, rho);
  const facts = el("div", "facts");
  const add = (label, value) => {
    const item = el("span", "", `${label} `);
    item.append(el("strong", "", value));
    facts.append(item);
  };
  if (match.dc_xg_home !== null) add("Expected goals", `${match.dc_xg_home.toFixed(1)}–${match.dc_xg_away.toFixed(1)}`);
  if (match.dc_over_2_5 !== null) add("Over 2.5 goals", percent(match.dc_over_2_5));
  if (match.dc_btts !== null) add("Both teams score", percent(match.dc_btts));
  return [...grid, facts];
}

function formBlock(match, matches) {
  const wrap = el("div", "form-compare");
  for (const team of [match.home_team, match.away_team]) {
    const games = matches
      .filter((m) => m.status === "played" && m.date < match.date && (m.home_team === team || m.away_team === team))
      .slice(-5);
    const row = el("div", "form-team");
    row.append(teamLink(team));
    const chips = el("div", "form-row");
    for (const m of games) {
      const scored = m.home_team === team ? m.home_goals : m.away_goals;
      const conceded = m.home_team === team ? m.away_goals : m.home_goals;
      const r = scored > conceded ? "W" : scored === conceded ? "D" : "L";
      const chip = el("span", `form-chip small ${r}`, r);
      chip.dataset.tip = `${m.home_team} ${m.home_goals}–${m.away_goals} ${m.away_team}`;
      chips.append(chip);
    }
    if (!games.length) chips.append(el("span", "muted small", "No games yet"));
    row.append(chips);
    wrap.append(row);
  }
  return wrap;
}

function h2hBlock(h2h) {
  if (!h2h.length) return el("p", "muted", "These two teams haven't met in Serie A since 2005.");
  const list = el("ul", "results");
  for (const g of h2h) {
    list.append(el("li", "", `${formatDate(g.date)} ${g.date.slice(0, 4)} · ${g.home_team} ${g.home_goals}–${g.away_goals} ${g.away_team}`));
  }
  return list;
}

async function main() {
  enableTooltips();
  try {
    const [summary, matches, details, ratings] = await Promise.all([
      loadData("summary"), loadData("matches"), loadData("match_details"), loadData("ratings"),
    ]);
    // Each prediction's own low-score correction is in the match (dc_rho); older data falls back to today's
    const rho = ratings.goals_model?.rho ?? 0;
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    const id = new URLSearchParams(location.search).get("id");
    const match = matches.find((m) => m.match_id === id);
    const main = document.getElementById("match-main");
    if (!match) {
      document.getElementById("match-title").textContent = "Match not found";
      main.replaceChildren(el("p", "", "This match isn't in the current season. "), Object.assign(el("a", "", "Back to the matches"), { href: "./" }));
      return;
    }
    const info = details[id] ?? { h2h: [] };
    renderHero(match);
    if (match.status === "played") {
      main.append(
        section("Match report", el("p", "report", info.report ?? "")),
        // Scorers only appear once openfootball's volunteers add them; until then the section is left out
        ...(info.scorers ? [section("Goals", scorersBlock(match, info.scorers))] : []),
        section("Our prediction", predictionBlock(match)),
        ...(match.dc_xg_home != null ? [section("Every score we considered", ...scoreGridBlock(match, rho))] : []),
        section("Match stats", statsBlock(match, info.stats ?? {})),
        section("Predicted vs actual", ...[statPredictionsBlock(match, info)].flat()),
      );
    } else {
      main.append(
        section("Our prediction", predictionBlock(match)),
        section("Every score, and its chance", ...topScoresBlock(match, rho)),
        section("Match stats predictions", ...[statPredictionsBlock(match, info)].flat()),
        section("Form", formBlock(match, matches)),
      );
    }
    main.append(section("Last meetings", h2hBlock(info.h2h)));
    const back = el("a", "back-link", `← All Matchday ${match.matchday} matches`);
    back.href = `./#matchday-${match.matchday}`;
    main.append(back);
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

main();
