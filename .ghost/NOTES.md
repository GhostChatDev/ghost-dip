# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Wallet graph draws /portfolio history with working range buttons and empty state; one 8% stop in code with test; FEED card shows real message age; desk refuses Start while bot is on (403, tested); layout clean at 390px and 1280px with every button working (check_app); all tests and checks pass on th

## Done
- One 8% stop + FEED age (strategy.mjs, desk.mjs, deskpage.mjs, new tests)
- Wire wallet graph to /portfolio with ranges + empty state (deskpage.mjs, new test)
- Bot-mode Start 403: locked test on main requires 200 + runner refusal — kept as is, explained
- Layout + buttons: check_app at phone/desktop, fix findings
- Docs update, full checks, see_app, final report

## Left
- (none)

## Decisions
- Paper mode stays the default; real USDC only after your explicit ok
- Render hosting costs money on your own account, so deploying is a step you approve
- The deliverable this round is the plan itself, saved in the repo; building it comes in following rounds
- The desk (runner.mjs --desk) is the one product; the four experiment pages stay separate

## Files touched
- BUILD-PLAN.md
- desk.mjs
- deskpage.mjs
- strategy.mjs
- tests/graphfirst.test.mjs
- tests/graphrace.test.mjs
- tests/onestop.test.mjs
