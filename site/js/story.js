// Shared storytelling helpers: what is at stake in a match, picked from each team's season chances.
// Used by the Matches page (Match of the week) and the Weekly page.
import { percent, probs } from "./common.js";

const MAIN = "dc"; // our prediction = the goals model

/**
 * How much is at stake for a team, from its season chances: title chances count most, and a
 * top-4 or relegation chance counts most when it is still open (near 50%, not already settled).
 * `t` has p_title, p_top4 and p_relegation (from the simulation or a Market checkpoint).
 */
export function stake(t) {
  const open = (p) => 4 * p * (1 - p); // 0 when settled (0% or 100%), 1 at 50%
  return 3 * t.p_title + open(t.p_top4) + open(t.p_relegation);
}

/**
 * The match with the most at stake for both sides among `candidates` (one matchday's games).
 * `teams` maps each team name to its chances, with a `team` field.
 */
export function matchOfTheWeek(candidates, teams) {
  const games = candidates.filter((m) => probs(m, MAIN) && teams[m.home_team] && teams[m.away_team]);
  if (!games.length) return null;
  // Both sides need something at stake (the smaller stake counts double), and a close game beats a mismatch
  const score = (m) => {
    const [a, b] = [stake(teams[m.home_team]), stake(teams[m.away_team])];
    const p = probs(m, MAIN);
    return (a + b + 2 * Math.min(a, b)) * (1.2 - Math.abs(p.home - p.away));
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
  return `${teamStake(a)}; ${teamStake(b)}.`;
}

/** What is most at stake for one team, as a short phrase. */
function teamStake(t) {
  if (t.p_title >= 0.08) return `${t.team} have a ${percent(t.p_title)} chance of the title`;
  if (t.p_relegation >= 0.1) return `${t.team} have a ${percent(t.p_relegation)} chance of going down`;
  if (t.p_top4 >= 0.05 && t.p_top4 <= 0.97) return `${t.team} have a ${percent(t.p_top4)} chance of the top 4`;
  return `${t.team} are safe in mid-table`;
}
