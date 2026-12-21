# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
tests/books.test.mjs passes and shows both books share the same tape and starting cash; node replay.mjs --from 2026-12-21 --to 2026-12-21 prints both books with closed trades, wins, net after fees, AI cost, and net after fees and AI cost; existing tests still pass; wallet.mjs, limits, exit rules, an

## Done
- Read engine, replay, roles, plan, tests
- Write tests/books.test.mjs first and see it fail
- Smallest engine + replay change for two books

## Left
- Desk shows both books from the same data (in progress)
- Run replay and tests, report real numbers

## Decisions
- Books are labelled Rules and Rules+AI, not the four books A to D in plan.md (those wait until their rules exist).
- Both books use the same starting cash and the same recorded tape; only the entry decision differs (rules vs rules plus AI).
- Replay uses recorded AI answers only and never calls the network.
- The desk shows the same two books from live paper state, still paper only.

## Files touched
- desk.mjs
- deskpage.mjs
- engine.mjs
- replay.mjs
- runner.mjs
- strategy.mjs
- tests/books.test.mjs
- tests/fills.test.mjs
