# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
paper-report.mjs prints per-exit-reason and per-UTC-day paper results from the saved paper journal; tests/paper-report.test.mjs calls it with made-up journals (sell with no buy, fees, day change, bot rows, empty) and passes in the sandbox and in the checks; the feed-check verdict is reported exactly

## Done
- (none)

## Left
- Read the real journal row shape (strategy.mjs paper(), runner.mjs save) and the existing ghost-scratch files (in progress)
- ghost-scratch/hostile-1.test.mjs: real state.json after paper trades, run the command
- ghost-scratch/hostile-2.test.mjs: buy coin A then sell coin B is a problem, not a close
- ghost-scratch/hostile-3.test.mjs: ISO date strings give a clear problem per line
- ghost-scratch/hostile-4.test.mjs: same command twice gives identical output, file unchanged
- ghost-scratch/hostile-5.test.mjs: empty paper log with a full bot log prints nothing from the bot
- Fix any real bug the cases find, re-run the cases, run the report tests, commit, check_ci

## Decisions
- "Daily report" means a per-UTC-day summary printed from the saved paper journal, not an emailed or saved file
- First version is a command you run (node paper-report.mjs), not a new desk panel, so it does not collide with PR #35's desk rewrite
- I do not merge PR #35; you do that
- Paper only: the report never reads bot or real-money rows and never uses the network

## Files touched
- ghost-scratch/hostile-1.test.mjs
- ghost-scratch/hostile-2.test.mjs
- ghost-scratch/hostile-3.test.mjs
- paper-report.mjs
- plan.md
- tests/paper-report.test.mjs
