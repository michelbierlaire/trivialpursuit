# Project progress

2026-12-09 — Phase 0 (documentation and final design review).

## Status

Public repository: michelbierlaire/trivialpursuit, default branch main. Repository metadata was checked and indicated push/admin permissions; the direct Git checkout subsequently showed an initial README commit, preserved unchanged. The initial API write returned HTTP 403; the GitHub connector was subsequently authorized for this repository and all four documents were successfully committed to main (0593b25) and read back.

Current deliverables: SPECIFICATION.md, ARCHITECTURE.md, ROADMAP.md and this log. No application code, test files, dependencies, CI workflows, release, question bank or website have been created in phase 0.

## Decisions accepted in discussion

Classic and quick modes; 1–6 local players/teams; elegant classic style; oral manual scoring; difficulty selected per game; both physical and digital questions, switchable in game; offline operation mandatory; public GitHub repository; 120/600/6,000 question targets; everyone starts at center; exact die moves, turns at intersections without U-turns, shared cells; free category selection at center before all rewards; earned stations behave as ordinary questions; final card of six independent categories in arbitrary order, win at three correct, fail at four incorrect, leave and return after failure; no undo. Tests before code (mandatory TDD). On 2026-12-09, Michel approved the circular board: original annular-sector design with six radial branches, 55 vertices and 60 edges, unchanged category assignments, ivory background and gold-toned borders. Michel also approved center traversal, endpoint-only effects (including mastery and reroll), and unrestricted initial direction on each new roll. Michel approved an independent player profiles/statistics module, with local permanent profiles and guests; engine-owned in-game state and event-driven statistics with separate persistence. Michel approved the initial test strategy: board invariants, center destinations for each die result, exhaustive 330 position/die combinations, and independently tested player/statistics restoration and stable identity.

## Design proposals awaiting approval

Remaining transition edge cases, safe question-source boundaries, question and persistence formats, TypeScript/React architecture, testing/coverage gates and phased roadmap. MIT for code is proposed, content license and public game name remain open. GitHub Pages is the proposed target. No external runtime services.

## Next action

Initial test strategy approved. Next: seek explicit authorization for phase 1 (infrastructure only). Remaining detailed transition/statistics and data contract proposals must be confirmed before their respective implementation phases. User reviews phase 0 documents and confirms the remaining design choices. Only after explicit approval, begin phase 1 (infrastructure); verify chosen toolchain and CI configuration, without gameplay code. Before implementing each behavior, present its test design and observe the test fail for the intended reason. Stop at each phase gate.

## Evidence log

Phase 0: repository metadata and initial Git checkout verified; remote documentation write and readback verified. Circular board geometry, movement clarifications, independent player/statistics module, and initial test strategy approved and documented. Documentation only. No tests run because there is no code or test harness yet. Record actual verification and test outcomes (not promises) in later phase entries.

## Phase 1 — Infrastructure (2026-12-09)

Michel authorized infrastructure only. Implemented a reproducible Node.js 24.22.3 / npm 11.21.3 project with TypeScript 6.0.3 in strict mode, React 19.3.1, Vite 8.4.2, Vitest 5.1.2, V8 coverage, fast-check 4.11.0, Playwright 1.65.2, ESLint 10.16.0 and Prettier 3.10.2. Exact direct versions and npm lockfile are committed. TypeScript 7 was not selected because the current TypeScript ESLint peer range excludes it. The initial React component is solely a neutral infrastructure smoke fixture.

Testing evidence:
- RED: the React smoke suite failed because src/App did not exist; the deterministic fast-check property passed.
- GREEN: after adding the neutral fixture, both Vitest tests passed; the property uses 100 generated cases and fixed seed 42.
- Reproducibility: clean npm ci succeeded (using the populated npm cache); typecheck, ESLint, Prettier, Vitest, Vite build and V8 coverage execution passed again.
- Built preview: HTTP retrieval of the HTML and its bundled JavaScript succeeded.
- Playwright discovered two test projects (Chromium and iPad landscape WebKit). Local browser download returned HTTP 403. An existing Chromium wrapper was also unusable because its executable was absent. No local browser test is claimed as passing.
- GitHub Actions workflow configured for push, pull request and manual dispatch, with read-only workflow token, pinned actions, install/check/coverage and both Playwright tests. Remote CI execution is recorded below; no deployment configured.

No board, game engine, player/statistics logic, question bank, persistence implementation or PWA has been created. The 95% engine coverage target applies once the engine exists; the smoke-fixture coverage is not a measure of game-engine coverage.

Phase 1 acceptance remains pending Michel's review. Do not begin phase 2 (board/movement) without explicit approval. Before gameplay implementation, prepare executable tests from the approved topology and independently derived destinations.

CI attempt 1 (f88b75c, run 48388474376): setup failed before dependency installation because GitHub Actions could not resolve the checkout commit SHA. Pinning explicit release tags instead and using Ubuntu 24.04 for a stable Playwright runner. The next run succeeded (see below).

CI attempt 2 (f9c33be, GitHub Actions run 48388666433): SUCCESS. All workflow steps passed, including clean npm ci, typecheck, lint, formatting, Vitest (2/2), V8 coverage generation, Playwright browser installation, Chromium E2E (1/1) and iPad landscape WebKit E2E (1/1). The local browser-installation restriction did not affect the GitHub-hosted runner. Phase 1 technical checks are complete. Real iPad acceptance remains scheduled for the later UI/offline phases. No gameplay implementation authorized.


## Phase 2 — Board and movement (2026-12-09)

Michel authorized the next phase after the infrastructure checks. Scope: pure board, movement and injectable die logic only. No state machine, player profiles/statistics, UI, questions, storage, PWA or deployment.

- RED: before creating any engine module, wrote the board, movement, random-source and rotation-property suites and their independent adjacency/boolean directed-edge oracle. `npm test` failed with four missing-module suites as expected; the two existing infrastructure tests passed.
- GREEN: created the three pure TypeScript modules; all 379 tests passed, including 330 exact destination-set comparisons (all 55 vertices × six die values), six independent center destination cases, board topology/category/geometry checks, immutability, rotations (330 fast-check trials, seed 42), traversal of special cells, free initial direction, invalid inputs and unbiased die boundary cases. Typecheck, ESLint, Prettier and production build passed.
- Coverage (V8 LCOV): board 76/76 lines and 56/56 branches; movement 13/13 lines and 11/11 branches; random 7/7 lines and 7/7 branches. Engine total: 96/96 lines and 74/74 branches (100% each). The neutral application shell is excluded from the 95% engine coverage gate.
- Traceability: BRD-001 in `tests/unit/board.test.ts`; MOV-002–005 movement computation in `tests/unit/movement.test.ts`, `tests/property/movement.test.ts`, `tests/fixtures/board-oracle.ts` and `tests/unit/random.test.ts`. MOV-001 initialization and MOV-004 shared occupancy/MOV-005 destination selection remain to be checked at game-state/UI phases; endpoint-only effects themselves are phase 3 behavior.
- Implementation contract: see ARCHITECTURE.md section 9. No rule decisions beyond the approved graph/movement and a rendering-independent radius (0.45) were needed. The application will provide the uniform random word source later.

Phase 2 local verification complete. Next: GitHub CI verification and Michel's acceptance before beginning phase 3.

CI (775558d, GitHub Actions run 48390584087): SUCCESS. Clean npm ci, all checks/build, engine coverage gate, browser installation and both Playwright smoke projects passed. The remote Git tree was verified equal to the locally tested staged tree. Physical iPad acceptance remains a later phase. Phase 2 technical verification complete; phase 3 awaits Michel's approval.


## Phase 3 — Game engine, players and application contracts (2026-12-09)

Michel authorized phase 3. Implemented pure game-state transitions, stable player profiles, event-based statistics, and narrow provider/repository contracts. No UI gameplay implementation, actual question bank, IndexedDB, offline caching or deployment.

TDD evidence:
- Initial RED: `tests/unit/game.test.ts` and `tests/unit/players.test.ts` failed with missing game/profile modules; all 379 previous tests passed. Initial GREEN: 419 tests passed.
- Further RED: tests rejecting unsupported/invalid commands and malformed imported events failed; application suite failed because the provider contract module was missing. Implemented typed rejections, validation and provider resolution; GREEN 426.
- Regression RED: a restored caller-owned state was frozen by a subsequent transition. Replaced in-place recursive freezing with immutable copying of non-frozen plain records/arrays; added provider failure regression. GREEN 428. No test expectations were weakened. Typecheck, lint, formatting, production build and coverage passed.
- Exhaustive 64 final verdict sequences: every possible binary sequence of length six, tested to its independently counted stop (third correct/fourth incorrect), in a noncanonical category order; complete quick and classic games via legitimate moves. Tested final retry, fresh attempt ID, shared positions, reroll, traversal of special cells, already-owned stations, manual adjudication, source locks, reveal, stale revisions and abandonment. 100 generated replay/snapshot/conservation trials (fast-check seed 42).
- Event projections independently checked predetermined counts, rates, guest exclusion, rename stability, loss/win/abandon history, duplicate delivery/JSON replay, import conflicts, malformed events, and chronological history.
- Coverage from V8 LCOV: engine 228/228 lines (100%) and 266/266 branches (100%); game.ts 132/132 lines and 192/192 branches. Profiles 7/7 lines and 4/4 branches, statistics 76/76 lines and 84/87 branches (96.55%), application contracts 10/10 lines and 10/10 branches. Enforce a per-file 95% line/branch minimum across all three modules.

| Requirement | Tests (under tests/) |
|---|---|
| MOV-001–005, RULE-001–007 | unit/game.test.ts; phase 2 board and movement tests. Display and touch acceptance remain phase 4. |
| FINAL-001–006 | unit/game.test.ts: full quick/classic paths, all 64 outcomes, source/reveal, retry. |
| Q-001–004 | unit/game.test.ts, unit/application.test.ts: source boundaries, physical vs digital requests, fixed/mixed difficulty validation, provider errors and revision binding. Digital bank selection/weights remain phase 6. |
| PLR-001–004 | unit/game.test.ts, unit/players.test.ts, property/game.test.ts: identity, counts, projections, event merge/replay/conservation. Durable storage and import transactions remain phase 5. |
| SAVE-001–003 | unit/game.test.ts, property/game.test.ts: pending snapshot JSON round-trip and deterministic continuation; actual storage and recovery remain phase 5. |

Design choices detailed in ARCHITECTURE.md section 10: ordered participant list passed explicitly, started timestamp passed by caller, gamesPlayed counts all starts with separate finished/abandoned totals, source switching allowed before unresolved provider response but never afterward, final card IDs identify attempts. No rule or graphical design altered. Phase 3 local verification complete; remote CI and user acceptance pending. Phase 4 requires approval.

CI (aba7168, GitHub Actions run 48393536156): SUCCESS. Clean npm ci, typecheck, lint, format, all 428 tests, production build, all three coverage gates, browser installation and Chromium/iPad-profile WebKit infrastructure smoke tests passed. The remote Git tree matched the locally verified staged tree. The physical iPad and actual UI/persistence tests remain in phases 4–5. Phase 3 technical verification complete; phase 4 awaits Michel's approval.


## Phase 4 — Physical-card graphical prototype (2026-12-09)

Michel authorized this stage. Designed an original tactile French interface with a circular ivory/gold board, dark green background, six color/letter category symbols, numbered pawns, accessible destinations and responsive landscape/portrait layout. No external assets, network runtime dependency, advertisements, bank or permanent storage. Profiles and history are retained only during the current session, explicitly labeled. No deployment.

- RED: replaced the obsolete phase-1 placeholder test with nine interaction scenarios before writing the UI. All nine failed on the old neutral screen. GREEN after implementation and accessibility/test selector refinements: 436 tests passed.
- Additional RED/GREEN: text-size/keyboard test initially failed on missing text control; source/difficulty/duplicate-profile test initially failed on missing source statistics. Added those features; final 438 tests passed. Typecheck, lint, formatting, Vite production build and coverage gates passed. Tests still use the approved real engine.
- UI test scenarios: setup 1–6, manual/random order, empty name and duplicate profile validation, ordinary verdicts, shared cells, mastery/reroll/center selection, complete quick/classic games, arbitrary final order/used-category disabling, final failure and restriction, session profile statistics/rename/reselect, rule dialog, confirmed abandonment, keyboard destination, increased text and unknown physical difficulty. Existing 427 non-UI tests preserved.
- Coverage overall: 97.23% lines, 95.37% branches (UI included); prior engine and application/profile/statistics gates remain green. Local Playwright execution could not start either browser (binaries missing; system Chromium wrapper also lacks executable), so no local browser result claimed. CI runs three scenarios under Chromium and iPad-profile WebKit, including complete classic/quick games and responsive/inert-background checks. Successful CI should retain an artifact containing the built static files and screenshot(s), not a published site.
- Traceability: APP-001, APP-003–004, UX-001–003 and phase-4 portions of MOV/RULE/FINAL/Q-002/PLR in `tests/unit/infrastructure.test.tsx` and `tests/e2e/infrastructure.spec.ts`. Actual iPad testing, durable statistics, offline, digital question selection and source switch UI remain later gates; the source-switch rule is already engine-tested.

Local verification complete. CI and physical iPad acceptance pending; README.md documents a LAN test method. No phase 5 work started.

CI attempt 1 (f2bf047, run 48397117342): clean install, all checks/build and coverage succeeded; the browser installation step remained in progress for an extended period without available logs. Separate the build artifact from browser execution and bound the browser installation step to six minutes, so a working local-tested build remains downloadable independently of the browser runner. No application code changed in this retry.

CI attempt 1 eventually completed successfully: run 48397117342 (f2bf047), 438/438 Vitest tests, all checks/build/coverage, 6/6 Playwright tests (three Chromium and three iPad-profile WebKit), artifact upload succeeded. Artifact 16330737393 contains dist and both actual browser screenshots (expires 2026-12-23). Downloaded the artifact, verified its contents and visually inspected the iPad-profile screenshot. The application-code tree uploaded by CI matches the locally tested tree. CI-only follow-up 66e9515 (run 48398159685) has also passed install/check/coverage and the separate static build artifact upload; browser step pending at time of entry. No application code changed. Phase 4 technical verification succeeds on the tested commit; physical iPad acceptance remains outstanding, and phase 5 requires Michel's approval.

## Phase 5 — Local persistence, PWA and test deployment (2026-12-09)

Michel authorized phase 5. Added version-1 workspace validation, JSON backups, atomic IndexedDB repository (four object stores, CAS revision), durable game/profile/event/preferences storage and restoration, pause/resume, explicit destructive-action confirmations, and a retryable save-failure boundary. The UI does not advance a die/verdict until storage commit. No digital questions or source switch UI.

Test-first: workspace and IndexedDB tests specified before adapters, followed by a browser acceptance scenario for offline reload and a failed-write UI regression. Tests cover corrupted backups, duplicate/conflicting events, invalid snapshots, stale tabs, rollback on simulated write failure, full classic snapshot round trips and same-die retry. Production build generates three PNG icons and a scoped versioned service worker; cache status confirmed by the worker. Existing engine and statistics gates remain mandatory.

Deployment: manual CI workflow input `deploy_test` on main, upload and deploy only after all checks. No evidence of a live site yet: repository Pages settings require owner authentication. Local browser binaries are not installed; remote CI must execute the two browser projects. Physical iPad airplane-mode acceptance remains open. Do not begin phase 6 without explicit approval and report this limitation.

Phase 5 CI and publication verified: initial push 2c43fbf failed once under coverage because the retry test queried its dialog button before accessibility was ready. Corrected the test (8ff13ec); push run 48413680416 passed all checks, 464 unit/integration tests and 8 Chromium/WebKit browser tests (including offline restoration). After Michel approved GitHub Mobile authentication, Pages was configured to use GitHub Actions. Manual deployment run 48416782609 passed checks, browser tests and Pages deployment. Production URL https://michelbierlaire.github.io/trivialpursuit/ was opened and showed “Prêt hors connexion”. Only physical-card mode is available. Physical iPad installation and airplane-mode acceptance is still to be performed by Michel; phase 6 remains unauthorized.

## Phase 6 — digital pilot

Michel confirmed that the phase 5 iPad test worked and authorized the next phase. The 120-question original French pilot includes documentary references and balanced difficulty categories. Implemented after initial failing tests: pack validation, difficulty-filtered weighted selection, oldest-first recycling, reports, local history, final-card reservation, source switching, manual reveal and verdict, v1-to-v2 workspace migration and import/export. Library metadata is stored atomically in the existing IndexedDB meta store with game state and events, avoiding a database-store migration. Bundled pack is part of the versioned offline application assets; imports and usage are in the backup. Independent editorial/difficulty review and actual iPad phase 6 acceptance remain to be done; 600 questions are out of scope for this phase.
