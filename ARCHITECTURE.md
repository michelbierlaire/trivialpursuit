# Software architecture

Revision 1.7 — 2026-12-09 — proposed for final approval; no application code yet.

## 1. Architecture decisions

- TypeScript (strict, no unchecked indexed access), React, SVG, CSS and Vite; no backend and no runtime Python dependency.
- Installable PWA hosted on public GitHub Pages; all runtime assets bundled locally, no CDN/font/API calls during play. Use a project-relative base path and a service worker scoped to the deployment subpath.
- IndexedDB for durable local application data, with an explicit schema and transactions.
- JSON question packs and JSON Schema validation (Ajv or equivalent). No remote AI generation or account.
- Vitest + coverage, fast-check, React Testing Library, Playwright (Chromium and WebKit), ESLint, Prettier. Select compatible stable versions at infrastructure stage, pin a supported Node LTS via a version file, commit the package lock, and install in CI with npm ci. Exact versions will be selected and verified then, not guessed now.
- Source code and technical documentation in English; UI, questions and user manual in French.
- Public source repository: michelbierlaire/trivialpursuit. MIT proposed for original software, separate content license pending approval. Original game identity and assets.

## 2. Modules and dependencies

```mermaid
flowchart TD
 UI[React UI] --> APP[Application controller]
 APP --> ENG[Pure engine]
 APP --> Q[Question providers]
 APP --> PL[Player profiles and statistics]
 APP --> DB[Persistence ports]
 Q --> BANK[Question packs]
 DB --> IDB[IndexedDB adapter]
 PWA[Offline shell] --> UI
```

Engine has no React, DOM, storage, clock, network, or question-bank dependencies. It exposes pure functions on immutable serializable data. Application controller orchestrates random draws, providers and transactional persistence; UI dispatches explicit commands and renders read-only derived state. Providers and persistence implement narrow interfaces and can be replaced by in-memory test doubles.

Proposed folders: src/engine (board, movement, rules, state, random contracts), src/application, src/players (profiles, statistics, event projection), src/questions (schema, provider, digital, physical, selection), src/storage, src/components, src/screens, src/styles, data/questions, tests/unit, tests/property, tests/integration, tests/e2e, scripts, public, docs and .github/workflows. Do not scaffold anything until phase 1 approval.

## 3. Domain model and interfaces (conceptual, not code)

| Element | Contract |
|---|---|
| Board | Immutable vertex IDs, undirected edges, kind (center/ordinary/mastery/reroll), category where applicable, normalized coordinates. Validate IDs, symmetric adjacency, no self-loops or duplicate edges, connectivity and balanced categories. |
| Movement | Given board, start ID and die value 1–6, return unique legal destination IDs in deterministic order. Enumerate all depth-d non-backtracking walks, retaining previous vertex; no shortest-path assumption. Arrival effects apply only at destination, including center, mastery and reroll cells. A new roll starts with no previous-vertex constraint; traversal of the center is permitted. |
| Player | Stable participant ID, optional persistent profile ID, display name, pawn style, vertex ID, set of earned category IDs and in-game answer counts. |
| PlayerProfile | Stable local profile ID, display name, optional team designation, no online account. Guests use only game-scoped participant IDs. |
| GameEvent | Immutable event with game ID, monotonically increasing sequence, participant/profile ID, category, question source, difficulty if known, verdict or game result. |
| GameConfig | Mode, difficulty, players and order; stable IDs and schema version. |
| GameState | Active player, phase, positions, earned rewards, die if relevant, pending category/question/card snapshots, question source, final eligibility restriction, final results, winner, revision. |
| Command / transition | Accept an explicit action and expected revision, validate phase and preconditions, produce new state or typed rejection; invalid actions leave prior state intact. Random/provider results supplied as explicit inputs. |
| RandomSource | Injectable unbiased integer draw and deterministic seeded/scripted test doubles. Random outcomes persisted with their transition (no reroll on reload). |
| QuestionProvider | Resolve single question or complete six-category final card for a category/difficulty request, or return physical-card instructions. No provider determines scoring. |
| Repository | Read/write validated versioned snapshots and question history, export/import, migrate, return explicit failure. |

Canonical board definition follows SPECIFICATION.md. Vertex geometry is data; SVG must not define movement rules. A depth-first enumeration suffices for d ≤ 6; deduplicate only terminal destinations, not intermediate vertices. Use an independently constructed directed-edge reachability oracle for movement tests.

## 4. Finite-state machine

Phases: setup, await-roll, await-destination, await-category, await-question (provider resolution), await-reveal (digital only), await-verdict, final-await-category, final-await-reveal, final-await-verdict, game-over. Physical prompts bypass reveal. Explicit errors in provider or storage are application-level recoverable states, not turn outcomes.

- Roll: record face and legal destinations. Destination selection updates position and branches to reroll, category choice, single question or final card according to rules.
- Regular verdict: on correct answer grant missing mastery reward only on the corresponding station; quick victory takes precedence; otherwise await-roll. Incorrect: advance active player.
- Final: reserve a single card with one question per category (physical prompt represents one real card). Select any remaining category, record each verdict once, return to remaining categories until three correct or four incorrect. On failure, record center re-entry restriction and advance player; on success, game-over.
- Source switches only at safe boundaries (not mid-question or final card). The application can reverse the last verdict before the next gameplay command. Every command validates revision to reject duplicate/stale interactions.
- Persist exact pending question content and phase; no reselect on reload or bank update. Protect commands while a persistence transaction is in progress. Never silently continue on failed storage.

## 4.1. Player profiles and statistics

Approved independent `src/players` module. The engine remains responsible for in-game state and produces domain events from accepted transitions (including answer verdicts and game completion). The application controller supplies these events to the statistics module; the engine does not depend on it. Profiles have stable IDs independent of display names. Guest participants have game-scoped IDs, with no durable profile projection.

The statistics module exposes pure, independently testable projections from events: games played/won, correct/incorrect counts, global/category/difficulty rates, history and performance over time. Proposed calculation semantics are in SPECIFICATION.md (PLR-001–004). Physical-card difficulty is unknown, not inferred from game difficulty. Track source separately. Persist game snapshot, question history, events and any profile projections atomically; use game ID + event sequence as idempotency key and deduplicate imports. Profile projections can be rebuilt from durable events. Test name changes, guests, final answers, duplicate delivery, reload/replay, abandoned games and import conflicts.

## 5. Data contracts

Question pack: schema version, pack ID/version, title, language, license/provenance, questions. Question: globally stable ID, category enum, difficulty 1/2/3, prompt, canonical answer, accepted variants, optional explanation, source references (URL, title/publisher, access or verification date), tags, language, rights/provenance status. Validate every field, category/difficulty balance for official packs, stable IDs, normalized duplicate fingerprints and source presence. Semantic duplicates and factual accuracy require editorial review. Imported packs cannot overwrite IDs with different content without an explicit compatible pack-update procedure; reject conflicting imports atomically.

Selection: filter category/difficulty, exclude blocked questions, prefer globally unseen items; otherwise use oldest seen. Mixed mode selects among available eligible difficulty groups using 30/40/30 weights, renormalized for availability (without repeating while an unseen eligible question exists). Reserve the six digital final questions atomically and record each as used when displayed; unused reservations released when final ends. A discarded regular question is not silently replaced. Keep a monotonic local sequence for usage ordering, not wall-clock ordering.

Persistence: separate IndexedDB object stores for games, player profiles, game events, preferences, question packs, usage, reports and metadata; atomic transactions for game state, question usage, events and any persisted profile projections. Stable primary keys, snapshot format version and bank version. Exports contain relevant stores, schema version and export metadata; validate and migrate before replacing/importing; preserve prior data on failure. No loss on refresh or application update. Unsupported future versions rejected with a clear explanation. Browser eviction remains possible: user-controlled export recommended.

## 6. Presentation and offline design

- Approved original circular board geometry, with annular-sector outer cells and six radial branches, symbols and typography; players use distinct pawn styles and six independent mastery indicators. Screen adapts to landscape and portrait; touch targets large enough, overlapping legal positions accessible via a list alternative. Color alone is not sufficient.
- Question and final-card dialogs prevent accidental interaction with the board. Reveal only requested answer. Accessible controls, focus management, reduced motion and adjustable text size. Sounds optional, bundled locally if added.
- Manifest, icons, service worker, versioned app shell and official bank cache. Precache required assets; app reports offline-ready only after verified caching. Cache cleanup only after replacement is ready; retain current version during active play and offer update at safe boundary. No claim of offline support until real iPad mode-airplane acceptance.
- No external runtime dependencies or analytics; source references displayed offline as text, links optional when connected. Data export/import remains local.

## 7. Testing methodology (mandatory TDD)

For every behavior: derive acceptance tests from requirements; write tests first; run and observe RED for intended reason; implement minimal behavior; run GREEN including regression suite; refactor; rerun. Do not weaken tests to accommodate implementation. Document justified changes to tests/specs. Record test-first evidence in phase logs (test IDs, red result, green result, relevant commits). Prefer small coherent changes; broken intermediate commits need not be merged into main.

| Layer | Tool and objective |
|---|---|
| Unit | Vitest: deterministic board, walks, rules and transitions, rejection paths, selection and serialization. |
| Property | fast-check: independently checked reachability, invariants, state conservation, deterministic replay, round trips; persist failing seeds. |
| Integration | Vitest with test doubles and IndexedDB test adapter; full simulations and transaction failure paths. |
| UI | React Testing Library plus Playwright: semantic actions, accessibility and visual states. |
| E2E | Playwright Chromium/WebKit: complete games, storage restoration, offline cache and update scenarios. Real iPad manual acceptance is distinct. |

Exhaustively verify every (vertex,die) pair (55×6 = 330) against an independent walk oracle, all 64 length-six binary final sequences with the result decided after the sixth answer, category uniqueness/order and failure restrictions. Include invalid transitions and duplicate commands. Compare expected results derived from the specification, not implementation.

### Initial test specification (approved 2026-12-09)

No test files are created during phase 0. The following expected results are derived directly from the approved board definition, independently of the production implementation.

| Board invariant | Expected |
|---|---:|
| Vertices | 55 |
| Undirected edges | 60 |
| Ordinary vertices | 42 |
| Mastery stations | 6 |
| Reroll vertices | 6 |
| Center vertices | 1 |
| Center degree | 6 |
| Mastery station degree | 3 |
| All other vertex degrees | 2 |
| Connected components | 1 |

For starts at C, using the stable IDs from SPECIFICATION.md and i=0,…,5:

| Die | Exact destination set | Cardinality |
|---|---|---:|
| 1 | S(i,1) | 6 |
| 2 | S(i,2) | 6 |
| 3 | S(i,3) | 6 |
| 4 | R(6i) | 6 |
| 5 | R((6i±1) mod 36) | 12 |
| 6 | R((6i±2) mod 36) | 12 |

Test all 330 start/die pairs using independent expected adjacency and a boolean directed-edge reachability oracle (proposed detailed design): initialize directed edges leaving the start, and propagate for the remaining steps by allowing (u,v) → (v,w) precisely when w≠u. Collect terminal heads. Compare exact sets, not just counts. Construct expected adjacency independently from the specification, without calling the production board generator. Preserve these fixtures alongside exhaustive and property tests.

Initial player/statistics regression scenarios: a recorded verdict must be counted once after save/restore; a change of display name must leave the stable profile ID and prior history unchanged. Expand with predetermined expected counts, category rates, guests and final-card answers before implementation.

Quality gates: all tests pass, TypeScript checks and lint/format checks pass, 100% of behavior requirements have mapped acceptance tests (manual where genuinely device-dependent), at least 95% line and branch coverage for the engine. Coverage is complementary to test quality. CI must gate stable releases; no automated publication of incomplete work.

## 8. Deployment and outstanding decisions

Static GitHub Pages with GitHub Actions; build and test each change, deploy only explicit approved releases (including designated test builds). Verify platform setup/current tool versions at phase 1, and actual Safari behavior at phase 5. No repository settings changed in phase 0. Circular board geometry and its unchanged graph topology were approved on 2026-12-09. Movement clarifications (center traversal, endpoint-only effects, free initial direction each roll) were also approved on 2026-12-09. The initial test strategy and board/movement expected results were approved on 2026-12-09. Phase 1 still requires explicit authorization. Final approval still required for remaining transition details, contracts, licenses, and public name (name/content license may be deferred until publication).


## 9. Phase 2 implementation contracts

Implemented in `src/engine`, without React, browser APIs, storage or network dependencies:

- `board.ts`: `createBoard(): Board` constructs frozen serializable vertices and undirected edges; `validateBoard(board)` rejects invalid IDs, kinds, categories, coordinates, duplicate/self-loop/unknown edges, unbalanced categories and disconnected graphs. `neighborsOf(board, id)` returns sorted neighboring IDs. Category IDs and vertex IDs match the specification. Edges encode symmetry by construction; the independent tests verify the exact canonical layout. Geometry uses center (0.5, 0.5) and radius 0.45, leaving an adjustable margin.
- `movement.ts`: `legalDestinations(board, start, die)` implements recursive exact-depth non-backtracking walk enumeration. Results are distinct lexicographically sorted IDs. Invalid start IDs and noninteger/out-of-range die values throw. The supplied board is assumed valid. Intermediate cell types and occupancy are intentionally ignored.
- `random.ts`: `rollDie(nextWord)` consumes an injected uniform unsigned 32-bit integer source. Rejection of the four excess values eliminates modulo bias; invalid source words throw. The application supplies the actual random source later, together with transactional handling of the result.

The coverage workflow enforces 95% lines and branches for every engine file. The approved engine/board acceptance tests are independent of the production generator, with an explicit adjacency fixture and directed-edge dynamic-programming oracle. The state machine, profiles, event projections, persistence and presentation are not part of phase 2.


## 10. Phase 3 implementation contracts

- `src/engine/game.ts` implements `createGame(config)` and `transition(board, state, command)`. The caller supplies a unique game ID, a start timestamp (epoch milliseconds), an ordered participant list, mode, difficulty and source. Participant, pawn and non-guest profile identifiers must be distinct within the game. A setup screen may prepare/manual-order/shuffle the list in phase 4; the core accepts that explicit order.
- Every command includes the expected revision. An accepted command returns a new deeply frozen serializable snapshot and zero or more immutable events; a rejected command returns the exact prior state, a typed reason and no events. The engine performs no I/O. The caller must use the correct game ID when routing commands. The stage discriminant makes the pending data explicit.
- `await-question` represents an unresolved regular or final request; a provider supplies either a regular question snapshot or a complete final card. Source can change in await-roll, await-destination, await-category or unresolved await-question (also permits recovery from an unavailable provider); no source change is allowed once a question/final card has been bound. Digital snapshots carry actual difficulty, text, answer, variants, optional explanation and references, with reveal required before verdict. A physical snapshot carries category only; a physical final card has one attempt ID and represents a single real card. All final-card attempt IDs are retained in the game to reject reuse; they do not identify individual digital questions. The selected category and partial verdicts remain in the pending snapshot across serialization.
- An answer event includes participant ID, optional stable profile ID, category, source, actual digital difficulty if known, correctness and final flag. Start and terminal events delimit the game. Events have strictly consecutive game-scoped sequence numbers independently of command revisions. A winning verdict emits answer then completion; abandonment emits a terminal event without a winner. Final failure retains six rewards and requires an arrival outside the center before the next eligible return.
- `src/players/profiles.ts`: create/rename local profiles without changing their identifier. `src/players/statistics.ts`: merge events by game ID + sequence, reject conflicting payloads regardless of field order, and project counts, rates by category/difficulty/source, wins and ordered per-game history. Guests do not produce durable profile projections. `gamesPlayed` counts started games (including in-progress and abandoned); `gamesCompleted` counts wins/losses, and `gamesAbandoned` is separate. Empty denominators yield null. Final verdicts are included in ordinary answer counts. Event-stream validation is not a substitute for the full import/schema validation planned in phase 5.
- `src/application/contracts.ts`: provider ports for regular/final requests, `resolvePending` converts the asynchronous response into an explicit engine command at the original revision or a recoverable error (never modifies game state), and a storage port for revision-checked atomic snapshot/event/usage changes. Physical provider requests omit difficulty. No actual provider/bank, UI, repository adapter, transactional controller or persistence is implemented here. The upcoming application controller must scope responses to their game ID, persist successful batches before exposing them and handle provider reservation lifecycle.

Quality gate: at least 95% of lines and branches per file in engine, player and application modules. Actual phase 3 results and traceability are in PROGRESS.md.


## 11. Phase 4 implementation contracts

- `App.tsx` holds one in-memory session (game, accumulated events, profiles, message) with a revision-checked synchronous command adapter; it passes explicit die values from injected uniform random words to the engine and binds physical prompts without a question bank. Physical cards have unique attempt IDs. A ref guards duplicate callbacks and stale closures. No durable state, global network calls or PWA code.
- `screens/Setup.tsx` presents 1–6 participants, guests/new/existing profiles, mode, difficulty (not applied to physical cards), manual ordering and a Fisher–Yates random order. Distinct numbered pawn identities correspond to final order. Profile IDs are independent of names; ID creation uses 128 random bits to also support temporary HTTP LAN testing.
- `components/Board.tsx` renders the original canonical graph as SVG, with annular sectors, radial branch nodes, distinct mastery/relance markers, colors plus letter symbols, and numbered pawns offset on shared cells. Geometry and destinations originate exclusively from the engine. Legal destinations are keyboard-operable on-board and duplicated as large native buttons.
- `screens/GameScreen.tsx` presents active player, die, legal destinations, rewards, per-game answer counts, physical prompts, final card category/status and victory/failure. Native modal dialogs and an inert background protect oral/manual adjudication. The workspace stores the state before the latest verdict so it can replay that verdict and replace the affected events in one transaction. Rules and profile statistics are available between prompts, abandonment requires confirmation.
- `screens/Statistics.tsx` projects session events using the independent stats module, supports profile rename and shows history and rates by category/source/known difficulty. Guest data are not projected.
- `styles/game.css` supplies an original green, ivory, gold and muted category palette, responsive landscape/portrait presentation, increased text-size setting, focus indicators and reduced-motion handling. Letter symbols are an original, unambiguous interim visual choice; all category names also appear in text.
- CI produces browser-tested static files and screenshot artifact for manual acceptance. The prototype is intentionally session-only; no website is deployed. iPad manual test via local HTTP is documented in README.md. Phase 5 is responsible for storage transactions, migration, offline caching, installation and authorized deployment.

## 12. Local workspace and offline application (phase 5)

The workspace is the unit of durable consistency: versioned metadata (active game, workspace revision, preferences and notice), game snapshots, player profiles and append-only logical game events. The IndexedDB adapter uses four object stores in one read/write transaction, with a compare-and-swap workspace revision to reject stale tabs. A failed commit does not replace the displayed snapshot; retry uses the same candidate, including its die and event sequence. The UI retains completed and suspended games, and switches the active identity without altering history. A confirmed deletion removes that game's snapshot and its events; confirmed backup replacement replaces the whole workspace, not a partial merge. Import validates the schema, references, active phase, die destinations, event identities/sequence and per-player category counts before a transaction. This is format version 1: reject unsupported versions explicitly; add migration paths and tests when introducing a new format. The physical-only UI is the current scope.

The production build generates icons and a content-hashed service worker using the final build files. Cache namespace includes the installation URL scope, and all essential assets must install successfully before activation. The app confirms cached content through the active service worker before reporting offline readiness. Updates wait for the previous clients, or for an explicit update action on the setup or finished-game screen. IndexedDB and Cache Storage belong to the device/browser installation; users must export backups to guard against browser eviction. No central runtime service, analytics, advertising or account.

GitHub Actions can publish the checked artifact on explicit manual dispatch from main after the regular tests succeed. A repository administrator needs to enable the GitHub Actions Pages source. Real-device acceptance is obligatory before phase 6.
