# Development roadmap

Revision 1.7 — 2026-12-09. Phase-by-phase authorization; each phase must be accepted before the next. No production code during phase 0. All application behavior follows test-first RED/GREEN/REFACTOR (see ARCHITECTURE.md), including regressions and acceptance tests. Tests must originate from requirements, not the implementation.

| Phase | Deliverable | Acceptance gate |
|---|---|---|
| 0 | Specification, architecture, roadmap, progress log; original board topology and domain/data contracts | User approves documents and outstanding design choices needed for phase 1. No code or infrastructure. |
| 1 | Repository structure, Node/TypeScript/React/Vite setup, npm lock, testing/lint/format scripts, GitHub Actions | Reproducible installation/build/checks and initial test harness; CI verified. No gameplay implementation. |
| 2 | Pure board and movement module | Tests written first; validate all 55 vertices and 60 edges, balance, connectivity and symmetries, all 330 start/die pairs against an independent oracle, legal/illegal paths and invalid inputs. |
| 3 | Pure game engine, player/statistics projections and application contracts | Test-first state machine, turn, station, reroll, center, no undo, quick/classic rules, all 64 final outcome sequences with the result decided after the sixth answer, source switching, deterministic simulations and independent profile/statistics projection tests; engine line/branch coverage ≥95%. |
| 4 | Original graphical prototype with physical cards | Touch-first UI, accessibility, player/profile setup, guests, statistics display, board, dice, destinations, physical prompts and final card; playable complete game in browser; user validates on iPad. |
| 5 | Persistence + offline installation + approved test deployment | IndexedDB (including profiles and statistics), automatic snapshot, imports/exports/migrations, safe update, manifest/cache and offline-ready indicator; complete physical game on actual iPad in airplane mode, reopen and restore. |
| 6 | Digital question system + 120-question pilot | Schema, import, selection, history, reports, digital cards and source switch; tests precede code; each pilot answer verified and user approves sample quality/difficulty. |
| 7 | Beta / stable 1.0 with at least 600 questions | Complete editorial validation plus all functional, integration, coverage, CI and real iPad acceptance; manual/technical docs; explicit approved stable release. |
| 8 | Iterative expansion to 6,000 questions | Balanced validated packs, provenance and duplicate review; publish only validated content, independent of engine changes. |

## Traceability plan

Initial board/movement and player/statistics test strategy approved on 2026-12-09; see ARCHITECTURE.md for the expected values. Planned test suites (not created yet). Every individual ID in SPECIFICATION.md must have explicit test/acceptance evidence before release. Extend this matrix during test design, keeping identifiers stable.

| Requirements | Planned test or acceptance area |
|---|---|
| BRD-001, MOV-001–005 | board, movement, initialization, legal destination UI |
| RULE-001–007 | ordinary/mastery/reroll/center/turn rules, duplicate command rejection, manual verdict UI |
| FINAL-001–006 | quick victory, final sequence, order, reservation, failed center restriction |
| Q-001–004 | provider contracts, physical game, reveal, mixed difficulty |
| Q-005–006, Q-008 | editorial checklist, provenance, balance, schema and duplicate checks |
| Q-007, Q-009 | selection, history, exhaustion, import/export reports |
| PLR-001–004 | profile identity and guests, in-game counts, event projections, rates, final verdicts, exactly-once accounting and restoration/import |
| SAVE-001–003 | transaction, snapshot, round-trip, migrations, interruption/update |
| APP-001–004, UX-001–003 | setup, layouts, accessible controls, no runtime networking, local statistics, deletion confirmation |
| OFF-001 | PWA, precache, real-device installation and airplane-mode acceptance |

## Phase review template

1. Confirm requirements and scope for this phase, including unresolved choices.
2. Present planned tests and independently established expected outputs before implementation.
3. Record RED evidence, then GREEN/regression and refactoring results.
4. Provide coverage, CI status, limitations and user acceptance evidence as applicable.
5. Update all affected documentation and PROGRESS.md. Stop at gate until user approval.

## Release checklist

- All functional requirement IDs mapped to passing tests or documented manual acceptance; 95% engine line/branch coverage; zero type/lint errors; all automated tests green.
- Real iPad: complete physical/digital and quick games, up to six players, final success and failure, source switch, Safari home-screen installation, airplane mode, restoration and upgrade.
- Official bank contains at least 600 independently checked original questions and clear provenance/license; public game name and code/content licenses agreed.
- User and developer documentation, changelog, build/release procedure, versioned export/import instructions and offline storage caveats.
- Explicit authorization to publish; GitHub Pages deployment verified. No external services or runtime AI dependency.
