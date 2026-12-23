# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Unsafe or unknown paper entries are blocked before AI review; a creator sale triggers a paper exit; replay, existing web checks and live trading behavior are preserved.

## Done
- Verify replay, feed coverage, and desk display findings

## Left
- Fix confirmed issues and add regression proofs (in progress)
- Run checks and report each finding

## Decisions
- Finish and check B1 before starting the next build step.
- Keep the existing web stack and live trading unchanged.

## Files touched
- .github/workflows/ghost-screenshots.yml
- deskpage.mjs
- engine.mjs
- feed.mjs
- net.mjs
- runner.mjs
- safety.mjs
- strategy.mjs
- tests/safety2.test.mjs
