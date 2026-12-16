// The weekly (weekly.html#matchday-15): a short piece for each finished matchday, written from the
// numbers. The biggest change in the season chances, the shock result, how our model did against
// the bookmakers, who is riding their luck, and the game to watch next. Every past matchday stays
// readable, because the predictions and each matchday's season chances are all kept.
// Each piece also comes as an image to download and post (drawn by shareimage.js).
import { loadData, formatDate, percent, el, probs, enableTooltips, showError } from "./common.js";
import { matchUrl } from "./match.js";
import { kitBadge } from "./teams.js";
import { setUpStrip } from "./strip.js";
import { matchOfTheWeek, whyItMatters } from "./story.js";
import { drawWeeklyImage } from "./shareimage.js";

const MAIN = "dc"; // our prediction = the goals model
const MARKET = "p"; // the bookmakers' closing odds
const SHOCK_BELOW = 0.25; // under a 1-in-4 chance counts as a shock (as on the Upsets page)
const DISAGREE_FROM = 0.05; // a gap of 5 points or more with the bookmakers is worth writing about

const METRICS = [
  { key: "p_title", noun: "title chance" },
  { key: "p_top4", noun: "top-4 chance" },
  { key: "p_relegation", noun: "relegation risk" },
];

let data = null;

async function main() {
  enableTooltips();
  try {
    const [summary, matches, market] = await Promise.all([loadData("summary"), loadData("matches"), loadData("market")]);
    document.getElementById("updated").textContent = `Updated ${formatDate(summary.generated_at.slice(0, 10))}.`;
    data = { matches, market };
    const finished = market.checkpoints.filter((c) => c.matchday).map((c) => c.matchday);
    const article = document.getElementById("weekly");
    if (!finished.length) {
      article.append(el("p", "empty", "The first piece appears after matchday 1."));
      return;
    }
    const latest = Math.max(...finished);
    setUpStrip({ matches, total: latest, start: latest, onShow: render });
  } catch (error) {
    showError(document.querySelector("main"), error);
  }
}

// ---------- Small helpers ----------

const scoreLine = (m) => `${m.home_team} ${m.home_goals}–${m.away_goals} ${m.away_team}`;
const sideOf = (m, team) => (m.home_team === team ? "home" : "away");
const goalsFor = (m, team) => (m.home_team === team ? m.home_goals : m.away_goals);
const goalsAgainst = (m, team) => (m.home_team === team ? m.away_goals : m.home_goals);
const OUTCOME = { H: "home", D: "draw", A: "away" };

/** "beat Roma 2–1 at home", "drew 1–1 at Lecce", "lost 0–2 to Inter". */
function resultPhrase(m, team) {
  const [f, a] = [goalsFor(m, team), goalsAgainst(m, team)];
  const home = m.home_team === team;
  const opponent = home ? m.away_team : m.home_team;
  if (f > a) return `beat ${opponent} ${f}–${a}${home ? " at home" : " away"}`;
  if (f === a) return `drew ${f}–${a} ${home ? "with" : "at"} ${opponent}`;
  return `lost ${f}–${a} ${home ? "at home to" : "at"} ${opponent}`;
}

/** Ranked Probability Score of one forecast (the score used across the site; lower is better). */
function matchRps(p, result) {
  const o = { H: [1, 0], D: [0, 1], A: [0, 0] }[result];
  return ((p.home - o[0]) ** 2 + (p.home + p.draw - o[0] - o[1]) ** 2) / 2;
}
const pick = (p) => (p.home >= p.draw && p.home >= p.away ? "H" : p.away >= p.draw ? "A" : "D");
const oneIn = (p) => {
  const n = 1 / p;
  return `1 in ${n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)}`;
};

// ---------- The stories ----------

/** The biggest change in any team's title, top-4 or relegation chance over the matchday. */
function bigMove(n) {
  const checkpoints = data.market.checkpoints;
  const i = checkpoints.findIndex((c) => c.matchday === n);
  if (i < 1) return null;
  const [before, after] = [checkpoints[i - 1].teams, checkpoints[i].teams];
  let best = null;
  for (const team of Object.keys(after)) {
    for (const metric of METRICS) {
      const delta = after[team][metric.key] - before[team][metric.key];
      if (!best || Math.abs(delta) > Math.abs(best.delta)) best = { team, metric, delta, from: before[team][metric.key], to: after[team][metric.key] };
    }
  }
  if (!best || Math.abs(best.delta) < 0.03) return null;
  best.game = data.matches.find((m) => m.matchday === n && m.status === "played" && (m.home_team === best.team || m.away_team === best.team));
  return best;
}

/** The result we gave the lowest chance to. */
function shock(games) {
  const rated = games.map((m) => ({ m, chance: probs(m, MAIN)[OUTCOME[m.result]] }));
  return rated.length ? rated.reduce((a, b) => (b.chance < a.chance ? b : a)) : null;
}

/** Where a result ranks among the season's upsets so far (the Upsets page's order), e.g. "the 3rd biggest of the season". */
function seasonRank(match) {
  const chance = (m) => probs(m, MAIN)[OUTCOME[m.result]];
  const played = data.matches.filter((m) => m.status === "played" && probs(m, MAIN));
  const rank = played.filter((m) => chance(m) < chance(match)).length + 1;
  if (rank === 1) return "the biggest upset of the season so far";
  const suffix = rank % 10 === 1 && rank !== 11 ? "st" : rank % 10 === 2 && rank !== 12 ? "nd" : rank % 10 === 3 && rank !== 13 ? "rd" : "th";
  return `the ${rank}${suffix} biggest of the season so far`;
}

/** Right picks and probability score for our model and the bookmakers, on the matchday's games. */
function scorecard(games) {
  const both = games.filter((m) => probs(m, MAIN) && probs(m, MARKET));
  const tally = (prefix) => ({
    hits: both.filter((m) => pick(probs(m, prefix)) === m.result).length,
    rps: both.reduce((sum, m) => sum + matchRps(probs(m, prefix), m.result), 0) / both.length,
  });
  return both.length ? { games: both.length, ours: tally(MAIN), market: tally(MARKET) } : null;
}

/** Matchdays so far (up to n) where our probability score beat the bookmakers'. */
function seasonRecord(n) {
  let won = 0, total = 0;
  for (let d = 1; d <= n; d++) {
    const card = scorecard(data.matches.filter((m) => m.matchday === d && m.status === "played"));
    if (!card) continue;
    total++;
    if (card.ours.rps < card.market.rps) won++;
  }
  return { won, total };
}

/** The match where our chances and the bookmakers' differed most, and who was closer. */
function disagreement(games) {
  let best = null;
  for (const m of games) {
    const [ours, theirs] = [probs(m, MAIN), probs(m, MARKET)];
    if (!ours || !theirs) continue;
    for (const outcome of ["home", "draw", "away"]) {
      const gap = ours[outcome] - theirs[outcome];
      if (!best || Math.abs(gap) > Math.abs(best.gap)) best = { m, outcome, gap, ours, theirs };
    }
  }
  if (!best || Math.abs(best.gap) < DISAGREE_FROM) return null;
  best.weWereCloser = matchRps(best.ours, best.m.result) < matchRps(best.theirs, best.m.result);
  return best;
}

/** The team furthest above or below the points our predictions expected, after matchday n. */
function luckiest(n) {
  const totals = {};
  for (const m of data.matches) {
    if (m.status !== "played" || m.matchday > n || !probs(m, MAIN)) continue;
    const p = probs(m, MAIN);
    for (const team of [m.home_team, m.away_team]) {
      const [f, a] = [goalsFor(m, team), goalsAgainst(m, team)];
      totals[team] ??= { team, points: 0, expected: 0 };
      totals[team].points += f > a ? 3 : f === a ? 1 : 0;
      totals[team].expected += 3 * p[sideOf(m, team)] + p.draw;
    }
  }
  const all = Object.values(totals);
  return all.length ? all.reduce((a, b) => (Math.abs(b.points - b.expected) > Math.abs(a.points - a.expected) ? b : a)) : null;
}

/** "Monza a 13% chance of winning", "a draw a 28% chance". */
const chanceOf = (m, outcome, p) => (outcome === "draw"
  ? `a draw a ${percent(p)} chance`
  : `${outcome === "home" ? m.home_team : m.away_team} a ${percent(p)} chance of winning`);

// ---------- Writing it up ----------

/** The headline: the shock if it was a real one, otherwise the biggest move. */
function headline(n, move, surprise) {
  if (surprise && surprise.chance < 0.15) {
    const m = surprise.m;
    if (m.result === "D") return `${m.home_team} and ${m.away_team} share a draw nobody saw coming`;
    const [winner, loser] = m.result === "H" ? [m.home_team, m.away_team] : [m.away_team, m.home_team];
    return `${winner} stun ${loser}`;
  }
  if (move) {
    const { team, metric, from, to } = move;
    if (metric.key === "p_relegation") return to > from ? `${team} slide towards the drop` : `${team} ease their relegation fears`;
    if (to >= from * 2 && from > 0.02) return `${team}'s ${metric.noun} doubles`;
    return `${team}'s ${metric.noun} ${to > from ? "rises" : "falls"} to ${percent(to)}`;
  }
  return `Matchday ${n}: as expected`;
}

/** A one-line summary of the matchday in numbers. */
function lede(games) {
  const goals = games.reduce((s, m) => s + m.home_goals + m.away_goals, 0);
  const count = (r) => games.filter((m) => m.result === r).length;
  const n = (k, word) => `${k} ${word}${k === 1 ? "" : "s"}`;
  return `${games.length} games, ${goals} goals (${(goals / games.length).toFixed(1)} a game): `
    + `${n(count("H"), "home win")}, ${n(count("D"), "draw")} and ${n(count("A"), "away win")}.`;
}

/** One section of the piece: a small label, a bold first line and the rest. */
function story(label, lead, text, link) {
  const section = el("section", "weekly-story");
  section.append(el("div", "weekly-label", label));
  const p = el("p");
  p.append(el("strong", "", lead), " ", text);
  if (link) {
    const a = el("a", "weekly-link", link.text);
    a.href = link.href;
    p.append(" ", a);
  }
  section.append(p);
  return section;
}

function render(n) {
  const article = document.getElementById("weekly");
  const games = data.matches.filter((m) => m.matchday === n && m.status === "played" && probs(m, MAIN));
  if (!games.length) {
    article.replaceChildren(el("p", "empty", `No results yet for matchday ${n}.`));
    return;
  }
  const dates = games.map((m) => m.date).sort();
  const move = bigMove(n);
  const surprise = shock(games);
  const card = scorecard(games);
  const gap = disagreement(games);
  const luck = luckiest(n);

  const dateText = `${formatDate(dates[0])}${dates.length > 1 && dates.at(-1) !== dates[0] ? ` to ${formatDate(dates.at(-1))}` : ""}`;
  const title = headline(n, move, surprise);
  const tiles = []; // the short version of each story, for the share image
  const head = el("header", "weekly-head");
  head.append(
    el("div", "weekly-kicker", `Matchday ${n} · ${dateText}`),
    el("h2", "weekly-title", title),
    el("p", "weekly-lede", lede(games)),
  );
  const stories = [];

  if (move) {
    const { team, metric, from, to, game } = move;
    tiles.push({ label: "The big move", big: `${percent(from)} → ${percent(to)}`, small: `${team}, ${metric.noun}` });
    stories.push(story("The big move", `${team}: ${metric.noun} ${percent(from)} → ${percent(to)}.`,
      game ? `That came after they ${resultPhrase(game, team)}.` : "They didn't play this matchday: their rivals' results did it.",
      { text: `${team}'s page →`, href: `team.html?team=${encodeURIComponent(team)}` }));
  }

  if (surprise) {
    const m = surprise.m;
    if (surprise.chance < SHOCK_BELOW) tiles.push({ label: "The shock", big: oneIn(surprise.chance), small: scoreLine(m) });
    stories.push(surprise.chance < SHOCK_BELOW
      ? story("The shock", `${scoreLine(m)}.`, `We gave ${chanceOf(m, OUTCOME[m.result], surprise.chance)}: a ${oneIn(surprise.chance)} result, ${seasonRank(m)}.`,
        { text: "All the season's upsets →", href: "upsets.html" })
      : story("No real shocks", "Everything went roughly to plan.",
        `The least likely result was ${scoreLine(m)}, and even that we gave a ${percent(surprise.chance)} chance.`));
  }

  if (card) {
    const { ours, market } = card;
    const beat = ours.rps < market.rps;
    const record = seasonRecord(n);
    tiles.push({ label: "How we did", big: `${ours.hits}/${card.games}`,
      small: `right picks (bookmakers ${market.hits}/${card.games}). ${beat ? "Beat" : "Behind"} them on probability score` });
    stories.push(story("How we did", `We called ${ours.hits} of ${card.games} results; the bookmakers ${market.hits}.`,
      `Judging the chances themselves, not just the picks, ${beat ? "our model beat the bookmakers this matchday" : "the bookmakers came out ahead this matchday"}. `
      + (record.total > 1 ? `Season so far: we have beaten them in ${record.won} of ${record.total} matchdays.` : ""),
      { text: "Matchday by matchday →", href: "lab.html" }));
  }

  if (gap) {
    const { m, outcome, ours, theirs, weWereCloser } = gap;
    stories.push(story("Us against the bookmakers", `${m.home_team} v ${m.away_team}.`,
      `We gave ${chanceOf(m, outcome, ours[outcome])}, the bookmakers ${percent(theirs[outcome])}: our biggest disagreement of the matchday. `
      + `It finished ${m.home_goals}–${m.away_goals}, and ${weWereCloser ? "we were closer" : "the bookmakers were closer"}.`));
  }

  if (luck && Math.abs(luck.points - luck.expected) >= 3) {
    const diff = luck.points - luck.expected;
    tiles.push({ label: diff > 0 ? "Riding their luck" : "Out of luck", big: `${diff > 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)}`,
      small: `${luck.team}: points against what we expected` });
    stories.push(story(diff > 0 ? "Riding their luck" : "Out of luck",
      `${luck.team}: ${luck.points} points, against ${luck.expected.toFixed(1)} expected.`,
      `That's ${Math.abs(diff).toFixed(1)} ${diff > 0 ? "more" : "fewer"} than our pre-match predictions added up to, the biggest gap in Serie A. `
      + (diff > 0 ? "Either they're better than we think, or the bounces are going their way." : "Either they're weaker than we think, or the bounces aren't going their way."),
      { text: `${luck.team}'s page →`, href: `team.html?team=${encodeURIComponent(luck.team)}` }));
  }

  // Next up: the game with the most at stake in the following matchday, from the chances after this one
  const checkpoint = data.market.checkpoints.find((c) => c.matchday === n);
  const nextGames = data.matches.filter((m) => m.matchday === n + 1);
  const watch = checkpoint && matchOfTheWeek(nextGames, checkpoint.teams);
  let next = null;
  if (watch) {
    const p = probs(watch, MAIN);
    next = el("a", "weekly-next");
    next.href = matchUrl(watch);
    const teams = el("div", "weekly-next-teams");
    const side = (team, chance) => {
      const box = el("span", "weekly-next-side");
      box.append(kitBadge(team), el("span", "", team), el("strong", "", percent(chance)));
      return box;
    };
    teams.append(side(watch.home_team, p.home), el("span", "muted", `draw ${percent(p.draw)}`), side(watch.away_team, p.away));
    next.append(
      el("div", "weekly-label", `Next up · Matchday ${n + 1} · ${formatDate(watch.date)}`),
      teams,
      el("p", "muted small", watch.status === "played"
        ? `${whyItMatters(watch, checkpoint.teams)} It finished ${watch.home_goals}–${watch.away_goals}.`
        : whyItMatters(watch, checkpoint.teams)),
    );
  }

  // The share image: same facts, shortest form. The shock leads when there was one.
  tiles.sort((a, b) => (b.label === "The shock") - (a.label === "The shock"));
  const piece = {
    n, dates: dateText, headline: title, tiles,
    next: watch ? { home: watch.home_team, away: watch.away_team, p: probs(watch, MAIN), date: `Matchday ${n + 1} · ${formatDate(watch.date)}` } : null,
  };
  article.replaceChildren(head, ...stories, ...(next ? [next] : []), shareSection(piece));
  document.title = `Matchday ${n} · The weekly · Calciometrics`;
}

let lastImageUrl = null;
let drawing = 0; // so a slow drawing for an old matchday can't replace the current one

/** A preview of the share image and a button to download it. */
function shareSection(piece) {
  const section = el("section", "weekly-share");
  section.append(el("div", "weekly-label", "Share it"),
    el("p", "muted small", "This matchday as one image, sized for LinkedIn and Instagram (1080 × 1350). Download it and post it with a link to this page."));
  const preview = el("img", "weekly-share-preview");
  preview.alt = `Share image for matchday ${piece.n}: ${piece.headline}`;
  const button = el("a", "button weekly-share-button", "Download image");
  button.download = `calciometrics-matchday-${piece.n}.png`;
  button.setAttribute("aria-disabled", "true");
  section.append(preview, button);
  const id = ++drawing;
  drawWeeklyImage(piece).then((canvas) => {
    if (id !== drawing) return;
    canvas.toBlob((blob) => {
      if (id !== drawing || !blob) return;
      if (lastImageUrl) URL.revokeObjectURL(lastImageUrl); // free the previous matchday's image
      const url = (lastImageUrl = URL.createObjectURL(blob));
      preview.src = url;
      button.href = url;
      button.removeAttribute("aria-disabled");
    }, "image/png");
  });
  return section;
}

main();
