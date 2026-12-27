# Calciometrics

Serie A predictions, tested honestly against the betting market.

**Live site: https://sofiaroveda.github.io/Calciometrics/**

A forecasting project: my own models put a probability on every Serie A match, the rest of the season is simulated 10,000 times, and everything is tested honestly against the betting market. The site updates itself within hours of each match.

It is an analysis project, not a betting product.

## In 60 seconds

- **Two models built from scratch in Python**: an Elo rating system and a Dixon-Coles goals model (attack and defence strengths, fitted by weighted maximum likelihood with an exact gradient).
- **Tested walk-forward over 12 seasons (4,378 matches)**: every forecast uses only data from before its match, enforced by an automated test. All settings were tuned on earlier seasons.
- **The honest result**: the goals model gets about **85% of the way from no skill to the sharpest bookmaker** (Pinnacle's closing odds), but does not beat it. That is expected: the market knows about injuries and team news.

  | Forecast | Ranked Probability Score (lower is better) | Picks the right result |
  |---|---|---|
  | No skill (base rates) | 0.2316 | 42.2% |
  | Elo | 0.1960 | 53.4% |
  | **Goals model** | **0.1946** | **54.1%** |
  | Pinnacle closing odds | 0.1881 | 55.2% |

- **Season simulation**: 10,000 Monte Carlo seasons give each team's chance of the title, the top 4 and relegation, with the uncertainty level calibrated on past seasons and Serie A's real tie-break rules.
- **Runs itself**: a GitHub Actions pipeline (every 2 hours) downloads results, refits the models, checks the data and republishes the site. Forecasts are saved to an append-only public record before kick-off, and CI blocks any edit to a past prediction.

## What's on the site

| Page | What it shows |
|---|---|
| Matches | Every match by matchday: our prediction, the result and a plain-English verdict; the season's talking points |
| Team pages are `team.html?team=X` (reached from team names, not the menu); match pages | A written report generated from the data, goals, stats (shots, xG, corners, cards), past meetings |
| Table | Current standings, the predicted final table, and a **"what if?" simulator** that re-runs 10,000 seasons in the browser |
| Weekly | A short piece for every finished matchday, written automatically from the numbers: the biggest change in the season chances, the shock result, how our model did against the bookmakers, our biggest disagreement with them, who is riding their luck, and the game to watch next. Past matchdays stay readable. A Share button opens a 1080 × 1350 image to download or share |
| Market | Every team's title / top-4 / relegation chances tracked like share prices after each matchday |
| Upsets | The Surprise Index: every result ranked by how unlikely our pre-match prediction made it ("1 in 10"), who pulls off and suffers upsets, and a check that upsets happen as often as our chances say |
| Team pages | Reached by tapping any team name: its price chart and biggest moves, form, over/underperformance (points vs expected points, goals vs xG), ratings, next matches and results |
| How it works | The methods in plain English, and how often each one is right |
| Data lab | The season scoreboard and accuracy matchday by matchday, our models side by side with the bookmakers, and the full backtest |

## How it's built

- **Python** (pandas, NumPy, SciPy, pytest): data pipeline, models, evaluation, simulation. 98 tests.
- **Website**: plain HTML, CSS and JavaScript, no framework or build step; charts with [Apache ECharts](https://echarts.apache.org), loaded from a CDN only when a chart is about to be seen.
- **Automation and hosting**: GitHub Actions and GitHub Pages, free tier.
- The maths, a worked example, the tuning and all results: [docs/model-guide.md](docs/model-guide.md).

```
pipeline/   download and clean data, Elo, Dixon-Coles, simulation, evaluation, reports, export
tests/      pytest, including the no-look-ahead test
site/       the website; site/data/ is written by the pipeline
predictions/  the append-only prediction record
docs/       the model guide
.github/workflows/  scheduled update (every 2 hours) and deploy
```

## Run it yourself

Requires Python 3.11+.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
python -m pipeline.data      # download all seasons since 2005/06 and clean them
python -m pipeline.export    # run the models and write the site's data
pytest                       # run the tests
python3 tools/serve.py       # preview the site at http://localhost:8000
```

`python -m pipeline.elo`, `python -m pipeline.dixon_coles` and `python -m pipeline.simulate` re-run the tuning and backtests.

## Data and credits

- Results, odds and match statistics: [football-data.co.uk](https://www.football-data.co.uk/), free of charge.
- Matchday numbers, fixtures and goal scorers: [openfootball](https://github.com/openfootball) (public domain).
- Latest results within hours of the final whistle: data provided by [football-data.org](https://www.football-data.org/) (free plan; optional `FOOTBALL_DATA_ORG_KEY`).
- Not affiliated with Lega Serie A or any club. Team colours are shown only to make teams easy to recognise.

## About me

Built by Sofia, a materials science and engineering student at Imperial College London, as a project in forecasting, data analysis and building things that run on their own.

---

# Project notes

Reference documentation for working on the project: data sources, model settings, design rules and the roadmap. Update this section when a decision changes.

## Principles

- **Analysis, not betting.** No tips, no affiliate links, no "sure bets" language. A hypothetical "value" analysis is fine only if clearly labelled as hypothetical, with the caveat that the market is hard to beat and past results don't predict future ones.
- **Walk-forward only.** Every forecast uses only matches played before it. `tests/conftest.py::assert_no_lookahead` scrambles results on or after a cut date and checks earlier predictions don't change; every model is tested with it.
- **Report results honestly.** The models are not expected to beat the sharpest bookmaker. Never tune on the test seasons to make numbers look better.
- **Respect data terms.** Never scrape Transfermarkt or any site that forbids it; if a source's terms are unclear, don't use it until they're checked. No API keys or secrets in the repository: they go in GitHub Actions secrets.
- No paid service, account or API without a deliberate decision first.

## Data sources

**football-data.co.uk** (free): results, odds and match stats per season.
- Season file: `https://www.football-data.co.uk/mmz4281/{season}/I1.csv` (`{season}` like `2425` for 2024/25; Serie B is `I2`). Upcoming fixtures with odds: `fixtures.csv` (all leagues, filter `Div == "I1"`; can have zero Serie A rows between rounds).
- Columns used: `Date`, `HomeTeam`, `AwayTeam`, `FTHG`, `FTAG`, `FTR`; Pinnacle `PSH/PSD/PSA` and closing `PSCH/PSCD/PSCA`; market average and Bet365 odds; shots, shots on target, corners, fouls, cards; xG from 2026/27.
- Raw CSVs are saved to `data/raw/` untouched; all cleaning happens in code. A team-name table (`data/team_names.csv`) maps spelling variants to one name.
- Coverage (checked Sep 2026): 22 seasons from 2005/06, 8,030 matches. Pinnacle closing odds cover 2012/13 to 14 Jan 2026 only. Market-average and Bet365 closing odds exist from 2019/20.

**openfootball** (public domain): official matchday numbers and the full fixture list, `https://raw.githubusercontent.com/openfootball/football.json/master/{2026-27}/it.1.json` (from 2014-15), plus goal scorers from its text files when volunteers add them.
- Joined to football-data by (season, home team, away team), which is unique per season, so postponed matches keep their official matchday. Deriving matchdays from dates fails in 12 of 22 seasons because of postponements.
- `check_schedule_matches_results` stops the pipeline if a played match is missing from the schedule or the two sources disagree on a score.

**football-data.org** (free plan): scores within hours of the final whistle, since football-data.co.uk adds a round a day or two after it ends.
- `pipeline/live_results.py` fills only the gap: matches football-data.co.uk doesn't have yet get the score, with odds and stats blank until it catches up. Once both sources have a match, the scores must agree or the pipeline stops. Rows carry a `source` column.
- Terms: non-commercial, one app / one domain, 10 requests per minute, and the visible credit "Data provided by football-data.org" (every footer, About page and this README).
- The key lives in the `FOOTBALL_DATA_ORG_KEY` GitHub Actions secret. Without it the source is skipped.

Downloads are retried twice (after 10 and 30 seconds) before an update gives up.

## Models

Season split (`pipeline/evaluate.py`): warm-up 2005/06-2007/08, tuning 2008/09-2013/14, test 2014/15-2025/26.

**Elo** (`pipeline/elo.py`; `python -m pipeline.elo` re-runs tuning and backtest)
- World Football Elo goal-difference multiplier; ratings recorded per date before any same-day update; carried across seasons with regression to the mean, promoted teams start below average.
- An ordered logit turns the rating gap into home/draw/away chances, refitted each season on earlier seasons only.
- Tuned: K = 10, home advantage 0 (the logit thresholds absorb it), regression 0.3, promoted gap 50.

**Dixon-Coles goals model** (`pipeline/dixon_coles.py`; `python -m pipeline.dixon_coles`)
- Attack and defence per team plus home advantage; Poisson goals with the low-score correction (ρ) for 0-0, 1-0, 0-1, 1-1.
- Refitted before every match date on the previous 4 years, weighted by time decay (half-life 270 days); analytic gradient, checked against a numerical one in the tests; ridge pull (2.0) towards a prior, weaker for promoted teams (promoted prior 0.3).
- Outputs a scoreline grid up to 8-8, and from it home/draw/away, over/under 2.5, both teams to score and the most likely scores.

**Results on the test seasons** (4,378 matches with Pinnacle closing odds), RPS: base rates 0.2316, Elo 0.1960, goals model 0.1946, Pinnacle 0.1881. Elo loses to Pinnacle in all 12 seasons; the goals model beats Elo in 9 of 12 and gets about 85% of Pinnacle's edge over base rates. Hit rates: Pinnacle 55.2%, goals model 54.1%, Elo 53.4%, always-home 42.2%, guessing 33.3%.

**Season simulation** (`pipeline/simulate.py`; `python -m pipeline.simulate`): 10,000 Monte Carlo seasons of the remaining fixtures with the goals model. Each run adds a random shock to team strengths (σ = 0.10, tuned on 2008/09-2013/14 by Brier score of title/top-4/relegation chances at four checkpoints). Output: expected points and chances of the title, top 4, Europe and relegation.

**Tie-breaks** (`pipeline/tiebreak.py`): head-to-head points, head-to-head goal difference, goal difference, goals scored, lots. A two-team tie for first place or across the relegation line is a play-off, simulated as a coin toss. Used by the current table, the simulation and the Market page, and mirrored in `site/js/whatif.js`.

**Stat predictions** (`pipeline/stats_model.py`): corners, yellow cards, shots and shots on target with the goals-model structure (ρ fixed at 0) and a negative binomial spread for over/under; tuned half-lives 730/365/180/365 days. Against a league-average baseline only shots are clearly better, and the site says so. `site/data/stats_backtest.json` is written offline by `python -m pipeline.stats_model`.

The formulas, a worked example, the tuning and limitations are in [docs/model-guide.md](docs/model-guide.md). Keep it updated when models or settings change.

## Market comparison

- Implied probability = 1 / decimal odds, normalised proportionally to remove the bookmaker's margin.
- Benchmark: **Pinnacle closing odds** where available (to Jan 2026). From 2026/27, football-data has no Pinnacle odds, so the benchmark is **market-average closing odds** for the same match. Over 2019/20-2025/26 the two sit about 0.5 points apart on average (log loss 0.9624 vs 0.9617), so the switch barely matters. Never use another season's odds as a benchmark: odds are per match.

## Website

Static site in `site/`: plain HTML, CSS and JavaScript (ES modules), no framework or build step. `python -m pipeline.export` writes `site/data/*.json`, which is committed so GitHub Pages can serve it. Preview locally with `python3 tools/serve.py`, a no-cache server (plain `http.server` lets browsers reuse stale files, and pages opened as files can't load the JSON).

**Pages:** Matches (`index.html`), Weekly (`weekly.html`), Table (Now / Predicted / What if?), Market, Upsets, and under **More**: How it works (`model.html`), Data lab (`lab.html`), About. Team pages are `team.html?team=X` (reached from team names, not the menu); match pages `match.html?id=...`. Shared code: `common.js`, `match.js`, `strip.js` (matchday chips), `teams.js` (kit shirts), `story.js` (what's at stake in a match: Match of the week), `shareimage.js` (the share images: Weekly, match, Upsets top 5, team), `share.js` (the Share button and pop-up), `stocks.js`, `chart.js` (the hand-drawn SVG charts: sparklines, and the fallback if ECharts can't load), `echart.js` (ECharts charts), `motion.js` (bars filling and the tab line, on every page; no library).

**Design rules**
- **Current design (every page has `<body class="v2">`):** the data is the design. Fewer boxes (lists and numbers set on the page, hairline dividers), club colours built into components (Match of the week washed in the two clubs' colours with a split strip on top), sentence-case headings, a thin home/draw/away bar with each number under its own part, matchdays as underlined text tabs, tabs as text with a sliding underline, tiles, tables, charts and lists on the page between hairlines rather than in boxes, match pages washed in both clubs' colours and team pages in the club's colour, and no decorative effects (no glows, pointer light or click burst; motion only where it shows something). One exception, kept on purpose: a soft shimmer passes across the few most important numbers every few seconds (Match of the week's chances, the title race, a team's chances, the biggest upset, the Market's biggest riser and faller). The `.v2` rules sit at the end of `style.css` and override the older styles above them.
- "Floodlights" look: forest-green header and hero (`--pitch: #14271d`, kept darker and greyer than the flag green; deeper in dark mode) with faint mown stripes and pitch markings fading in from the right on a chalk-white page (`--bg: #f1f4f0`), with club-coloured panels on scoreboard black (`--board`) with the green-white-red stripe on top, a whole pitch drawn faintly in the hero (never cut off), bright green (`--neon`) for highlights, rounded pill chips, Barlow / Barlow Condensed fonts, our own football logo.
- Flat and clean: no drop shadows, hairline borders, rows grouped in one box rather than a box each, soft tints rather than solid colour blocks in tables, sections left out rather than shown empty. The Data lab shows each matchday as one comparison table (a small block per match on phones). Rejected looks: plain white, mown-pitch stripes, a cut-off centre circle, a plain dropdown for matchdays.
- **Match of the week** in the home page hero: the biggest game of the matchday, with big win/draw/lose numbers and one line on why it matters. The score (`matchOfTheWeek` in `story.js`) adds how good both teams are (expected points) and how much they have at stake in the *same* race (title, top 4, relegation), then favours close games and gives four big rivalries a 25% boost. Picked from the chances before the matchday started, so it stays fixed while the games are played; after full time it shows the score.
- Atmosphere and motion: soft floodlight beams and faint grain in the dark hero, scores on soft green-grey chips, a glow on the selected matchday, a green marker before section headings, and cards that lift on hover. Pages cross-fade into each other with the header held still (the browser's built-in view transitions; no script). Motion is deliberately small (`motion.js`, no library): bars fill in a third of a second, the line under the tabs slides, kit shirts swing on hover, key numbers shimmer. Numbers don't count up and rows don't glide in: both made the site feel slow. Nothing is ever hidden waiting for an animation. All motion is off for visitors who set "reduce motion".
- **The scale:** every gap, text size and corner is a token at the top of `style.css` on a 4px grid (gaps 4, 8, 12, 16, 24, 32, 48, 64, 96, plus a 2px hairline step; ten text sizes; line heights round up to the grid). Page rhythm: 64 between sections (48 on phones), 16 under a heading, 48 under the banner (32 on phones), 96 above the footer, 24 at the sides (16 on phones), 1008px wide with text at most 68 characters a line. `tests/test_design_scale.py` fails if a rule writes a raw size.
- **Calcio balilla is the site's own visual language, and it carries the data** (`men.js`): chances are ten table-football players on a rod, in the two clubs' shirts with draws in grey, and the exact percentages underneath. Used for Match of the week (the rod runs edge to edge; click it to spin), every fixture, the match page, the title race ("play the season ten times…") and upsets ("1 in 10" = one man in colour). More quietly, one rod each: a team's last five results (each man in the winner's shirt) and the Weekly's "Next up" match. `clubs.js` puts all 20 clubs on a rod at the foot of every page, in table order, each linking to its team page. Why: "3 in 10" with figures is easier to grasp than a bare percentage (icon-array research), and nobody else's site looks like it. Shirts that look alike: the away side wears white (`matchKits` in `teams.js`).
- **Each fixture says its prediction three ways:** in words ("Lazio favourites"), as ten players, and with the likeliest result named in large type under them. After full time the words become "Called it / Missed / Upset. We had X at Y%".
- **One font, never squeezed:** Titillium Web for everything (text, headings, numbers, charts, share pictures), at its natural letter spacing. It was drawn by students at the Accademia di Belle Arti di Urbino. Weights 400, 600 and 700 only. It replaced Barlow with Barlow Condensed, which made words look squished. `tests/test_design_scale.py` fails if another font or letter spacing appears.
- **Avoid the template look:** no grids of equal label/headline/sentence boxes; one lead story, then a plain list. No box inside the banner. No arrows after links.
- **The calcio balilla table** (`balilla.js`, three.js): Match of the week on a 3D table-football table, the most Italian football object there is. The players wear the two clubs' shirt colours (the away side changes to white if they clash) and beads on the far rail keep score. All shapes and textures are drawn in code: no model files. "Play the match" draws one score from our chances of every score and acts it out; "Play 100 more" adds to the count, so visitors see what 32% means (after research on hypothetical outcome plots, which people read more accurately than error bars). three.js (about 190 KB compressed) is fetched only when someone reaches for Play, and the table opens then; it draws only while something moves; without 3D or with reduced motion the buttons still work. After full time there are no buttons, just the real score.
- **Speed comes first.** On a simulated mid-range phone on slow 4G the matches should appear in about a second, with nothing jumping (layout shift under 0.1). How: every page's `<head>` asks for all its scripts and data at once (`tests/test_speed.py` fails if the list is wrong); fonts load in the background with a same-width stand-in (a slow fonts server used to leave the page blank); content appears in one go, with space kept for it in the banner; no big library loads up front; no blur and no endless background animations apart from the shimmer.
- Teams are shown as **mini kit shirts** of each club's traditional home colours. **Never use the official Serie A logo or club crests** (trademarks; the site must not look official). The footer says the site is independent.
- **Keep it simple for casual fans:** the Matches page shows only our prediction (the goals model) and a plain verdict (✓ Called it / ✗ Upset / ✗ Not this time). Bookmaker and Elo comparisons live in the Data lab. Don't show a "results we called right" talking point.
- **No formulas on the site:** plain descriptions and numbers only; the maths stays in the model guide.
- Change badges read "+12%" (never "▲12", which looks like table places). On a team's page, chances are shown from that team's point of view (win / draw / lose).
- Mobile-friendly with no sideways scrolling at phone width.

**Features and how they work**
- *Matches page:* a swipeable strip of matchday chips, address `#matchday-N`, opens on the next matchday. "The story so far" cards are computed in the browser: title race, relegation battle, biggest shock (links to Upsets), in form, struggling, goal machine.
- *Prediction record:* `pipeline/ledger.py` appends forecasts for the next round to `predictions/<season>/matchday-NN.json` before kick-off. Append-only: an existing entry is never changed and nothing is recorded after kick-off (`tests/test_ledger.py`); CI checks every push. The strong proof of timing is GitHub's record of when the bot pushed, not local commit dates; the site says this plainly.
- *Market:* `market.json` is a walk-forward simulation at the start and after each completed matchday (8 or more of 10 played), via `simulate.simulate_as_of`; tracked like share prices with movers and sparklines.
- *What if?:* re-simulates 10,000 seasons in the browser with the same method as `pipeline/simulate.py`, using a seeded random generator with common random numbers so changes reflect the picks. Browser and Python agree within Monte Carlo noise.
- *Over or underperforming? (team pages):* expected points = 3 × our pre-match chance of a win + our chance of a draw, summed over games played, against points actually won; goals scored and conceded against real xG from the match stats. Gaps under 1.5 points (2 goals) are called "about as expected". Shown as a running-total chart and one plain-English verdict with the team's league rank when it is in the top or bottom three.
- *Matchday by matchday (Data lab):* each forecaster's running probability score (RPS) and share of right picks after every matchday, worked out in the browser from the published predictions, on the matches all three forecast (so the last point equals the season scoreboard). Plus: matchdays our goals model beat the bookmakers, the current gap, our best matchday, and one sentence on who has led since when.
- *The weekly:* written in the browser from matches, Market checkpoints and our predictions, so nothing extra is stored and every past matchday can be re-read. A matchday gets a piece once its Market checkpoint exists (8 of its 10 games played). The headline is the shock when we gave it under 15%, otherwise the biggest move. "Next up" uses that matchday's checkpoint, so old pieces show what was at stake then (and how it ended).
- *Share image:* drawn on a canvas in the visitor's browser from the same facts as the piece (no server, nothing stored), in the floodlights palette with the kit shirts, up to four tiles (the shock first), Next up and the site address. Only drawn when the Share pop-up opens (download, the phone's share menu where supported, copy link), so pages carry no preview.
- *Share buttons:* on the Weekly (each matchday), match pages (our prediction; after full time the score and whether we called it), Upsets (the top 5) and team pages (title / top-4 / relegation chances and points vs expected). Every image shares one frame in `shareimage.js`.
- *Predicted table track record:* the Predicted tab shows where we put each team before the season ("Start", from the first Market checkpoint, with places moved since), how those calls look today, and a record from 12 past seasons: at the start, after matchday 10, halfway and after matchday 29 we predicted the final table with only what was known then, and scored it against the obvious guess (last season's table at the start, the current table later). `python -m pipeline.table_backtest` writes `site/data/table_backtest.json` (a few minutes; rerun after model changes, and each summer to add the finished season).
- *Where every team could finish (Predicted tab):* an ECharts heatmap, one row per team and one square per final position, shaded by the share of simulated seasons (`positions` in `simulation.json`), in the zone's colour (blue Champions League, orange Europe, green mid-table, red relegation); percentages shown from 10% up on wider screens, details on hover or tap.
- *The race (Market):* an ECharts line per team for the five leaders in the chosen metric (title, top 4, relegation) over the season, in shirt colours (`teamColour` in `teams.js`: the main shirt colour, or the trim for black or white shirts, page text colour for black-and-white clubs; near-identical colours dashed), names at the line ends.
- *Every score (match pages):* a 6 x 6 grid of the goals model's chance of each scoreline, rebuilt in the browser from the match's expected goals and the model's low-score correction (`dc_rho`, exported per match; older data falls back to `ratings.json`). Squares are tinted by outcome (home blue, draw grey, away orange), darker when likelier; after full time the final score is outlined and ranked ("the 12th most likely score").
- *Loading placeholders:* empty boxes shimmer until the data arrives (`common.js` marks them; the page is marked loaded once every data file has arrived, or after 10 seconds, so boxes meant to stay empty stop shimmering).
- *Light / dark switch:* a button in the header; the choice is kept in `localStorage` and applied by a one-line script in each page's head before drawing. Charts redraw in the new colours.
- *Phones:* the menu becomes a tab bar along the bottom with icons (Matches, Weekly, Table, Market, Upsets, More), held still during page changes.
- *Team pages:* the hero takes the club's shirt colours: a glow from each top corner and the shirt pattern as a band along the bottom.
- *Charts:* team pages (chance over the season, with a pulse on the latest value; points won against expected, gap shaded) and the Data lab trend use ECharts, in the site's colours for light and dark mode, animating between Title / Top 4 / Relegation.
- *Search engines and missing pages:* the pipeline writes `site/sitemap.xml` (every page, team page and match page) on each update, `site/robots.txt` points to it, and `site/404.html` is a branded "page not found" with links back. `tools/serve.py` mimics GitHub Pages locally (answers at `/Calciometrics/`, shows the 404 page).
- *Smooth page changes:* view transitions (cross-fade, header held still) plus speculation rules that prerender a page when its link is hovered or pressed, so it opens fully drawn; `main` keeps a minimum height so the footer doesn't jump.
- *Upsets (Surprise Index):* each result rated "1 in N", where N = 1 / our pre-match chance of what happened. Top 10, upsets pulled off and suffered by team, wildest and calmest matchday, and a check of how many sub-25% results happened against how many our chances implied.
- *Match pages:* a report generated from the data (`pipeline/report.py`, every sentence from a fact), stats, scorers when openfootball has them (only shown if they add up to the score), stat predictions vs actual, last meetings. Possession, line-ups and who got the cards need a paid source.
- *Visitor counts:* GoatCounter, without cookies (calciometrics.goatcounter.com), loaded last by `motion.js` and only on the live address.
- *Link previews:* Open Graph tags on every page and `site/img/share.png` from `tools/make_share_image.py` (in Titillium Web, from `tools/fonts`; Pillow, `pip install -e ".[tools]"`).

## Automation

- `.github/workflows/update.yml` ("Results update") runs every 2 hours and on demand: tests, download (finished seasons cached), `pipeline.export` (also saves next-round forecasts), `python -m pipeline.check --since HEAD` (data sanity and the append-only check), then commits only if something besides `summary.json` changed and calls the deploy workflow.
- `.github/workflows/deploy.yml` deploys `site/` to GitHub Pages on every push to `main` once the tests pass, checks that no past prediction was edited, and tags CSS/JS links with the commit ID so browsers fetch fresh files. A failed Pages publish is retried once after a minute.
- If anything fails, nothing is committed or published: the live site keeps its last good data and GitHub emails the owner.
- GitHub pauses scheduled workflows after 60 days without repository activity. Bot commits keep it alive during the season; check it after the summer break.

## Conventions

- Python 3.11+, virtual environment, dependencies pinned in `pyproject.toml`. pandas, NumPy, SciPy, pytest; avoid heavy dependencies.
- Type hints and short docstrings on public functions; small, testable functions. Every model and metric has at least one test; run the tests before committing.
- Small, descriptive commits. Never commit large data dumps, secrets or build output (the site JSON is the exception).
- With collaborators: no direct pushes to `main` (a branch and a reviewed pull request each), work split by area, GitHub Issues as the to-do list.

## Roadmap

Done: data pipeline, Elo, Dixon-Coles, walk-forward backtest, the site, automation every 2 hours, season simulation, Market and team pages, the what-if simulator, the model guide, match pages, stat predictions, table tie-breaks, link previews, the Upsets page, a cleaner layout, Match of the week, over/underperformance on team pages, smooth page transitions, accuracy matchday by matchday on the Data lab, the Weekly page with a share image for each matchday.

All of the first round of reader feedback is done.

Later or undecided:
- The site's name (avoid "Serie A" in a domain). When renamed: `SITE_NAME` in `tools/make_share_image.py` and `site/js/shareimage.js` (and its file names), the brand text, `<title>`s and `og:` tags, and the base URL.
- Players and transfer valuations, from a licensed source whose terms allow this use (never Transfermarkt); the key would go in GitHub Actions secrets.
- An Italian version, Serie B.
