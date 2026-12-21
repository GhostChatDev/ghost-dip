# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
robust.mjs has one pure function that reads the paper log and returns {closes, tune, holdout, score, verdict, missing}; it uses whole cents and never guesses; tests/robust.test.mjs passes on exact numbers (0 closes, 1 close, luck-only scores under 3.0, a real edge scores over 3.0, holdout worse than

## Done
- robust.mjs: pair buys with sells (same as liveGate), split 70/30, whole cents, mean + standard error + t, verdict real/luck/failed/not enough, missing-journal-l

## Left
- desk.mjs + deskpage.mjs: put robust on the status and print one line with '-' when there are no closes (in progress)
- tests/robust.test.mjs: exact numbers for the six cases, plus taking the formula out makes the real-edge case fail
- Sandbox: run tests/robust.test.mjs, tests/safety.test.mjs, tests/desk.test.mjs, then check_app
- Commit to the ghost-code branch, run check_ci, fix what it names

## Decisions
- Paper only. No price, balance, wallet or database code changes
- Tests go in a new file; existing tests and workflows are left alone
- The new checks are advisory: they show a verdict on the desk and never place, size or block an order
- X blocks robots (403), so I could not read the exact post: I will use the same author's desk rules found in search results (six separated seats, never approve y

## Files touched
- desk.mjs
- deskpage.mjs
- robust.mjs
- tests/robust.test.mjs
