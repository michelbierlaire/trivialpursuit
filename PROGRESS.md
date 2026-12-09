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
