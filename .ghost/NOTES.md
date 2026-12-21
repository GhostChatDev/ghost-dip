# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Upgrade 1 only: recorder writes daily files with compression and disk cap; replay.mjs runs same decision code over recorded data; test shows replay equals live paper trades; desk shows record size; old and new tests pass in GitHub check; plan.md explains it; PR lists what wasn't tested

## Done
- (none)

## Left
- Upgrade 1 tests first (fake data), show them failing (in progress)
- Build: strategy RULES, engine.mjs (shared path), record.mjs, replay.mjs, runner + desk wiring
- Show tests passing, run runner smoke, update plan.md
- Commit, new CI workflow for all tests, check_ci, PR notes (not tested list)

## Decisions
- Existing state.json is read as-is, never reset
- Free only: no paid services, no keys
- One PR per upgrade, as you said: this round does only upgrade 1, then stops
- Paper only: live mode, stakes, limits and the live gate stay untouched

## Files touched
- .github/workflows/paper-worker.yml
- plan.md
- replay.mjs
- runner.mjs
- tests/replay.test.mjs
- tests/replaycli.test.mjs
