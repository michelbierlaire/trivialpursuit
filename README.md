# trivialpursuit

An independent French-language trivia board game for iPad, designed for offline local multiplayer. An original game identity is planned; this repository is not affiliated with Hasbro.

**Status:** phase 6 pilot (physical and digital question sources, 605 original French questions, durable local saves). Test deployment and physical iPad acceptance are separate from automated checks.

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

The board and legal destinations are tested against an independently constructed directed-edge oracle for all 438 starting-position/die combinations on the 73-cell board and all 330 combinations on the 55-cell board used by existing saves. All behavior is developed test-first (RED/GREEN/REFACTOR). The engine, player and application coverage gates are 95% lines and branches per file. Complete classic/quick gameplay is simulated through pure transitions; all 64 final answer sequences, event projections, stale commands and snapshot round trips are tested. The French React interface is now covered by interaction tests and browser tests of complete physical-card games in both modes and digital question workflows.

## CI

The CI workflow checks pushes and pull requests, builds the app and runs Chromium and iPad-profile WebKit tests. It uploads the build and screenshot artifacts as `prototype-phase5` and `prototype-phase5-screenshots`. Pushes to `main` publish the test build to GitHub Pages after all checks pass. GitHub Actions must be the source in Settings → Pages. For a manual redeploy, run CI and test deployment on `main` with `deploy_test` selected. Only the deployment job receives Pages write and ID token permissions.

The code and content licenses are pending approval.

## Test the prototype on a physical iPad

Once the checked test deployment succeeds, open the GitHub Pages URL in Safari. Wait for **Prêt hors connexion**. Use Share → Add to Home Screen, launch from the new icon and wait for the offline-ready indicator there too. Turn on airplane mode, play a complete physical-card game, close and reopen during a pending move and during a question; verify that the exact die, current player, quarters, final-card results and statistics survive. Check both orientations, pause/resume and export/import.

IndexedDB saves locally after every accepted action; the application waits for the entire transaction to commit. A failed write does not advance the game and may be retried without rolling again. Mes parties permits pause, resume, deletion (including associated statistics, with confirmation), JSON export and full replacement import (with confirmation). Profiles and preferences remain local. Safari can clear local storage; keep regular JSON exports. Home-screen installations and Safari tabs may have distinct storage contexts. No account or cloud sync is provided.

The service worker precaches the production build under its own URL scope. Secure HTTPS (or localhost) is required. A plain HTTP Wi-Fi preview can test gameplay and persistence, not offline installation. Updates wait for old clients to close or explicit installation on the setup/end screen. Backup schema version 1 is validated; unsupported versions are rejected rather than silently erased. Future formats will require explicit migration tests.

The Pages deployment is a test build and includes the digital question pilot.

## Disposition du plateau

Le fichier `data/boards/board-v2.json` décrit le plateau de 73 cases. Les six secteurs se lisent dans le sens horaire en partant de la station du haut. Dans chaque secteur, `station` donne la catégorie du triangle, `arc` énumère les cases qui suivent ce triangle jusqu’à la station suivante et `branche` énumère les cases du centre vers le triangle. Les listes excluent le centre et les triangles. `reroll` désigne une case Relancer sur l’anneau.

Les identifiants des catégories sont `geography`, `entertainment`, `history`, `arts`, `science` et `sports`. Le moteur vérifie la présence d’une station et du même nombre de cases ordinaires pour chaque catégorie.

Pour modifier un plateau déjà publié, copie son fichier vers la version suivante, puis importe et enregistre la copie dans `layouts` dans `src/engine/board.ts`. Les nouvelles parties utilisent la version la plus élevée. Conserve les fichiers précédents pour les parties sauvegardées.

## Digital pilot

Select **Banque numérique** at setup or switch sources between questions. Read the question aloud, reveal the answer, then validate it manually. The final uses one card with six reserved questions, of which three must be answered correctly. The **Questions** menu imports additional version-1 JSON packs (see the bundled example in `data/questions/pilot-fr.json`), exports reports and resets the question history without deleting games or reports. No network access is needed to play; documentary reference links are optional and require connectivity.

The original pilot language is French: 100 questions in each category (30 easy, 40 intermediate and 30 difficult), with five additional Arts and Literature questions about Patricia Laurent. Source metadata accompanies each question. The difficulty labels are editorial estimates; user play-testing and independent editorial review are required before the 600-question stable release. Content redistribution license remains to be agreed.
