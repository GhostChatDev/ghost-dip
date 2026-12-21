# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Upgrade 1 only: recorder writes daily files with compression and disk cap; replay.mjs runs same decision code over recorded data; test shows replay equals live paper trades; desk shows record size; old and new tests pass in GitHub check; plan.md explains it; PR lists what wasn't tested

## Done
- Upgrade 1 record and replay (PR #25)

## Left
- Tests first for upgrades 4, 5, 6, 7 (show failing) (in progress)
- 4 rug.mjs + 5 books.mjs + 6 pause.mjs + ctx.mjs wired into engine, strategy step, runner
- 7 report.mjs: daily report card, alerts, desk panel
- plan.md, check_ci, final answer with What you asked

## Decisions
- Existing state.json is read as-is, never reset
- Free only: no paid services, no keys
- One PR per upgrade, as you said: this round does only upgrade 1, then stops
- Paper only: live mode, stakes, limits and the live gate stay untouched

## Files touched
- .github/workflows/paper-worker.yml
- desk.mjs
- engine.mjs
- feed-check.mjs
- feed.mjs
- net.mjs
- plan.md
- pumplogs.mjs
- record.mjs
- replay.mjs
- runner.mjs
- strategy.mjs
- tests/feed-check.test.mjs
- tests/feed.test.mjs
- tests/pumplogs.test.mjs
- tests/record.test.mjs
- tests/replay-review.test.mjs
- tests/replay-review2.test.mjs
- tests/replay.test.mjs
- tests/replaycli.test.mjs
