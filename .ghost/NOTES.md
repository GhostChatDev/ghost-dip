# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Upgrade 1 only: recorder writes daily files with compression and disk cap; replay.mjs runs same decision code over recorded data; test shows replay equals live paper trades; desk shows record size; old and new tests pass in GitHub check; plan.md explains it; PR lists what wasn't tested

## Done
- Feed fix: logs instead of getTransaction, Pump-only events, FEED BLIND (PR #25, tests first)
- feed-check.mjs: 60 s real-feed check, no trading
- plan.md notes for the feed fix

## Left
- (none)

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
