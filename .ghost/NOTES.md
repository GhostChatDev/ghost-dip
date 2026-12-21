# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Each buy passes five DeepSeek steps (research, decision, risk, execution, exit plan) with numbers logged and real costs counted; a coin's text is sent only to the research step; a failing test shows the old code lacks it; the desk looks like the photo (header with balance, six-step flow, left servic

## Done
- (none)

## Left
- roles.mjs + strategy.mjs: Jev 1.16 decides (Decisions API), DeepSeek V4.1 Flash executes and does research, risk, exit (in progress)
- tests/roles.test.mjs, tests/gate.test.mjs, tests/jev.test.mjs: check the new split; run every test
- deskpage.mjs: name the two models truthfully and show Jev's probability
- tests/deskpage.test.mjs: traded coin only, scanned coins hidden until the button; commit; check_ci
- Look at the desk in a browser against the photo and fix what is visibly wrong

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
- tests/deskpage.test.mjs
- tests/gate.test.mjs
- tests/jev.test.mjs
- tests/roles.test.mjs
