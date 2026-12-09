# trivialpursuit

An independent French-language trivia board game for iPad, designed for offline local multiplayer. An original game identity is planned; this repository is not affiliated with Hasbro.

**Status:** phase 3 (pure game engine, player profiles/statistics and application contracts). The neutral React screen is a toolchain smoke-test fixture, not a playable game.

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

The board and legal destinations are tested against an independently constructed directed-edge oracle for all 330 starting-position/die combinations. All behavior is developed test-first (RED/GREEN/REFACTOR). The engine, player and application coverage gates are 95% lines and branches per file. Complete classic/quick gameplay is simulated through pure transitions; all 64 final answer sequences, event projections, stale commands and snapshot round trips are tested. The neutral UI is still only a smoke fixture; phase 4 requires user authorization.

## CI

The workflow runs on pushes, pull requests and manual dispatch, with read-only repository permissions. It installs the locked dependencies, runs checks and coverage, and executes both browser projects. It does not publish the application or deploy any website.

The code and content licenses are pending approval.
