# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Each buy passes five DeepSeek steps (research, decision, risk, execution, exit plan) with numbers logged and real costs counted; a coin's text is sent only to the research step; a failing test shows the old code lacks it; the desk looks like the photo (header with balance, six-step flow, left servic

## Done
- (none)

## Left
- strategy.mjs: five DeepSeek roles (research, decision, risk, execution check, exit review) (in progress)
- desk.mjs: new trading-desk screen like the photo; traded coin only, scan list hidden behind a button
- Tests for the five roles and the hidden scan list; run all tests and GitHub checks

## Decisions
- Model access goes through an OpenAI-compatible gateway with keys on the server
- Paper trading first; real money stays off until you switch it on
- Plan only this round: no code changes, no pull request
- The exact DeepSeek model id is checked, not guessed

## Files touched
- AI-BOT-PLAN.md
- DESIGN.md
- desk.mjs
- deskpage.mjs
- roles.mjs
- runner.mjs
- strategy.mjs
- tests/gate.test.mjs
- tests/jev.test.mjs
- tests/roles.test.mjs
