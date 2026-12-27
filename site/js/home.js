// Matches page: talking points, then one matchday at a time with our prediction for each match.
import { loadData, formatDate, percent, el, probs, enableTooltips, showError } from "./common.js";
import { RESULT_TO_OUTCOME, chanceText, favourite, groupByDate, matchdayStatus, matchUrl, outlook, scoreMatrix } from "./match.js";
import { setUpStrip } from "./strip.js";
import { chanceRod, manOf, rod, shareOut } from "./men.js";
import { KITS, teamColour } from "./teams.js";
import { matchOfTheWeek, whyItMatters } from "./story.js";

// Our prediction comes from the goals model (Dixon-Coles), our most accurate model.
// The bookmakers and Elo are on the Data lab page.
const MAIN = "dc";

let allMatches = [];

async function main() {
  enableTooltips();
  try {
    // Load both files at the same time rather than one after another
    const [summary, matches, simulation, market] = await Promise.all([
      loadData("summary"), loadData("matches"), loadData("simulation"), loadData("market"),
    ]);
    allMatches = matches;
    document.getElementById("season").textContent = summary.season;
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    renderSpotlight(matches, simulation, market, summary.current_matchday);
    renderTalkingPoints(matches, simulation);
    setUpStrip({ matches, total: summary.matchdays, next: summary.current_matchday, onShow: renderMatchday });
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

// ---------- Small helpers about one match ----------

// ---------- Match of the week: the biggest game of the matchday, in the hero ----------

/**
 * Everyone's chances as they stood before `matchday` started (the Market's checkpoint after the
 * previous matchday), so the pick is made once and stays put while the matchday is played.
 */
function chancesBefore(matchday, market, simulation) {
  const before = market?.checkpoints?.find((c) => c.label !== "Now" && c.matchday === matchday - 1);
  const list = before ? Object.entries(before.teams).map(([team, t]) => ({ team, ...t })) : simulation.teams;
  return Object.fromEntries(list.map((t) => [t.team, t]));
}

function renderSpotlight(matches, simulation, market, currentMatchday) {
  const upcoming = matches.filter((m) => m.status === "upcoming" && probs(m, MAIN));
  if (!upcoming.length) return; // season over: no spotlight
  const matchday = currentMatchday ?? Math.min(...upcoming.map((m) => m.matchday));
  const teams = chancesBefore(matchday, market, simulation);
  // Chosen from the whole matchday, played games included, so it doesn't change after kick-off
  const match = matchOfTheWeek(matches.filter((m) => m.matchday === matchday), teams);
  if (!match) return;
  const p = probs(match, MAIN);
  const played = match.status === "played";
  const happened = played ? RESULT_TO_OUTCOME[match.result] : null;

  // The whole banner is washed in the two clubs' colours, home from the left and away from the right
  const card = el("article", "motw");
  const hero = document.querySelector(".hero");
  hero.classList.add("motw-hero");
  hero.style.setProperty("--home-c", teamColour(match.home_team) ?? "#d9d9d9");
  hero.style.setProperty("--away-c", teamColour(match.away_team) ?? "#d9d9d9");

  const top = el("div", "motw-top");
  top.append(el("span", "motw-tag", "Match of the week"),
    el("span", "", `Matchday ${match.matchday} · ${formatDate(match.date)}${played ? " · Full time" : match.time ? ` · ${match.time}` : ""}`));

  const side = (team, chance, cls) => {
    const box = el("div", `motw-side ${cls}${happened === cls ? " won" : ""}`);
    box.append(el("span", "motw-name", team), el("span", "motw-pct", percent(chance)), el("span", "motw-label", "to win"));
    return box;
  };
  const draw = el("div", "motw-side draw");
  if (played) {
    // After full time the score takes the middle; our draw chance moves underneath it
    draw.classList.add("final");
    draw.append(el("span", "motw-score", `${match.home_goals}–${match.away_goals}`),
      el("span", "motw-label", `${happened === "draw" ? "✓ " : ""}draw ${percent(p.draw)}`));
  } else {
    draw.append(el("span", "motw-pct", percent(p.draw)), el("span", "motw-label", "draw"));
  }
  const row = el("div", "motw-teams");
  row.append(side(match.home_team, p.home, "home"), draw, side(match.away_team, p.away, "away"));

  const why = el("p", "motw-why", played ? verdict(match, p, happened) : whyItMatters(match, teams));
  const more = el("a", "motw-link", "Full match page");
  more.href = matchUrl(match);
  const stage = el("div", "motw-stage");
  const players = chanceRod(p, match, happened, { cls: "big bleed" });
  players.addEventListener("click", () => spin(players));
  card.append(top, stage, row, players, why, playItOut(match, stage, more));
  document.getElementById("spotlight").append(card);
}

/**
 * "Play the match": draws one score from our chances of every score and acts it out on the
 * calcio balilla table, keeping count, so 32% is something you can watch happen (about one in three).
 * The 3D table is only downloaded when someone presses Play, so it costs everyone else nothing;
 * the buttons and the count work without it, for browsers that can't show 3D.
 */
function playItOut(match, stage, more) {
  const box = el("div", "motw-play");
  if (match.status === "played" || match.dc_xg_home == null) { stage.remove(); box.append(more); return box; }
  const scores = scoreMatrix(match.dc_xg_home, match.dc_xg_away, match.dc_rho ?? 0)
    .flatMap((row, h) => row.map((p, a) => ({ h, a, p })));
  const draw = () => {
    let r = Math.random();
    return scores.find((s) => (r -= s.p) < 0) ?? scores[0];
  };
  const count = { home: 0, draw: 0, away: 0 };
  const add = ({ h, a }) => { count[h > a ? "home" : h < a ? "away" : "draw"]++; };

  const one = el("button", "play-button", "Play the match");
  const many = el("button", "play-more", "Play 100 more");
  one.type = many.type = "button";
  many.hidden = true;
  const actions = el("div", "play-actions");
  actions.append(one, many, more);
  const result = el("p", "play-result", "One possible result, drawn from our chances of every score.");
  result.setAttribute("aria-live", "polite");
  box.append(actions, result);

  let table = null;
  const say = (h, a) => { result.replaceChildren(el("span", "", match.home_team), el("strong", "play-score", `${h}–${a}`), el("span", "", match.away_team)); };
  const tally = () => {
    const n = count.home + count.draw + count.away;
    const share = (k) => (n >= 20 ? percent(count[k] / n) : count[k]);
    result.append(el("span", "play-tally", `${n} played: ${match.home_team} ${share("home")}, draw ${share("draw")}, ${match.away_team} ${share("away")}`));
  };
  one.addEventListener("click", async () => {
    one.disabled = many.disabled = true;
    const s = draw();
    try {
      await open();
      say(0, 0);
      await table?.play(s.h, s.a, say);
    } finally {
      say(s.h, s.a);
      add(s);
      tally();
      one.textContent = "Play again";
      one.disabled = many.disabled = many.hidden = false;
    }
  });
  many.addEventListener("click", () => {
    for (let i = 0; i < 100; i++) add(draw());
    result.replaceChildren(); // the count only: the table still shows the last match played out
    tally();
  });

  // Start fetching the table as soon as someone reaches for the button, so it is there sooner
  const fetchTable = () => import("./balilla.js").then((m) => m.preload()).catch(() => {});
  one.addEventListener("pointerenter", fetchTable, { once: true });
  one.addEventListener("focus", fetchTable, { once: true });
  const open = async () => {
    if (table || !stage.isConnected) return;
    stage.classList.add("open"); // takes its full height at once
    result.textContent = "Setting up the table…";
    try {
      table = await (await import("./balilla.js")).createTable(stage, match.home_team, match.away_team);
    } catch {
      stage.remove(); // no 3D here: carry on in text
    }
  };
  return box;
}

/** One line after full time: how our prediction did. */
function verdict(match, p, happened) {
  const fav = ["home", "draw", "away"].reduce((a, b) => (p[b] > p[a] ? b : a));
  const name = (o) => (o === "home" ? match.home_team : o === "away" ? match.away_team : "a draw");
  const what = happened === "draw" ? "A draw" : `${name(happened)} won`;
  if (happened === fav) return `${what}, the result we thought most likely (${percent(p[happened])}).`;
  if (p[happened] < 0.25) return `${what}: an upset. We gave it ${percent(p[happened])}.`;
  return `${what}. We gave it ${percent(p[happened])}; we had ${name(fav)} as the most likely result.`;
}

/** Give the rod a flick, as you can't help doing. */
function spin(players) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const m of players.querySelectorAll(".man")) m.animate({ transform: ["rotateX(0)", "rotateX(720deg)"] }, { duration: 700, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
}

// ---------- Talking points: headlines worked out from the results ----------

/** Each team's results so far, oldest first: { team: { results: ["W", "D", ...], gf, ga } }. */
function teamRecords(played) {
  const records = {};
  const add = (team, gf, ga) => {
    records[team] ??= { team, results: [], gf: 0, ga: 0 };
    records[team].results.push(gf > ga ? "W" : gf === ga ? "D" : "L");
    records[team].gf += gf;
    records[team].ga += ga;
  };
  for (const m of [...played].sort((a, b) => a.date.localeCompare(b.date))) {
    add(m.home_team, m.home_goals, m.away_goals);
    add(m.away_team, m.away_goals, m.home_goals);
  }
  return Object.values(records);
}

/** How many of the most recent results in a row pass `test`. */
function currentRun(results, test) {
  let n = 0;
  for (let i = results.length - 1; i >= 0 && test(results[i]); i--) n++;
  return n;
}

/** "1 win", "3 wins". */
function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** The item with the highest score (ties go to the first). */
function best(items, score) {
  return items.reduce((a, b) => (score(b) > score(a) ? b : a));
}

function renderTalkingPoints(matches, simulation) {
  const played = matches.filter((m) => m.status === "played");
  const section = document.getElementById("talking-points");
  if (!played.length) return;

  const points = [];
  const records = teamRecords(played);
  const wins = (r) => r.results.filter((x) => x === "W").length;

  // Biggest shock: the result our prediction rated least likely
  const withPrediction = played.filter((m) => probs(m, MAIN));
  if (withPrediction.length) {
    const chanceOf = (m) => probs(m, MAIN)[RESULT_TO_OUTCOME[m.result]];
    const shock = best(withPrediction, (m) => -chanceOf(m));
    const text = chanceText(shock, RESULT_TO_OUTCOME[shock.result], chanceOf(shock));
    const side = shock.result === "D" ? [shock.home_team, shock.away_team] : [shock.result === "H" ? shock.home_team : shock.away_team];
    points.push([side, `${shock.home_team} ${shock.home_goals}–${shock.away_goals} ${shock.away_team} was the biggest shock`,
      `${text[0].toUpperCase()}${text.slice(1)}.`, "upsets.html"]);
  }

  // In form: longest current unbeaten run (then most wins in that run, then goal difference)
  const unbeaten = (r) => currentRun(r.results, (x) => x !== "L");
  const winsInRun = (r) => r.results.slice(-unbeaten(r)).filter((x) => x === "W").length;
  const hot = best(records, (r) => unbeaten(r) * 1000 + winsInRun(r) * 10 + (r.gf - r.ga) / 100);
  if (unbeaten(hot) >= 2) {
    const run = unbeaten(hot);
    const w = winsInRun(hot);
    const since = run === hot.results.length ? ", every game so far" : "";
    points.push([[hot.team], w === run ? `${hot.team} have won ${run} in a row` : `${hot.team} are unbeaten in ${run}`,
      w === run ? `The best run in Serie A${since}.` : `${plural(w, "win")} and ${plural(run - w, "draw")}${since}.`]);
  }

  // Struggling: longest current run without a win
  const winless = (r) => currentRun(r.results, (x) => x !== "W");
  const cold = best(records, (r) => winless(r) * 1000 + currentRun(r.results, (x) => x === "L") * 10 - (r.gf - r.ga) / 100);
  if (winless(cold) >= 2) {
    const lossRun = currentRun(cold.results, (x) => x === "L");
    points.push([[cold.team], lossRun === winless(cold) ? `${cold.team} have lost ${lossRun} in a row` : `${cold.team} haven't won in ${winless(cold)}`,
      `${plural(wins(cold), "win")} in ${plural(cold.results.length, "game")} this season.`]);
  }

  // Goals: the most prolific attack
  const scorers = best(records, (r) => r.gf * 100 - r.results.length);
  const joint = records.filter((r) => r.gf === scorers.gf).length > 1;
  points.push([[scorers.team], `${scorers.team} have scored ${scorers.gf} goals`,
    `${joint ? "Joint most" : "The most"} in Serie A, ${(scorers.gf / scorers.results.length).toFixed(1)} a game.`]);

  section.append(el("h2", "", "The story so far"));
  const story = el("div", "story");
  // The lead: the title race as ten seasons on a rod, from the season simulation
  if (simulation.remaining_matches > 0) {
    story.append(titleRace(simulation));
    const danger = [...simulation.teams].sort((a, b) => b.p_relegation - a.p_relegation).slice(0, 3);
    const and = (xs) => `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
    points.unshift([danger.map((t) => t.team), `${and(danger.map((t) => t.team))} are in danger`,
      `Most likely to go down: ${and(danger.map((t) => percent(t.p_relegation)))}.`]);
  }
  const list = el("ul", "story-list");
  for (const [teams, headline, detail, href] of points) {
    const item = el("li");
    const head = href ? Object.assign(el("a", "", headline), { href }) : el("strong", "", headline);
    const players = el("div", "story-men");
    players.append(...teams.map(manOf));
    const words = el("div");
    words.append(head, el("span", "", detail));
    item.append(players, words);
    list.append(item);
  }
  story.append(list);
  // The written-up version: the Weekly piece for the latest finished matchday
  // (a matchday counts as finished once 8 of its 10 games are played, the same rule as the Market's checkpoints)
  const counts = {};
  for (const m of played) counts[m.matchday] = (counts[m.matchday] ?? 0) + 1;
  const finished = Object.keys(counts).map(Number).filter((md) => counts[md] >= 8);
  if (!finished.length) {
    section.append(story);
    return;
  }
  const latest = Math.max(...finished);
  const more = el("a", "weekly-link story-more", `Read the weekly for matchday ${latest}`);
  more.href = `weekly.html#matchday-${latest}`;
  (story.querySelector(".story-lead") ?? story).append(more);
  section.append(story);
}

const WORDS = ["never", "once", "twice", "three times", "four times", "five times", "six times", "seven times", "eight times", "nine times", "ten times"];

/** "Inter win it five times in ten", with the ten seasons on a rod. */
function titleRace(simulation) {
  const teams = [...simulation.teams].sort((a, b) => b.p_title - a.p_title);
  const men = shareOut(teams.map((t) => t.p_title));
  const winners = teams.map((t, i) => ({ ...t, men: men[i] })).filter((t) => t.men);
  const lead = el("div", "story-lead");
  lead.append(
    el("p", "story-headline", `Play the season ten times and ${winners[0].team} win it ${WORDS[winners[0].men]}.`),
    rod(winners.map((t) => ({ men: t.men, kit: KITS[t.team] ?? null, name: t.team, label: percent(t.p_title), tip: `${t.team}: ${percent(t.p_title)} chance of winning the league` })),
      { cls: "big", aria: `Chance of winning the league: ${winners.map((t) => `${t.team} ${percent(t.p_title)}`).join(", ")}` }),
    el("p", "muted small", "One player for each season in ten, from 10,000 simulated seasons."));
  return lead;
}

// ---------- One matchday ----------

const LONG_DATE = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

function renderMatchday(n) {
  const container = document.getElementById("matchday");
  const matches = allMatches.filter((m) => m.matchday === n);
  const head = el("div", "fixtures-head");
  head.append(el("h2", "", matchdayStatus(n, matches).replace(" · ", ", ")));
  container.replaceChildren(head, el("p", "muted fixtures-note", "Imagine each match played ten times: every player is one of those games, in the winner's shirt. Grey is a draw."));
  for (const [date, dayMatches] of groupByDate(matches)) {
    const day = el("section", "fixture-day");
    day.append(el("h3", "fixture-date", LONG_DATE(date)));
    const list = el("div", "fixtures");
    for (const match of dayMatches) list.append(fixtureRow(match));
    day.append(list);
    container.append(day);
  }
}

/** One match as a row: teams either side of the score (or kick-off time), our chances underneath. */
function fixtureRow(match) {
  const played = match.status === "played";
  const happened = played ? RESULT_TO_OUTCOME[match.result] : null;
  const p = probs(match, MAIN);
  const row = el("a", `fixture${played ? " played" : ""}`);
  row.href = matchUrl(match);

  const team = (name, side) => {
    const box = el("span", `fx-team ${side}`);
    box.append(el("span", "fx-name", name));
    if (played) {
      const won = (side === "home" && match.result === "H") || (side === "away" && match.result === "A");
      if (won) box.classList.add("won");
    }
    return box;
  };
  const middle = el("span", "fx-mid");
  middle.append(played ? el("span", "fx-score", `${match.home_goals}–${match.away_goals}`) : el("span", "fx-time", match.time ?? "v"));
  // The prediction in words: who we fancy, or how that turned out
  const pick = el("span", "fx-pick");
  if (played && p) {
    const right = favourite(p) === happened;
    const upset = !right && happened !== "draw" && p[happened] < 0.25;
    const fav = favourite(p);
    const name = fav === "draw" ? "a draw" : match[`${fav}_team`];
    pick.append(el("span", `fx-tag ${right ? "good" : "bad"}`, right ? "Called it" : upset ? "Upset" : "Missed"), ` We had ${name} at ${percent(p[fav])}`);
  } else if (p) {
    pick.textContent = outlook(match, p);
  }
  row.append(team(match.home_team, "home"), middle, team(match.away_team, "away"), pick);
  if (p) {
    row.append(chanceRod(p, match, happened));
    row.title = played ? `${chanceText(match, happened, p[happened])[0].toUpperCase()}${chanceText(match, happened, p[happened]).slice(1)}` : outlook(match, p);
  }
  return row;
}

main();
