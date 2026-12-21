# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Each buy passes five DeepSeek steps (research, decision, risk, execution, exit plan) with numbers logged and real costs counted; a coin's text is sent only to the research step; a failing test shows the old code lacks it; the desk looks like the photo (header with balance, six-step flow, left servic

## Done
- roles.mjs + strategy.mjs: Jev 1.16 decides (Decisions API), DeepSeek V4.1 Flash executes and does research, risk, exit
- tests/roles.test.mjs, tests/gate.test.mjs, tests/jev.test.mjs: check the new split; run every test
- deskpage.mjs: name the two models truthfully and show Jev's probability
- tests/deskpage.test.mjs: traded coin only, scanned coins hidden until the button; commit; check_ci

## Left
- The person must decide: Jev 1.16 or DeepSeek for the decision step (the tests and the desk name Jev today)

## Decisions
- Model access goes through an OpenAI-compatible gateway with keys on the server
- Paper trading first; real money stays off until you switch it on
- The exact DeepSeek model id is checked, not guessed
- When the $0.10 AI allowance is used up, the bot makes no new entry (it never buys without the five steps)

## Lessons (2026-12-21)
- Run every test: `node --test tests/*.test.mjs` (128 pass, 0 fail).
- The desk page is `deskpage.mjs`; `desk.mjs` only serves it and builds the data. Change the page there.
- A Jev step is a role with `jev:true` in `roles.mjs`; it calls `jev(ai,q,key,save,api)` in `strategy.mjs` (Decisions API `/api/v1/decisions`, not chat).
- The five steps: DeepSeek research, Jev decision, DeepSeek risk, execution, exit. A no at any step stops the rest.
- To see the desk: `node runner.mjs --desk` on your Mac. In the sandbox, a throwaway script in `ghost-scratch/` starts it with made-up data.
- Existing test files are locked: add new test files, never weaken an old one.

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
