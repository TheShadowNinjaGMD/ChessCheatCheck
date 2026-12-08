<div align="center">

<img src="public/favicon.svg" width="96" alt="ChessCheatCheck icon">

# ChessCheatCheck

**Is this Chess.com account suspicious? Let the numbers speak.**

Statistical fair-play analysis of public Chess.com data, in a liquid-glass interface.

[![Live site](https://img.shields.io/badge/live-theshadowninjagmd.github.io%2Fchesscheatcheck-0A84FF?style=flat-square)](https://theshadowninjagmd.github.io/chesscheatcheck/)
[![License: MIT](https://img.shields.io/badge/license-MIT-30D158?style=flat-square)](LICENSE)
[![Built with Vite](https://img.shields.io/badge/built%20with-Vite-5E5CE6?style=flat-square)](https://vite.dev)
![No backend](https://img.shields.io/badge/backend-none-FF9F0A?style=flat-square)

</div>

---

## What it does

Type a Chess.com username and get a **0–100% suspicion score** with a plain-English verdict, a breakdown of seven heuristics against what is normal for that rating, two interactive charts, and links to the five most anomalous games so you can inspect them yourself.

Everything runs in your browser. The app calls Chess.com's public [Published-Data API](https://www.chess.com/news/view/published-data-api) directly (it allows CORS), so there is no server, no API key and no tracking.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

Production build, served statically:

```bash
npm run build
npx serve dist       # or: npm run serve
```

Pick how much history to analyse under the search bar: **30, 50, 100 or All games**. All loads every monthly archive on the account (with a live "Loading 12/48 months" counter), so large accounts can take a minute or two to download. Deep links work too: `?u=hikaru` opens the page and analyses that account straight away.

## Stockfish accuracy check

Chess.com only publishes accuracy for games that were reviewed on the site, so many games have none. The **Stockfish accuracy check** card fills the gap: it runs Stockfish 19 (single-threaded WASM, about 1.9 MB) in a Web Worker in your browser, evaluates every position of each unreviewed game, and turns the evaluations into an accuracy estimate. Nothing is uploaded and the page stays responsive.

- **Progress bar** with percentage, game and position counts, and a live time estimate; **Cancel** keeps the games already finished.
- **Depth** (Quick 12, Balanced 14, Thorough 16) and **how many games** (10, 25, all) are adjustable. Roughly 1 minute for 10 games at Balanced; deeper is slower.
- When it finishes the suspicion score is recalculated, and engine-estimated games are labelled "Stockfish estimate" in the chart tooltips and the anomalous-games list. **Analyse more** continues with the remaining games.
- The accuracy maths uses Lichess's published formulas (win-probability curve, per-move accuracy, volatility-weighted and harmonic blend). It is an *estimate in the same spirit as* Chess.com's number, not the same number: their formula is proprietary and a shallow in-browser search is noisier than their analysis. Treat engine-estimated 94%+ games as a prompt to look, not a verdict.

Verify it yourself with `npm run test:engine`, which runs the real engine on known games (a fool's mate, a sound opening, a thrown queen) and checks the scores come out sensibly.

## The seven heuristics

Each heuristic produces a score from 0 to 1. A heuristic with no data (for example, no reviewed games for accuracy) is dropped and the remaining weights are renormalised:

`Suspicion = 100 × Σ(wᵢ × sᵢ) / Σ(wᵢ available)`

| Heuristic | Weight | What it looks at |
|---|---:|---|
| Accuracy vs Elo | 25% | Games of 20+ moves with 94%+ accuracy, and average accuracy against an Elo-based baseline |
| Win / loss & streaks | 15% | Win rate over the sample and the longest unbroken streak (matchmaking should keep this near 50%) |
| Move time & complexity | 15% | Metronome pacing (low variation), whether complex moves take longer than obvious ones, and long pauses before captures or checks |
| Time-control disparity | 15% | Gap between Rapid/Daily ratings and Blitz/Bullet ratings |
| Account age vs rating | 10% | Very new accounts that already sit at 1500+ (titled players are exempt) |
| Rating climb speed | 10% | Best rating rise inside any 45-day window in the main time class |
| Game length | 10% | How often wins end before move 25 |

**Verdicts:** under 25 is *Low Anomaly*, 25–50 is *Moderate Suspicion*, and 50+ is *High Engine-Use Indicators*. Titled accounts have their final score multiplied by 0.85.

## Project structure

```
chesscheatcheck/
├─ index.html              SEO tags, embedded favicon, liquid-glass refraction filter
├─ vite.config.js
├─ pushtogithub.sh         commit + push (creates the repo, enables Pages)
├─ public/                 favicon (SVG, PNG, ICO), manifest, OG image, robots, sitemap
├─ scripts/live-test.mjs   runs the real code against the live Chess.com API
├─ scripts/engine-test.mjs runs the real Stockfish + accuracy maths on known games
├─ scripts/copy-stockfish.mjs  copies the engine into public/stockfish/ (runs on install and build)
├─ src/
│  ├─ api.js               Chess.com fetching and error handling (404, 429, too few games)
│  ├─ analyze.js           PGN and clock parsing, the heuristics, scoring
│  ├─ engine.js            UCI client + per-game Stockfish analysis (browser Worker or Node)
│  ├─ accuracy.js          evaluation -> accuracy maths
│  ├─ runner.js            batches games through the engine, reports progress, handles cancel
│  ├─ charts.js            SVG scatter and pacing charts
│  ├─ icons.js             Material Symbols paths
│  ├─ main.js              UI, animation, tooltips
│  └─ style.css            liquid-glass design system
└─ .github/workflows/pages.yml
```

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Vite dev server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run serve` | Build, then `npx serve dist` |
| `npm run test:engine` | Run Stockfish on known games and check the accuracy scores (optionally pass a depth: `npm run test:engine -- 14`) |
| `npm run test:live` | Fetch and analyse real accounts (`hikaru`, `magnuscarlsen`, `erik` by default). Pass your own: `npm run test:live -- someuser` |

## Publishing to GitHub

```bash
./pushtogithub.sh "Initial commit"
```

The script initialises git if needed, creates `TheShadowNinjaGMD/chesscheatcheck` with the GitHub CLI if it does not exist, commits, pushes, and switches GitHub Pages to the Actions deployment. The included workflow then builds and publishes the site. Override the target with `GH_OWNER`, `GH_REPO` and `GH_BRANCH`.

## Design

Apple's Human Interface Guidelines with a liquid-glass material: translucent surfaces with backdrop blur and saturation, a bevelled gradient rim, a specular highlight that follows the pointer, and real refraction on small elements in Chromium (other browsers fall back to blur). System colours are used strictly for meaning: green is normal, orange is notable, red is flagged, blue is interactive. Numbers use tabular figures so they never jitter. Reduced-motion preferences are respected.

## Limits worth knowing

- **All games and clocks.** Replaying every move to read clocks costs about 10 ms a game, so move-time analysis uses the **300 most recent** games; older games still count for everything else (win rate, length, accuracy, streaks). That keeps 4,800 games to a few seconds instead of nearly a minute. Change `CLOCK_GAMES` in `src/analyze.js` to move the cutoff.
- **Engine analysis on a big sample is slow.** Stockfish needs a few minutes per 25 games at Balanced depth, so "All" on a huge account is hours. The card shows an estimate first; use Cancel any time, or run a batch of 10 to 25.
- **Accuracy data is partial.** The API only includes `accuracies` for games that were reviewed on Chess.com. The app shows the sample size (for example "12/50 games") and drops the heuristic if there is none.
- **The accuracy baseline is approximate.** `expectedAccuracy` in `src/analyze.js` is a linear guess (`40 + 0.022 × Elo`). Chess.com publishes no official curve, so tune it.
- **Complexity is still a proxy.** "Complex" means 38+ legal moves or a check; "obvious" means 3 or fewer legal replies, or a recapture. The engine is used for accuracy, not for this heuristic yet.
- **Clock analysis skips Daily and Bullet** games (no clocks, and moves too fast to read).
- **Small samples are noisy.** Treat a single flag as a prompt to look at the games, not a conclusion.

## Disclaimer

Statistical anomalies are not proof of cheating. Strong players on new accounts, coaches, lucky streaks and short samples can all trigger flags. This tool is for educational and analytical purposes only. Please report concerns through Chess.com's official fair-play process.

## Licence

The app's own code is [MIT](LICENSE) © TheShadowNinjaGMD.

**Stockfish is GPL-3.0.** The deployed site serves an unmodified Stockfish.js build as a separate worker file (`stockfish/stockfish.js` and `.wasm`) with its licence text alongside (`stockfish/COPYING.txt`). Source: [Stockfish](https://github.com/official-stockfish/Stockfish) and [Stockfish.js](https://github.com/nmrugg/stockfish.js). If you fork and redistribute, keep that notice.
