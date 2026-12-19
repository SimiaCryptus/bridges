# Bridges

[![CI](https://github.com/Simiacryptus/bridges/actions/workflows/ci.yml/badge.svg)](https://github.com/Simiacryptus/bridges/actions/workflows/ci.yml)
[![Play on GitHub Pages](https://img.shields.io/badge/Play-GitHub%20Pages-brightgreen)](https://simiacryptus.github.io/bridges/)
[![Cognotik Games](https://img.shields.io/badge/Arcade-Cognotik%20Games-blue)](https://games.cognotik.com/games/bridges/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

> **Claim tiles on a rotatable 3D board to connect your opposite sides before your rivals do — across dozens of tilings where competing diagonals arch over each other as real 3D bridges.**

![Bridges screenshot](demo/series/01-core-gameplay/screenshots/03-arched-bridge.webp)

## Play Online

- **Play this repo (GitHub Pages):** https://simiacryptus.github.io/bridges/
- **Play in the arcade:** https://games.cognotik.com/games/bridges/
- **Player guide & game overview:** See [`COGNOTIK.md`](COGNOTIK.md).

## Quick Start (Local Development)

Requires **Node.js 20+** ([download here](https://nodejs.org/)).

```bash
git clone https://github.com/Simiacryptus/bridges.git
cd bridges
./setup
./serve
```

Open **http://localhost:8080** in your browser.
_(On Windows PowerShell/CMD, run `npm run setup` and `npm run serve`.)_

## Fork & Make It Yours

This repo is designed to be forked, customized, and self-hosted for free on GitHub Pages:

1. Click **Fork** at the top right of this repository.
2. In your fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any change to `main` — your live playable version will automatically deploy to `https://<your-username>.github.io/bridges/`!

### Easy First Tweaks (5-Minute Experiments)

- **Change default board & rules:** Edit `DEFAULTS` in `src/config.js` (default tiling, board size, crossing mode, or player count).
- **Customize the color themes:** Edit `theme.themecad.js` and run `npm run solve:theme`.
- **Tweak bot strength or search budgets:** Adjust heuristics and Monte-Carlo budgets in `src/ai/search.js` and `src/ai/Bot.js`, then run `./test`.
- **Add a new geometric tiling:** Inspect `src/tilings/cairo.js` or `src/tilings/hex.js`, register your tiling in `src/tilings/registry.js`, and verify with `tests/topology.test.js`.

## Project Map

```text
├── index.html          # Main entry page, HUD & modal dialogs
├── styles/             # Layout, HUD & ThemeCAD CSS tokens
├── src/
│   ├── config.js       # Game defaults, presets & URL config codec
│   ├── engine/         # Pure game state, connectivity, chords & Go rules
│   ├── tilings/        # Parametric board tilings (hex, triangle, Cairo, etc.)
│   ├── geometry/       # Polygon clipping, welding & spatial hashing
│   ├── ai/             # Web Worker bot & shortest-path / Monte-Carlo search
│   ├── render/         # Three.js 3D board, tiles & arched bridge meshes
│   ├── ui/             # HUD, settings, help & input controls
│   └── main.js         # App entrypoint & session lifecycle
├── tests/              # Fast unit tests (run with ./test)
├── e2e/                # Playwright browser tests & narrated demo scripts
├── theme.themecad.js   # ThemeCAD color palette definitions
├── COGNOTIK.md         # Player-facing arcade description
├── setup / serve / build / test / check  # Standard lifecycle scripts
└── .github/workflows/  # CI validation & GitHub Pages auto-deploy
```

## Scripts

| Command   | Windows / npm   | What it does                                            |
| :-------- | :-------------- | :------------------------------------------------------ |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies       |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`      |
| `./test`  | `npm test`      | Runs fast unit tests (`./test --coverage` for coverage) |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`              |
| `./check` | `npm run check` | Runs format, lint, theme validation, tests, and build   |

## Contributing & License

Ideas, bug reports, new tilings, and pull requests are all welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for a beginner-friendly walkthrough.

Licensed under the [Apache License 2.0](LICENSE).
