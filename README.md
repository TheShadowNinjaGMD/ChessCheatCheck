<div align="center">

<img src="public/favicon.svg" width="96" alt="Fair Play Check icon">

# Fair Play Check

<!-- badges:begin -->
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Top language](https://img.shields.io/github/languages/top/TheShadowNinjaGMD/ChessCheatCheck)
[![Stars](https://img.shields.io/github/stars/TheShadowNinjaGMD/ChessCheatCheck?style=flat)](https://github.com/TheShadowNinjaGMD/ChessCheatCheck/stargazers)
[![Live demo](https://img.shields.io/badge/demo-live-brightgreen)](https://theshadowninjagmd.github.io/ChessCheatCheck/)
<!-- badges:end -->

**Is this Chess.com account suspicious? Let the numbers speak.**

Statistical fair-play analysis of public Chess.com data, in a liquid-glass interface.

[![Live site](https://img.shields.io/badge/live-theshadowninjagmd.github.io%2Fchess--sus-0A84FF?style=flat-square)](https://theshadowninjagmd.github.io/chess-sus/)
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

Deep links work too: `?u=hikaru` opens the page and analyses that account straight away.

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
| Rating climb speed | 10% | Rating gained over a short span in the main time class |
| Game length | 10% | How often wins end before move 25 |

**Verdicts:** under 25 is *Low Anomaly*, 25–50 is *Moderate Suspicion*, and 50+ is *High Engine-Use Indicators*. Titled accounts have their final score multiplied by 0.85.

## Project structure

```
chess-sus/
├─ index.html              SEO tags, embedded favicon, liquid-glass refraction filter
├─ vite.config.js
├─ pushtogithub.sh         commit + push (creates the repo, enables Pages)
├─ public/                 favicon (SVG, PNG, ICO), manifest, OG image, robots, sitemap
├─ scripts/live-test.mjs   runs the real code against the live Chess.com API
├─ src/
│  ├─ api.js               Chess.com fetching and error handling (404, 429, too few games)
│  ├─ analyze.js           PGN and clock parsing, the heuristics, scoring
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
| `npm run test:live` | Fetch and analyse real accounts (`hikaru`, `magnuscarlsen`, `erik` by default). Pass your own: `npm run test:live -- someuser` |

## Publishing to GitHub

```bash
./pushtogithub.sh "Initial commit"
```

The script initialises git if needed, creates `TheShadowNinjaGMD/chess-sus` with the GitHub CLI if it does not exist, commits, pushes, and switches GitHub Pages to the Actions deployment. The included workflow then builds and publishes the site. Override the target with `GH_OWNER`, `GH_REPO` and `GH_BRANCH`.

## Design

Apple's Human Interface Guidelines with a liquid-glass material: translucent surfaces with backdrop blur and saturation, a bevelled gradient rim, a specular highlight that follows the pointer, and real refraction on small elements in Chromium (other browsers fall back to blur). System colours are used strictly for meaning: green is normal, orange is notable, red is flagged, blue is interactive. Numbers use tabular figures so they never jitter. Reduced-motion preferences are respected.

## Limits worth knowing

- **Accuracy data is partial.** The API only includes `accuracies` for games that were reviewed on Chess.com. The app shows the sample size (for example "12/50 games") and drops the heuristic if there is none.
- **The accuracy baseline is approximate.** `expectedAccuracy` in `src/analyze.js` is a linear guess (`40 + 0.022 × Elo`). Chess.com publishes no official curve, so tune it.
- **Complexity is a proxy, not an engine.** "Complex" means 38+ legal moves or a check; "obvious" means 3 or fewer legal replies, or a recapture. Real tactical complexity would need Stockfish.
- **Clock analysis skips Daily and Bullet** games (no clocks, and moves too fast to read).
- **Small samples are noisy.** Treat a single flag as a prompt to look at the games, not a conclusion.

## Disclaimer

Statistical anomalies are not proof of cheating. Strong players on new accounts, coaches, lucky streaks and short samples can all trigger flags. This tool is for educational and analytical purposes only. Please report concerns through Chess.com's official fair-play process.

## Licence

[MIT](LICENSE) © TheShadowNinjaGMD

<!-- more-projects:begin -->
## Check Out My Other Projects

| Project | Type |
|---|---|
| [SwiftNote](https://github.com/TheShadowNinjaGMD/SwiftNote) | macOS app |
| [Timely.app](https://github.com/TheShadowNinjaGMD/Timely.app) | Web app |
| [cobra-chess](https://github.com/TheShadowNinjaGMD/cobra-chess) | Chess tool |
| [Focus-Shade](https://github.com/TheShadowNinjaGMD/Focus-Shade) | macOS app |
| [remindersmenubar](https://github.com/TheShadowNinjaGMD/remindersmenubar) | macOS app |
| [All projects](https://theshadowninjagmd.github.io/) | Portfolio |
<!-- more-projects:end -->
