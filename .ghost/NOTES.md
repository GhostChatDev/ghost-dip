# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
audit.mjs returns ok and a list of problems from the paper journal and open position, with no network; tests/audit.test.mjs passes and a broken journal fails each rule; the desk shows an Audit line; related tests and check_app pass; check_ci green on the last commit; no existing test, workflow, pric

## Done
- (none)

## Left
- audit.mjs: pure check of the paper journal (full line, reason, buy/sell order, same coin, time order, open position matches the last buy) (in progress)
- desk.mjs + deskpage.mjs: show one Audit line, green when clean
- tests/audit.test.mjs with exact cases; a mutated journal must fail
- Run related tests + check_app, commit, check_ci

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
