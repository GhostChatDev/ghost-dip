# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Each of the 5 review points is fixed or quoted as not a problem; related tests pass; check_ci is green on the last commit.

## Done
- (none)

## Left
- Read audit, desk page, and how paper fills are written (in progress)
- Fix the true review points with a test that fails first
- Run related tests, commit, check_ci

## Decisions
- Paper only. No price, balance, wallet or database code changes
- Tests go in a new file; existing tests and workflows are left alone
- The new checks are advisory: they show a verdict on the desk and never place, size or block an order
- X blocks robots (403), so I could not read the exact post: I will use the same author's desk rules found in search results (six separated seats, never approve y

## Files touched
- audit.mjs
- desk.mjs
- deskpage.mjs
- tests/audit.test.mjs
