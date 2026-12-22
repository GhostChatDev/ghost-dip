# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
paper-report.mjs prints per-exit-reason and per-UTC-day paper results from the saved paper journal; tests/paper-report.test.mjs calls it with made-up journals (sell with no buy, fees, day change, bot rows, empty) and passes in the sandbox and in the checks; the feed-check verdict is reported exactly

## Done
- runner.mjs + desk.mjs (read only): find where the paper journal is saved and how its rows look
- paper-report.mjs: closes, wins, net after fees per exit reason and per UTC day; paper rows only; no network
- tests/paper-report.test.mjs: call the report with made-up journals (sell with no buy, fees, day change, bot rows, empty)
- PR #35: read runner.mjs and desk.mjs for the flagged gap (shared admin link can start the armed bot)
- Feed proof: run node feed-check.mjs in the sandbox and report the verdict line as it printed

## Left
- plan.md + .ghost/NOTES.md: record what was built; commit, check_ci (in progress)

## Decisions
- "Daily report" means a per-UTC-day summary printed from the saved paper journal, not an emailed or saved file
- First version is a command you run (node paper-report.mjs), not a new desk panel, so it does not collide with PR #35's desk rewrite
- I do not merge PR #35; you do that
- Paper only: the report never reads bot or real-money rows and never uses the network

## Files touched
- paper-report.mjs
- plan.md
- tests/paper-report.test.mjs
