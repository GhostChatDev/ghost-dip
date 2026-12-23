# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Unsafe or unknown paper entries are blocked before AI review; a creator sale triggers a paper exit; replay, existing web checks and live trading behavior are preserved.

## Done
- Read project rules and trace paper entries and exits
- Add the paper safety gate and desk status

## Left
- Test, commit and check B1 (in progress)

## Decisions
- Finish and check B1 before starting the next build step.
- Keep the existing web stack and live trading unchanged.

## Files touched
- .github/workflows/ghost-screenshots.yml
- engine.mjs
- feed.mjs
- runner.mjs
- safety.mjs
- strategy.mjs
- tests/safety2.test.mjs
