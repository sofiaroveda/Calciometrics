"""Track record of our predicted final tables, on past seasons.

For every test season we go back to four moments (the start, after matchday 10, halfway, after
matchday 29), simulate the rest of that season using only what was known then, and compare the
predicted final table with how the season really ended. As a fair yardstick we score the obvious
guess too: at the start, last season's table (promoted teams at the bottom); later, the table as
it stood. Writes site/data/table_backtest.json. Slow (a few minutes), so it runs by hand:

    python -m pipeline.table_backtest
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from pipeline.evaluate import TEST_SEASONS
from pipeline import simulate

MOMENTS = ((0, "Start of the season"), (100, "After matchday 10"), (190, "Halfway"), (290, "After matchday 29"))
N_SIMS = 2000  # plenty for ranking teams; the live site uses 10,000


def score(predicted: list[str], actual: dict[str, int]) -> dict[str, float]:
    """How a predicted order (best first) did against the real final positions."""
    n = len(predicted)
    real = sorted(actual, key=actual.get)
    return {
        "champion": float(predicted[0] == real[0]),
        "top4": len(set(predicted[:4]) & set(real[:4])),
        "relegated": len(set(predicted[-3:]) & set(real[-3:])),
        "position_error": float(np.mean([abs(i + 1 - actual[t]) for i, t in enumerate(predicted)])),
        "within_2": float(np.mean([abs(i + 1 - actual[t]) <= 2 for i, t in enumerate(predicted)])) * n,
    }


def simple_guess(matches: pd.DataFrame, season: int, n_played: int, teams: list[str]) -> list[str]:
    """The obvious prediction: last season's table at the start, the table as it stands later on."""
    from pipeline.export import league_table  # local import: export imports simulate

    if n_played == 0:
        last = simulate.final_positions(matches, season - 1)
        # Promoted teams weren't in last season's table: put them at the bottom
        return sorted(teams, key=lambda t: last.get(t, 100))
    this = matches[matches["season"] == season].sort_values(["date", "match_id"])
    cutoff = this["date"].iloc[n_played]
    table = league_table(this[this["date"] < cutoff])
    order = list(table["team"])
    return order + [t for t in teams if t not in order]


def run(matches: pd.DataFrame, seasons=TEST_SEASONS) -> dict[str, object]:
    rows = []
    for season in seasons:
        actual = simulate.final_positions(matches, season)
        teams = list(actual)
        for n_played, label in MOMENTS:
            sim = simulate.simulate_from_checkpoint(matches, season, n_played, simulate.STRENGTH_SD, N_SIMS)
            ours = list(sim.sort_values("exp_points", ascending=False)["team"])
            rows.append({"season": season, "moment": label, "who": "ours", **score(ours, actual)})
            rows.append({"season": season, "moment": label, "who": "guess", **score(simple_guess(matches, season, n_played, teams), actual)})
            print(f"{season} {label}: ours {rows[-2]['position_error']:.2f}, guess {rows[-1]['position_error']:.2f}", flush=True)
    df = pd.DataFrame(rows)
    summary = []
    for _, label in MOMENTS:
        entry = {"moment": label}
        for who in ("ours", "guess"):
            part = df[(df["moment"] == label) & (df["who"] == who)]
            entry[who] = {
                "champion": int(part["champion"].sum()),  # out of the number of seasons
                "top4": round(float(part["top4"].mean()), 2),  # of 4
                "relegated": round(float(part["relegated"].mean()), 2),  # of 3
                "position_error": round(float(part["position_error"].mean()), 2),
                "within_2": round(float(part["within_2"].mean()), 1),  # of 20 teams
            }
        summary.append(entry)
    return {
        "seasons": f"{min(seasons)}/{str(min(seasons) + 1)[2:]}-{max(seasons)}/{str(max(seasons) + 1)[2:]}",
        "n_seasons": len(list(seasons)),
        "moments": summary,
    }


if __name__ == "__main__":
    from pipeline.data import PROCESSED_DIR, ROOT

    data = pd.read_csv(PROCESSED_DIR / "matches.csv", parse_dates=["date"])
    result = run(data)
    out = ROOT / "site" / "data" / "table_backtest.json"
    out.write_text(json.dumps(result, indent=1) + "\n")
    print(f"Wrote {out}")
