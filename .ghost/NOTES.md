# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
The logo shows in the desk header; profit, loss, scanning and button presses each have a small motion; motion uses only transform and opacity, stops for reduced-motion and hidden tabs; tests pass; check_ci green on the last commit.

## Done
- Read the desk page: logo, styles, where profit/loss/scan state is set
- Add the CSS motion and the small state hooks in deskpage.mjs
- New test file for the motion rules, run related tests and check_app
- Commit and check_ci

## Left
- (none)

## Decisions
- Paper only. No price, balance, wallet or database code changes
- Tests go in a new file; existing tests and workflows are left alone
- The new checks are advisory: they show a verdict on the desk and never place, size or block an order
- X blocks robots (403), so I could not read the exact post: I will use the same author's desk rules found in search results (six separated seats, never approve y

## Files touched
- audit.mjs
- desk.mjs
- deskpage.mjs
- ghost-scratch/hostile-1.test.mjs
- ghost-scratch/hostile-2.test.mjs
- ghost-scratch/hostile-3.test.mjs
- ghost-scratch/hostile-4.test.mjs
- ghost-scratch/hostile-5.test.mjs
- tests/audit.test.mjs
- tests/motion.test.mjs
