// Market page: every team's chances, tracked like share prices after each matchday.
import { loadData, el, formatDate, enableTooltips, showError } from "./common.js";
import { METRICS, price, changeBadge, series, teamLink } from "./stocks.js";
import { sparkline } from "./chart.js";
import { raceChart } from "./echart.js";
import { teamColour } from "./teams.js";

let market;

function renderMovers(metric) {
  const m = METRICS[metric];
  const container = document.getElementById("movers");
  container.replaceChildren();
  const n = market.checkpoints.length;
  if (n < 2) return;
  const [prev, last] = [market.checkpoints[n - 2], market.checkpoints[n - 1]];
  const deltas = Object.keys(last.teams).map((team) => [team, last.teams[team][m.key] - (prev.teams[team]?.[m.key] ?? 0)]);
  const up = deltas.reduce((a, b) => (b[1] > a[1] ? b : a));
  const down = deltas.reduce((a, b) => (b[1] < a[1] ? b : a));
  for (const [kicker, [team, delta]] of [["Biggest riser", up], ["Biggest faller", down]]) {
    if (Math.round(delta * 100) === 0) continue;
    const card = el("a", "point mover");
    card.href = `team.html?team=${encodeURIComponent(team)}`;
    const headline = el("div", "point-headline");
    headline.append(team, " ", changeBadge(prev.teams[team]?.[m.key] ?? 0, last.teams[team][m.key], m.goodIfUp));
    card.append(el("div", "point-kicker", `${kicker} · ${m.label}`), headline,
      el("div", "point-detail", `${price(prev.teams[team]?.[m.key] ?? 0)} → ${price(last.teams[team][m.key])} since ${prev.label === "Start" ? "the start of the season" : `after ${prev.label}`}`));
    container.append(card);
  }
}

function renderBoard(metric) {
  const m = METRICS[metric];
  const n = market.checkpoints.length;
  const last = market.checkpoints[n - 1];
  const prev = market.checkpoints[Math.max(0, n - 2)];
  const teams = Object.keys(last.teams).sort((a, b) => last.teams[b][m.key] - last.teams[a][m.key]);

  document.getElementById("price-head").textContent = m.label;
  const body = document.getElementById("board-body");
  body.replaceChildren();
  teams.forEach((team, i) => {
    const row = el("tr");
    const name = el("td", "team");
    name.append(teamLink(team));
    const trend = el("td", "trend");
    trend.append(sparkline(series(market, team, m.key), { colour: m.colour }));
    const change = el("td", "");
    change.append(changeBadge(prev.teams[team]?.[m.key] ?? 0, last.teams[team][m.key], m.goodIfUp));
    row.append(el("td", "pos", i + 1), name, el("td", "pts", price(last.teams[team][m.key])), change, trend);
    body.append(row);
  });
  document.getElementById("board-note").textContent =
    `${m.label}: the ${m.long}, from ${market.n_sims.toLocaleString("en-GB")} simulated seasons after each matchday. ` +
    `Change: how many percentage points the chance moved since ${prev.label === "Start" ? "the start of the season" : `after ${prev.label}`} (e.g. 20% to 26% is +6%). ` +
    `Latest results: ${formatDate(last.as_of)}.`;
}

/** The race: the five teams with the best (or, for relegation, the biggest) chance now, over the season. */
function renderRace(metric) {
  const m = METRICS[metric];
  const last = market.checkpoints.at(-1);
  const leaders = Object.keys(last.teams).sort((a, b) => last.teams[b][m.key] - last.teams[a][m.key]).slice(0, 5);
  const labels = market.checkpoints.map((c) => (c.label === "Start" ? "Start" : c.label.replace("MD ", "")));
  const teams = leaders.map((team) => ({ team, colour: teamColour(team), values: series(market, team, m.key) }));
  const tip = (i) => {
    const c = market.checkpoints[i];
    const rows = [...teams].sort((a, b) => b.values[i] - a.values[i]).map((x) => `${x.team} ${price(x.values[i])}`);
    return `<strong>${c.label === "Start" ? "Before the season" : `After ${c.label}`}</strong><br>${rows.join("<br>")}`;
  };
  document.getElementById("race-title").textContent =
    { title: "The title race", top4: "The race for the top 4", relegation: "The fight to stay up" }[metric];
  document.getElementById("race-note").textContent =
    `The five teams with the highest ${m.long} now, after every matchday of the season.` +
    (metric === "relegation" ? " Higher is worse news." : "");
  raceChart(document.getElementById("race-chart"), labels, teams, {
    tip, label: teams.map((x) => `${x.team}: ${price(x.values.at(-1))}`).join(", "),
  });
}

function setUpMetricTabs(onChange) {
  const buttons = [...document.querySelectorAll("#metric-tabs button")];
  const show = (metric) => {
    buttons.forEach((b) => b.setAttribute("aria-selected", String(b.dataset.metric === metric)));
    history.replaceState(null, "", metric === "title" ? location.pathname + location.search : `#${metric}`);
    onChange(metric);
  };
  buttons.forEach((b) => b.addEventListener("click", () => show(b.dataset.metric)));
  const fromUrl = location.hash.slice(1);
  show(METRICS[fromUrl] ? fromUrl : "title");
}

async function main() {
  enableTooltips();
  try {
    const [summary, prices] = await Promise.all([loadData("summary"), loadData("market")]);
    market = prices;
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    setUpMetricTabs((metric) => {
      renderMovers(metric);
      renderRace(metric);
      renderBoard(metric);
    });
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

main();
