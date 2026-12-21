# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
no sell quote means no buy (test); both quotes means fill at quoted buy price, not DEX Screener price (test); desk shows both quotes for the open position; every existing test passes

## Done
- (none)

## Left
- Read repo files and the Jupiter docs page (in progress)
- tests/fills.test.mjs with a fake quote API
- Quote client + engine/strategy change
- Desk shows both quotes for open position
- Run all tests, commit, check_ci

## Decisions
- A candidate with a missing or failed quote is skipped, with a logged reason
- Paper only; no real orders
- Quotes come from Jupiter GET /swap/v2/order (no key), read from the docs page first

## Files touched
- deskpage.mjs
- engine.mjs
- runner.mjs
- strategy.mjs
- tests/fills.test.mjs
