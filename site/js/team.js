// Team page (team.html?team=Inter): the team's "share price" over the season, its biggest
// moves, form, over/underperformance, ratings, next matches and results.
import { loadData, el, formatDate, percent, probs, enableTooltips, showError } from "./common.js";
import { KITS, kitBadge, kitColours, teamColour } from "./teams.js";
import { rod } from "./men.js";
import { matchUrl } from "./match.js";
import { METRICS, price, changeBadge, series } from "./stocks.js";
import { priceChart, pointsChart } from "./chart.js";
import { chanceChart, pointsChart as pointsEChart } from "./echart.js";
import { shareButton } from "./share.js";
import { drawTeamImage } from "./shareimage.js";

const MAIN = "dc"; // our prediction = the goals model

/** From the team's point of view: "W", "D" or "L". */
function outcomeFor(team, m) {
  const scored = m.home_team === team ? m.home_goals : m.away_goals;
  const conceded = m.home_team === team ? m.away_goals : m.home_goals;
  return scored > conceded ? "W" : scored === conceded ? "D" : "L";
}

/** "beat Lecce 3–0", "drew 1–1 with Milan", "lost 0–2 to Roma"; away games: "won 2–0 at Genoa" etc. (own goals first). */
function resultText(team, m) {
  const home = m.home_team === team;
  const opponent = home ? m.away_team : m.home_team;
  const score = home ? `${m.home_goals}–${m.away_goals}` : `${m.away_goals}–${m.home_goals}`;
  const phrases = home
    ? { W: `beat ${opponent} ${score}`, D: `drew ${score} with ${opponent}`, L: `lost ${score} to ${opponent}` }
    : { W: `won ${score} at ${opponent}`, D: `drew ${score} at ${opponent}`, L: `lost ${score} at ${opponent}` };
  return phrases[outcomeFor(team, m)];
}

/** The hero takes the club's shirt colours: a glow from each top corner, and the shirt as a band along the bottom. */
function tintHero(team) {
  const hero = document.querySelector(".hero");
  const { pattern, base, detail } = kitColours(team);
  const band = pattern === "stripes"
    ? `repeating-linear-gradient(90deg, ${base} 0 18px, ${detail} 18px 36px)`
    : pattern === "halves"
      ? `linear-gradient(90deg, ${base} 50%, ${detail} 50%)`
      : `linear-gradient(90deg, ${base} 0 80%, ${detail} 80%)`;
  hero.style.setProperty("--kit-a", base);
  hero.style.setProperty("--kit-main", teamColour(team) ?? base); // Inter's blue rather than black
  hero.style.setProperty("--kit-b", detail);
  hero.style.setProperty("--kit-band", band);
  hero.classList.add("team-hero");
}

function renderHeader(team, table, sim) {
  const row = table.find((t) => t.team === team);
  const title = document.getElementById("team-name");
  title.replaceChildren(kitBadge(team), team);
  document.title = `${team} · Calciometrics`;
  tintHero(team);
  document.getElementById("team-summary").textContent = row
    ? `${ordinal(row.position)} in Serie A · ${row.points} points from ${row.played} games · expected to finish on about ${Math.round(sim.exp_points)} points`
    : "";
}

function ordinal(n) {
  const suffix = n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th";
  return `${n}${suffix}`;
}

function renderTickers(team, market) {
  const container = document.getElementById("tickers");
  const n = market.checkpoints.length;
  const last = market.checkpoints[n - 1].teams[team];
  const prev = market.checkpoints[Math.max(0, n - 2)].teams[team] ?? last;
  for (const m of Object.values(METRICS)) {
    const box = el("div", "stat ticker");
    const value = el("div", "stat-value", price(last[m.key]));
    if (last[m.key] > 0 || prev[m.key] > 0) value.append(" ", changeBadge(prev[m.key], last[m.key], m.goodIfUp));
    box.append(el("div", "stat-label", m.label), value);
    container.append(box);
  }
}

/** The price chart, its metric tabs, and the biggest moves for the chosen metric. */
function renderChart(team, market, matches) {
  const show = (metricName) => {
    const m = METRICS[metricName];
    document.querySelectorAll("#metric-tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.metric === metricName)));
    const values = series(market, team, m.key);
    const points = market.checkpoints.map((c, i) => ({
      label: c.label === "Start" ? "Start" : c.label.replace("MD ", ""),
      value: values[i],
      tip: `${c.label === "Start" ? "Before the season" : `After ${c.label}`}: ${price(values[i])} ${m.long}`,
    }));
    const chart = document.getElementById("price-chart");
    chanceChart(chart, points, {
      colour: m.colour,
      fallback: () => {
        const width = Math.max(300, chart.clientWidth - 16); // match the box it sits in
        chart.replaceChildren(priceChart(points, { colour: m.colour, width, height: width < 500 ? 200 : 240 }));
      },
    });
    document.getElementById("chart-note").textContent =
      `${m.label}: the ${m.long} after each matchday (x-axis: matchday), from ${market.n_sims.toLocaleString("en-GB")} simulated seasons.`;
    renderMoves(team, market, matches, m);
  };
  document.querySelectorAll("#metric-tabs button").forEach((b) => b.addEventListener("click", () => show(b.dataset.metric)));
  const favourite = market.checkpoints.at(-1).teams[team];
  // Open on the metric that matters most for this team: title contenders, top-4 hopefuls, or relegation
  show(favourite.p_title >= 0.05 ? "title" : favourite.p_relegation >= 0.1 ? "relegation" : "top4");
}

function renderMoves(team, market, matches, m) {
  const list = document.getElementById("moves");
  list.replaceChildren();
  const moves = [];
  for (let i = 1; i < market.checkpoints.length; i++) {
    const [before, after] = [market.checkpoints[i - 1], market.checkpoints[i]];
    const delta = after.teams[team][m.key] - before.teams[team][m.key];
    if (Math.abs(delta) < 0.02) continue; // under 2 points: not worth a headline
    const games = matches.filter((x) => x.status === "played" && (x.home_team === team || x.away_team === team)
      && x.date > before.as_of && x.date <= after.as_of);
    moves.push({ label: after.label, delta, before: before.teams[team][m.key], after: after.teams[team][m.key], games });
  }
  moves.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  if (!moves.length) {
    list.append(el("li", "muted", `No big moves yet: the ${m.label.toLowerCase()} chance hasn't changed by more than 2 points after any matchday.`));
    return;
  }
  for (const move of moves.slice(0, 4)) {
    const item = el("li");
    item.append(changeBadge(move.before, move.after, m.goodIfUp, `after ${move.label}`), el("strong", "", ` ${move.label}`),
      `: ${price(move.before)} → ${price(move.after)}`,
      move.games.length ? ` after they ${move.games.map((g) => resultText(team, g)).join(" and ")}` : " (other results)");
    list.append(item);
  }
}

/** The last five results as players on a rod, each in the winner's shirt (grey for a draw). */
function renderFormRod(team, games) {
  if (!games.length) return;
  const form = document.getElementById("form");
  const opponentOf = (m) => (m.home_team === team ? m.away_team : m.home_team);
  const line = rod(games.map((m) => {
    const outcome = outcomeFor(team, m);
    const [own, theirs] = m.home_team === team ? [m.home_goals, m.away_goals] : [m.away_goals, m.home_goals];
    return {
      men: 1, kit: outcome === "D" ? null : KITS[outcome === "W" ? team : opponentOf(m)] ?? null,
      name: `${outcome} ${own}–${theirs}`, label: opponentOf(m), tip: `${formatDate(m.date)}: ${resultText(team, m)}`,
    };
  }), { cls: "form-rod", aria: `Last ${games.length} results: ${games.map((m) => resultText(team, m)).join(", ")}` });
  line.querySelectorAll(".rod-name").forEach((name, i) => name.classList.add(outcomeFor(team, games[i])));
  form.append(line, el("p", "muted small", "Each player wears the winner's shirt. Grey is a draw. Latest game on the right."));
}

function renderForm(team, matches) {
  const played = matches.filter((m) => m.status === "played" && (m.home_team === team || m.away_team === team))
    .sort((a, b) => a.date.localeCompare(b.date));
  renderFormRod(team, played.slice(-5));
  const results = document.getElementById("results");
  for (const m of [...played].reverse()) {
    const row = el("li");
    const link = el("a", "list-row");
    link.href = matchUrl(m);
    const text = resultText(team, m);
    link.append(el("span", `form-chip small ${outcomeFor(team, m)}`, outcomeFor(team, m)),
      el("span", "list-main", text[0].toUpperCase() + text.slice(1)),
      el("span", "muted small list-side", `MD ${m.matchday} · ${formatDate(m.date)}`));
    row.append(link);
    results.append(row);
  }
  if (!played.length) results.append(el("li", "muted", "No matches played yet."));
}

// ---------- Over or underperforming? ----------

/** Points from one game, from the team's point of view. */
const pointsFrom = (team, m) => ({ W: 3, D: 1, L: 0 })[outcomeFor(team, m)];

/** Points our model expected before kick-off: 3 × chance of winning + 1 × chance of a draw. */
function expectedPoints(team, m) {
  const p = probs(m, MAIN);
  return 3 * (m.home_team === team ? p.home : p.away) + p.draw;
}

/** Season totals for one team: points vs expected points, and goals vs xG (real chances, from the match stats). */
function performance(team, matches, details) {
  const played = matches.filter((m) => m.status === "played" && (m.home_team === team || m.away_team === team) && probs(m, MAIN))
    .sort((a, b) => a.date.localeCompare(b.date));
  const totals = { team, games: played, points: 0, expected: 0, goalsFor: 0, goalsAgainst: 0, xgFor: 0, xgAgainst: 0, xgGames: 0, rows: [] };
  for (const m of played) {
    const home = m.home_team === team;
    totals.points += pointsFrom(team, m);
    totals.expected += expectedPoints(team, m);
    const stats = details[m.match_id]?.stats;
    if (stats?.home_xg != null) { // goals vs xG only where xG is known, so the two compare like for like
      totals.goalsFor += home ? m.home_goals : m.away_goals;
      totals.goalsAgainst += home ? m.away_goals : m.home_goals;
      totals.xgFor += home ? stats.home_xg : stats.away_xg;
      totals.xgAgainst += home ? stats.away_xg : stats.home_xg;
      totals.xgGames += 1;
    }
    const opponent = home ? m.away_team : m.home_team;
    totals.rows.push({
      label: String(m.matchday), actual: totals.points, expected: totals.expected,
      tip: `MD ${m.matchday}, ${home ? "vs" : "at"} ${opponent} (${resultText(team, m)}): ${totals.points} points won, ${totals.expected.toFixed(1)} expected`,
    });
  }
  return totals;
}

const signed = (x, digits = 1) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(digits)}`;

/** The headline sentence: how far ahead or behind, and where that ranks in the league. */
function luckVerdict(me, all) {
  const gap = me.points - me.expected;
  const rank = [...all].sort((a, b) => (b.points - b.expected) - (a.points - a.expected)).findIndex((t) => t.team === me.team) + 1;
  if (Math.abs(gap) < 1.5) {
    return `${me.team} have about the points our predictions expected (${me.points}, against ${me.expected.toFixed(1)}): results match how good we think they are.`;
  }
  const where = gap > 0
    ? (rank <= 3 ? `, the ${rank === 1 ? "biggest" : `${ordinal(rank)} biggest`} overperformance in Serie A` : "")
    : (rank >= all.length - 2 ? `, the ${rank === all.length ? "biggest" : `${ordinal(all.length - rank + 1)} biggest`} underperformance in Serie A` : "");
  return gap > 0
    ? `${me.team} have ${Math.abs(gap).toFixed(1)} more points than our pre-match predictions expected${where}. Either they're better than we think, or results have gone their way.`
    : `${me.team} have ${Math.abs(gap).toFixed(1)} fewer points than our pre-match predictions expected${where}. Either they're weaker than we think, or results haven't gone their way.`;
}

/** What the xG says: are they finishing their chances, and is their goalkeeper stopping more than expected? */
function xgVerdict(me) {
  if (!me.xgGames) return "";
  const finishing = me.goalsFor - me.xgFor;
  const defending = me.xgAgainst - me.goalsAgainst; // positive = conceded fewer than the chances were worth
  const part = (x, good, bad) => (Math.abs(x) < 2 ? null : x > 0 ? good(Math.abs(x)) : bad(Math.abs(x)));
  const bits = [
    part(finishing, (d) => `scored ${d.toFixed(1)} more goals than their chances were worth`, (d) => `scored ${d.toFixed(1)} fewer goals than their chances were worth`),
    part(defending, (d) => `conceded ${d.toFixed(1)} fewer than the chances against them`, (d) => `conceded ${d.toFixed(1)} more than the chances against them`),
  ].filter(Boolean);
  if (!bits.length) return "Goals scored and conceded are close to what their chances were worth (xG), so the finishing isn't unusually hot or cold.";
  return `By xG, the quality of chances, they've ${bits.join(" and ")}. That kind of gap tends to even out over a season.`;
}

function renderLuck(team, matches, details, teams) {
  const all = teams.map((t) => performance(t, matches, details));
  const me = all.find((t) => t.team === team);
  const section = document.getElementById("luck");
  if (!me.games.length) {
    section.replaceChildren(el("p", "muted", "No matches played yet."));
    return null;
  }
  const strip = el("div", "stats strip");
  const box = (label, value, detail, good) => {
    const b = el("div", "stat");
    const v = el("div", "stat-value", value);
    v.append(" ", el("span", `perf-gap ${good == null ? "" : good ? "good" : "bad"}`, detail));
    b.append(el("div", "stat-label", label), v);
    return b;
  };
  const gap = me.points - me.expected;
  strip.append(box("Points · expected " + me.expected.toFixed(1), String(me.points), signed(gap), Math.abs(gap) < 1.5 ? null : gap > 0));
  if (me.xgGames) {
    const f = me.goalsFor - me.xgFor, a = me.goalsAgainst - me.xgAgainst;
    strip.append(
      box("Goals scored · xG " + me.xgFor.toFixed(1), String(me.goalsFor), signed(f), Math.abs(f) < 2 ? null : f > 0),
      box("Goals conceded · xG " + me.xgAgainst.toFixed(1), String(me.goalsAgainst), signed(a), Math.abs(a) < 2 ? null : a < 0),
    );
  }
  const chart = el("div", "chart-card");
  const legend = el("div", "points-legend small muted");
  legend.append(el("span", "key actual", "Points won"), el("span", "key expected", "Points we expected"));
  section.replaceChildren(el("p", "perf-verdict", luckVerdict(me, all)), strip, chart, legend, el("p", "muted small", xgVerdict(me)));
  pointsEChart(chart, me.rows, {
    fallback: () => {
      const width = Math.max(300, chart.clientWidth - 16);
      chart.replaceChildren(pointsChart(me.rows, { width, height: width < 500 ? 190 : 220 }));
    },
  });
  return { me, all };
}

/** The Share button in the header: the team's season chances and how its results compare with expectations. */
function renderShare(team, table, sim, getLuck) {
  const row = table.find((t) => t.team === team);
  const content = () => {
    const luck = getLuck();
    const tiles = [
      { label: "Title", big: percent(sim.p_title), small: "chance of winning the league" },
      { label: "Top 4", big: percent(sim.p_top4), small: "chance of the Champions League" },
      { label: "Relegation", big: percent(sim.p_relegation), small: "chance of going down" },
    ];
    let verdict = null;
    if (luck) {
      const gap = luck.me.points - luck.me.expected;
      tiles.push({ label: "Points vs expected", big: signed(gap), small: `${luck.me.points} won, ${luck.me.expected.toFixed(1)} expected` });
      verdict = { title: gap > 1.5 ? "Overperforming" : gap < -1.5 ? "Underperforming" : "As expected", text: luckVerdict(luck.me, luck.all).split(". ")[0] + "." };
    }
    return { tiles, verdict };
  };
  const wrap = el("div", "hero-actions");
  wrap.append(shareButton(() => ({
    title: team,
    filename: `calciometrics-${team.toLowerCase().replace(/\W+/g, "-")}.png`,
    url: location.href,
    text: `${team}'s season so far, by the numbers.`,
    draw: () => drawTeamImage({
      team,
      summary: row ? `${ordinal(row.position)} in Serie A · ${row.points} points from ${row.played} games` : "",
      ...content(),
    }),
  })));
  document.getElementById("team-summary").after(wrap);
}

function renderRatings(team, ratings) {
  const rank = (key, lowerIsBetter = false) => {
    const sorted = [...ratings.teams].sort((a, b) => (lowerIsBetter ? a[key] - b[key] : b[key] - a[key]));
    return sorted.findIndex((t) => t.team === team) + 1;
  };
  const me = ratings.teams.find((t) => t.team === team);
  const container = document.getElementById("ratings");
  for (const [label, value, place, hint] of [
    ["Elo rating", me.elo, rank("elo"), "one number for overall strength"],
    ["Attack", me.attack.toFixed(2), rank("attack"), "goals scored vs an average team"],
    ["Defence", me.defence.toFixed(2), rank("defence", true), "goals conceded vs average (lower is better)"],
  ]) {
    const box = el("div", "stat");
    box.append(el("div", "stat-value", value), el("div", "stat-label", `${label} · ${ordinal(place)} in Serie A`), el("div", "stat-label small", hint));
    container.append(box);
  }
}

function renderNext(team, matches) {
  const next = matches.filter((m) => m.status === "upcoming" && (m.home_team === team || m.away_team === team)).slice(0, 5);
  const list = document.getElementById("next");
  if (!next.length) list.append(el("li", "muted", "No matches left this season."));
  for (const m of next) {
    const home = m.home_team === team;
    const opponent = home ? m.away_team : m.home_team;
    const row = el("li");
    const link = el("a", "list-row");
    link.href = matchUrl(m);
    const who = el("span", "list-main next-opponent");
    who.append(home ? "vs " : "at ", kitBadge(opponent), opponent);
    link.append(who, el("span", "muted small list-side", `MD ${m.matchday} · ${formatDate(m.date)}`));
    // Our chances from this team's point of view, so the colours always mean the same thing
    const p = probs(m, MAIN);
    if (p) {
      const chances = el("span", "wdl");
      for (const [label, value, cls] of [["W", home ? p.home : p.away, "W"], ["D", p.draw, "D"], ["L", home ? p.away : p.home, "L"]]) {
        const item = el("span", `wdl-item ${cls}`);
        item.append(el("span", "wdl-label", label), percent(value));
        chances.append(item);
      }
      chances.title = `Our prediction for ${team}: win ${percent(home ? p.home : p.away)}, draw ${percent(p.draw)}, lose ${percent(home ? p.away : p.home)}`;
      link.append(chances);
    }
    row.append(link);
    list.append(row);
  }
}

/** The Teams page: every club in league order, with how far it is ahead of or behind the points we expected. */
function renderTeamList(teams, table, matches, details) {
  const main = document.querySelector("main");
  const perf = Object.fromEntries(teams.map((t) => [t, performance(t, matches, details)]));
  const list = el("ul", "list-card team-index");
  const order = table.length ? table.map((r) => r.team) : [...teams].sort();
  for (const team of order) {
    const row = table.find((r) => r.team === team);
    const p = perf[team];
    const gap = p.points - p.expected;
    const item = el("li");
    const link = el("a", "list-row");
    link.href = `team.html?team=${encodeURIComponent(team)}`;
    const name = el("span", "list-main team-index-name");
    name.append(el("span", "team-index-pos muted", row ? String(row.position) : ""), kitBadge(team), team);
    const side = el("span", "list-side team-index-side");
    if (row) side.append(el("span", "muted small", `${row.points} pts`));
    if (p.games.length) {
      const badge = el("span", `perf-gap ${Math.abs(gap) < 1.5 ? "" : gap > 0 ? "good" : "bad"}`, signed(gap));
      badge.dataset.tip = `${p.points} points won, ${p.expected.toFixed(1)} expected from our pre-match predictions`;
      side.append(badge);
    }
    link.append(name, side);
    item.append(link);
    list.append(item);
  }
  main.replaceChildren(
    el("h2", "first", "Every club"),
    el("p", "muted small", "In league order. The number on the right is how many points each team has won above (+) or below (−) what our predictions expected before each game. Tap a team for its full page."),
    list,
  );
}

async function main() {
  enableTooltips();
  // Every match's stats: a big file, only needed further down, so the page doesn't wait for it
  const loadingDetails = loadData("match_details", { background: true });
  loadingDetails.catch(() => {}); // a problem is reported below, where it is used
  try {
    const [summary, matches, market, sim, ratings, table] = await Promise.all([
      loadData("summary"), loadData("matches"), loadData("market"), loadData("simulation"), loadData("ratings"), loadData("table"),
    ]);
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    const team = new URLSearchParams(location.search).get("team");
    const teams = sim.teams.map((t) => t.team);
    if (!teams.includes(team)) {
      document.getElementById("team-name").textContent = "Teams";
      document.getElementById("team-summary").textContent =
        `Every club in Serie A ${summary.season}: its chances through the season, its form, and whether its results match its performances.`;
      renderTeamList(teams, table, matches, await loadingDetails);
      return;
    }
    renderHeader(team, table, sim.teams.find((t) => t.team === team));
    renderTickers(team, market);
    renderChart(team, market, matches);
    renderForm(team, matches);
    let luck = null;
    renderShare(team, table, sim.teams.find((t) => t.team === team), () => luck);
    renderRatings(team, ratings);
    renderNext(team, matches);
    luck = renderLuck(team, matches, await loadingDetails, teams);
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

main();
