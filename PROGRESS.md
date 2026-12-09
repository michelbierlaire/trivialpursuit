# Project progress

2026-12-09 — Phase 0 (documentation and final design review).

## Status

Public repository: michelbierlaire/trivialpursuit, default branch main. Repository metadata was checked and indicated push/admin permissions ; the direct Git checkout subsequently showed an initial README commit, preserved unchanged. API file creation returned HTTP 403; direct Git access was used to prepare the documentation.

Current deliverables: SPECIFICATION.md, ARCHITECTURE.md, ROADMAP.md and this log. No application code, test files, dependencies, CI workflows, release, question bank or website have been created in phase 0.

## Decisions accepted in discussion

Classic and quick modes; 1–6 local players/teams; elegant classic style; oral manual scoring; difficulty selected per game; both physical and digital questions, switchable in game; offline operation mandatory; public GitHub repository; 120/600/6,000 question targets; everyone starts at center; exact die moves, turns at intersections without U-turns, shared cells; free category selection at center before all rewards; earned stations behave as ordinary questions; final card of six independent categories in arbitrary order, win at three correct, fail at four incorrect, leave and return after failure; no undo. Tests before code (mandatory TDD).

## Design proposals awaiting approval

Original 55-vertex hexagonal board with six branches (not a commercial board copy); explicit movement/phase edge cases, safe question-source boundaries, question and persistence formats, TypeScript/React architecture, testing/coverage gates and phased roadmap. MIT for code is proposed, content license and public game name remain open. GitHub Pages is the proposed target. No external runtime services.

## Next action

User reviews phase 0 documents and confirms the remaining design choices. Only after explicit approval, begin phase 1 (infrastructure); verify chosen toolchain and CI configuration, without gameplay code. Before implementing each behavior, present its test design and observe the test fail for the intended reason. Stop at each phase gate.

## Evidence log

Phase 0: repository metadata and initial Git checkout verified. Documentation only. No tests run because there is no code or test harness yet. Record actual verification and test outcomes (not promises) in later phase entries.
