# trivialpursuit

An independent French-language trivia board game for iPad, designed for offline local multiplayer. An original game identity is planned; this repository is not affiliated with Hasbro.

**Status:** phase 4 (playable physical-card prototype). Games and profiles exist in memory only. No digital bank, PWA, persistent storage or public deployment yet.

## Project reference

- [Specification (French)](SPECIFICATION.md)
- [Architecture](ARCHITECTURE.md)
- [Roadmap](ROADMAP.md)
- [Progress](PROGRESS.md)

## Development

Use the Node.js version in `.nvmrc` (Node.js 24 LTS) and the npm version in `package.json` (11.21.3). Direct dependencies and the lockfile are pinned.

```sh
npm ci
npm run dev
```

## Checks and tests

```sh
npm run check           # type check, lint, formatting, unit/property tests, build
npm run test:watch      # interactive Vitest
npm run test:coverage   # V8 coverage; engine threshold applies when the engine exists
npm run build
npx playwright install --with-deps chromium webkit
npm run test:e2e        # built preview, Chromium and iPad-profile WebKit
```

On platforms with the browser system dependencies already installed, omit `--with-deps`. WebKit emulation does not replace physical iPad acceptance testing.

The board and legal destinations are tested against an independently constructed directed-edge oracle for all 330 starting-position/die combinations. All behavior is developed test-first (RED/GREEN/REFACTOR). The engine, player and application coverage gates are 95% lines and branches per file. Complete classic/quick gameplay is simulated through pure transitions; all 64 final answer sequences, event projections, stale commands and snapshot round trips are tested. The French React interface is now covered by interaction tests and browser tests of complete physical-card games in both modes.

## CI

The workflow runs on pushes, pull requests and manual dispatch, with read-only repository permissions. It installs the locked dependencies, runs checks and coverage, and executes both browser projects. It does not publish the application or deploy any website. After the local-style checks pass, CI uploads the static build as the `prototype-phase4` artifact; successful browser tests upload `prototype-phase4-screenshots` separately (retained 14 days).

The code and content licenses are pending approval.

## Test the prototype on a physical iPad

From the repository on a Mac on the same Wi-Fi network as the iPad:

```sh
npm ci
npm run build
npm run preview -- --host 0.0.0.0
```

In iPad Safari, open `http://<Mac-LAN-IP>:4173` (use the actual IP address shown in Mac network settings). Alternatively, download the CI artifact, extract it and serve the folder containing `index.html` with a local HTTP server, for example `python3 -m http.server 4173 --bind 0.0.0.0`. Keep the server running and allow local-network access if prompted. Do not use an untrusted network. This is a temporary test of the physical-card interface, not an installation or offline acceptance test. Refreshing/closing the page loses all session data.

Manual acceptance: try a complete physical-card game, rotate the iPad, test shared cells and both the board and destination list, try enlarged text, inspect profile statistics, and check final-card success and failure. The deployment and persistence stage requires separate approval.
