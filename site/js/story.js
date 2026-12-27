// Shared storytelling helpers: what is at stake in a match, picked from each team's season chances.
// Used by the Matches page (Match of the week) and the Weekly page.
import { percent, probs } from "./common.js";

const MAIN = "dc"; // our prediction = the goals model

// The big rivalries, which get a small boost whatever the table says
const RIVALRIES = { "Inter|Milan": "The Milan derby", "Lazio|Roma": "The Rome derby", "Juventus|Torino": "The Turin derby", "Inter|Juventus": "The Derby d'Italia" };
const rivalry = (m) => RIVALRIES[[m.home_team, m.away_team].sort().join("|")];

/** How good a season a team is heading for: 0 at 35 expected points or fewer, 1 at 80 or more. */
const quality = (t) => Math.max(0, Math.min(1, (t.exp_points - 35) / 45));

/**
 * How much two teams are fighting over the same thing. Each race counts only as much as it does
 * for the less involved team, so a title contender against a relegation candidate scores nothing.
 * Title chances count most; top 4 and relegation count most when still open (near 50%).
 */
function sharedStake(a, b) {
  const open = (p) => 4 * p * (1 - p); // 0 when settled (0% or 100%), 1 at 50%
  const both = (value) => Math.min(value(a), value(b));
  return 3 * both((t) => t.p_title) + both((t) => open(t.p_top4)) + 0.5 * both((t) => open(t.p_relegation));
}

/**
 * The biggest match among `candidates` (one matchday's games): two good teams, in the same race,
 * in a game that looks close, with a boost for the big rivalries.
 * `teams` maps each team name to p_title, p_top4, p_relegation and exp_points
 * (from the simulation or a Market checkpoint).
 */
export function matchOfTheWeek(candidates, teams) {
  const games = candidates.filter((m) => probs(m, MAIN) && teams[m.home_team] && teams[m.away_team]);
  if (!games.length) return null;
  const score = (m) => {
    const [a, b] = [teams[m.home_team], teams[m.away_team]];
    const [qa, qb] = [quality(a), quality(b)];
    const p = probs(m, MAIN);
    const size = qa + qb + 2 * Math.min(qa, qb) + sharedStake(a, b); // the weaker side counts extra
    return size * (1.2 - Math.abs(p.home - p.away)) * (rivalry(m) ? 1.25 : 1);
  };
  return games.reduce((a, b) => (score(b) > score(a) ? b : a));
}

/** One line on why the match matters, from both teams' season chances. */
export function whyItMatters(match, teams) {
  const named = (name) => ({ team: name, ...teams[name] });
  const [a, b] = [named(match.home_team), named(match.away_team)];
  if (a.p_title >= 0.08 && b.p_title >= 0.08) {
    return `A title-race clash: ${a.team} have a ${percent(a.p_title)} chance of winning the league, ${b.team} ${percent(b.p_title)}.`;
  }
  if (a.p_relegation >= 0.2 && b.p_relegation >= 0.2) {
    return `A relegation six-pointer: ${a.team} have a ${percent(a.p_relegation)} chance of going down, ${b.team} ${percent(b.p_relegation)}.`;
  }
  const inRace = (t) => t.p_top4 >= 0.15 && t.p_top4 <= 0.95;
  if (inRace(a) && inRace(b)) {
    return `A fight for the Champions League: ${a.team} have a ${percent(a.p_top4)} chance of the top 4, ${b.team} ${percent(b.p_top4)}.`;
  }
  if (rivalry(match)) return `${rivalry(match)}: ${teamStake(a)}; ${teamStake(b)}.`;
  // Not in the same race, but neighbours in the table
  const gap = Math.abs(a.points - b.points);
  if (gap <= 3 && Math.min(a.points, b.points) >= 10) { // early on, everyone is close
    const [top, below] = a.points >= b.points ? [a, b] : [b, a];
    return gap === 0 ? `Level in the table: both teams are on ${a.points} points.`
      : `Close in the table: ${top.team} are on ${top.points} points, ${below.team} on ${below.points}.`;
  }
  return `${teamStake(a)}; ${teamStake(b)}.`;
}

/** What is most at stake for one team, as a short phrase. */
function teamStake(t) {
  if (t.p_title >= 0.08) return `${t.team} have a ${percent(t.p_title)} chance of the title`;
  if (t.p_relegation >= 0.1) return `${t.team} have a ${percent(t.p_relegation)} chance of going down`;
  if (t.p_top4 >= 0.05 && t.p_top4 <= 0.97) return `${t.team} have a ${percent(t.p_top4)} chance of the top 4`;
  return `${t.team} are safe in mid-table`;
}
