// Table page: the standings now (data/table.json), the predicted final table from
// 10,000 simulated seasons (data/simulation.json) with our August prediction locked in beside it
// and its track record (data/market.json, data/table_backtest.json), and the What if? simulator (js/whatif.js).
import { loadData, el, formatDate, showError } from "./common.js";
import { teamLink } from "./stocks.js";
import { finishMap } from "./echart.js";

/** Zone for a league position (Serie A: top 4 Champions League, 5-6 Europe, bottom 3 relegated). */
function zone(position, teams) {
  if (position <= 4) return "zone-cl";
  if (position <= 6) return "zone-europe";
  if (position > teams - 3) return "zone-releg";
  return "";
}

/** "34%", "<1%" for tiny chances, ">99%" for near-certain ones, "–" for never in 10,000 seasons. */
function chance(p) {
  if (p === 0) return "–";
  if (p < 0.005) return "<1%";
  if (p > 0.995) return ">99%";
  return `${Math.round(p * 100)}%`;
}

/** A table cell shaded by probability: `kind` is "good" (title, top 4, Europe) or "bad" (relegation). */
function chanceCell(p, kind, extraClass = "") {
  const cell = el("td", `chance ${kind} ${extraClass}`, chance(p));
  cell.style.setProperty("--strength", `${Math.round(p * 100)}%`);
  if (p > 0.55) cell.classList.add("strong"); // dark shade: switch text colour for contrast
  return cell;
}

/** The position, on a small tile tinted by its zone (blue Champions League, orange Europe, red relegation). */
function posCell(position) {
  const cell = el("td", "pos");
  cell.append(el("span", "pos-n", position));
  return cell;
}

function teamCell(team) {
  const cell = el("td", "team");
  cell.append(teamLink(team)); // links to the team's page
  return cell;
}

function renderNow(table) {
  const body = document.getElementById("table-body");
  for (const team of table) {
    const goalDiff = team.goal_diff > 0 ? `+${team.goal_diff}` : String(team.goal_diff);
    const row = el("tr", zone(team.position, table.length));
    row.append(
      posCell(team.position), teamCell(team.team),
      el("td", "", team.played), el("td", "", team.won), el("td", "", team.drawn), el("td", "", team.lost),
      el("td", "hide-narrow", team.goals_for), el("td", "hide-narrow", team.goals_against),
      el("td", "", goalDiff), el("td", "pts", team.points),
    );
    body.append(row);
  }
}

/** Our predicted order before the season started: the first checkpoint of the market, by expected points. */
function augustOrder(market) {
  const start = market.checkpoints.find((c) => c.matchday === 0) ?? market.checkpoints[0];
  return Object.entries(start.teams).sort((a, b) => b[1].exp_points - a[1].exp_points).map(([team]) => team);
}

/** Where we predicted the team before the season, and how many places it has moved since ("9 ▲6"). */
function augustCell(team, now, august) {
  const then = august.indexOf(team) + 1;
  const cell = el("td", "aug", then || "–");
  if (then && then !== now) {
    const places = Math.abs(then - now);
    const up = then > now; // predicted higher now than at the start
    cell.append(el("span", `aug-move ${up ? "up" : "down"}`, `${up ? "▲" : "▼"}${places}`));
    cell.title = `Predicted ${ordinal(then)} at the start of the season, ${ordinal(now)} now ` +
      `(${places} place${places === 1 ? "" : "s"} ${up ? "higher" : "lower"})`;
  }
  return cell;
}

function renderPredicted(sim, august) {
  document.getElementById("sim-intro").textContent =
    `We played out the remaining ${sim.remaining_matches} matches ${sim.n_sims.toLocaleString("en-GB")} times, ` +
    "drawing each score from our prediction for that match. These are the shares of simulated seasons in which " +
    "each team won the league, made the top 4, qualified for Europe or went down.";
  const body = document.getElementById("sim-body");
  sim.teams.forEach((team, i) => {
    const row = el("tr", zone(i + 1, sim.teams.length));
    row.append(
      posCell(i + 1), teamCell(team.team), augustCell(team.team, i + 1, august),
      el("td", "hide-narrow muted", team.points), el("td", "pts", Math.round(team.exp_points)),
      chanceCell(team.p_title, "good"), chanceCell(team.p_top4, "good"),
      chanceCell(team.p_europe, "good", "hide-narrow"), chanceCell(team.p_relegation, "bad"),
    );
    body.append(row);
  });
  const zoneName = (position) => zone(position, sim.teams.length).replace("zone-", "");
  finishMap(document.getElementById("finish-map"), sim.teams, { seasons: sim.n_sims, zone: zoneName });
  document.getElementById("sim-note").textContent =
    "Ordered by expected final points. \"Pts\" is the average final total across all simulated seasons. Each " +
    "simulated season, every team is randomly a little stronger or weaker than its current rating, because form, " +
    "injuries and transfers change teams (how much was tuned on past seasons). Ties on points follow Serie A's " +
    "rules (head-to-head first); a tie for first place or across the relegation line would be a play-off, which we " +
    "count as a coin toss.";
}

// ---------- Can you trust this table? ----------

const list = (teams) => teams.length > 1 ? `${teams.slice(0, -1).join(", ")} and ${teams.at(-1)}` : teams[0];

/** This season: our August calls, and how they look against the table today. */
function renderSeasonCheck(august, table) {
  const nowOrder = table.map((t) => t.team);
  const top = august.slice(0, 4);
  const bottom = august.slice(-3);
  const topNow = top.filter((t) => nowOrder.indexOf(t) < 4);
  const bottomNow = bottom.filter((t) => nowOrder.indexOf(t) >= nowOrder.length - 3);
  const played = table[0]?.played ?? 0;
  const box = document.getElementById("track-season");
  box.replaceChildren(
    el("p", "", `Before the season started, we picked ${august[0]} as champions, ${list(top)} for the top 4 and ` +
      `${list(bottom)} to go down. That prediction is locked in (the "Start" column above) and we'll score it in May.`),
    el("p", "", `So far, after ${played} games: ${topNow.length} of our 4 ${topNow.length === 1 ? "is" : "are"} in the top 4 ` +
      `and ${bottomNow.length} of our 3 ${bottomNow.length === 1 ? "is" : "are"} in the bottom 3, ` +
      `and ${august[0]} ${nowOrder[0] === august[0] ? "are top of the table" : `are ${ordinal(nowOrder.indexOf(august[0]) + 1)} in the table`}.`),
  );
}

function ordinal(n) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** Past seasons: our predicted tables at four moments against how the seasons ended, and the simple guess. */
function renderTrackRecord(bt) {
  document.getElementById("track-intro").textContent =
    `We went back to ${bt.n_seasons} past seasons (${bt.seasons}) and, at four moments in each, predicted the final ` +
    "table using only what was known then. Below each of our numbers is the obvious guess for comparison: last " +
    "season's table at the start, the table as it stood later on.";
  const body = document.getElementById("track-body");
  for (const m of bt.moments) {
    const row = el("tr");
    const cell = (label, ours, guess, text, lowerIsBetter = false) => {
      const td = el("td", "track-cell");
      td.dataset.label = label; // shown on phones, where the table becomes cards
      const better = lowerIsBetter ? ours < guess : ours > guess;
      td.append(el("strong", better ? "good" : "", text(ours)), el("span", "muted small", `guess ${text(guess)}`));
      return td;
    };
    row.append(
      el("td", "track-moment", m.moment),
      cell("Champion", m.ours.champion, m.guess.champion, (x) => `${x} of ${bt.n_seasons}`),
      cell("Top 4", m.ours.top4, m.guess.top4, (x) => `${x.toFixed(1)} of 4`),
      cell("Down", m.ours.relegated, m.guess.relegated, (x) => `${x.toFixed(1)} of 3`),
      cell("Places off", m.ours.position_error, m.guess.position_error, (x) => x.toFixed(1), true),
    );
    body.append(row);
  }
  document.getElementById("track-note").textContent =
    "Champion: seasons in which the team we put first won the league. Top 4 and Down: on average, " +
    "how many of the teams we put there finished there. Places off: on average, how far each team finished from " +
    "where we put it (lower is better). Green: better than the simple guess.";
}

/** The Now / Predicted / What if? tabs. The choice is kept in the page address (#predicted, #whatif). */
function setUpTabs(onFirstOpen) {
  const names = ["now", "predicted", "whatif"];
  const opened = new Set();
  const show = (name) => {
    for (const key of names) {
      document.getElementById(`tab-${key}`).setAttribute("aria-selected", String(key === name));
      document.getElementById(`view-${key}`).hidden = key !== name;
    }
    history.replaceState(null, "", name === "now" ? location.pathname + location.search : `#${name}`);
    if (!opened.has(name)) {
      opened.add(name);
      onFirstOpen(name);
    }
  };
  for (const key of names) document.getElementById(`tab-${key}`).addEventListener("click", () => show(key));
  const fromUrl = location.hash.slice(1);
  show(names.includes(fromUrl) ? fromUrl : "now");
}

async function main() {
  try {
    const [summary, table, sim, market, backtest] = await Promise.all([
      loadData("summary"), loadData("table"), loadData("simulation"), loadData("market"), loadData("table_backtest"),
    ]);
    document.getElementById("season").textContent = summary.season;
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    renderNow(table);
    const august = augustOrder(market);
    renderPredicted(sim, august);
    renderSeasonCheck(august, table);
    renderTrackRecord(backtest);
    setUpTabs(async (name) => {
      if (name !== "whatif") return;
      // The simulator's code and match data are only loaded when someone opens the tab
      const [{ setUpWhatIf }, matches] = await Promise.all([import("./whatif.js"), loadData("matches")]);
      setUpWhatIf({ matches, table, simulation: sim });
    });
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

main();
