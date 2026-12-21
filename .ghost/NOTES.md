# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Owner signs in with a Solana wallet (signature checked on the server), then sends their own AI key that stays in memory; tests and CI pass

## Done
- Live portfolio: real profit curve, on-chain receipts, risk limits
- Service cards show their rule or prompt, plus YOU card
- Scan FOMO traders and Pump.fun traders

## Left
- USDC trading only: needs a real swap route, owner decision (in progress)

## Decisions
- AI on the server is switched on with GHOST_AI=on, with the same $0.10 cap and key checks as `ai on`.
- Host: Render (a Docker server with a disk, about $7+/month on your own account). I can't sign up or pay for you.
- Paper only. Real money stays off, same as now.
- Public visitors can watch but can't press Start/Stop. You control it with a secret admin key.

## Files touched
- Dockerfile
- auth.mjs
- desk.mjs
- deskpage.mjs
- engine.mjs
- ghost-checks.json
- mode.mjs
- plan.md
- render.yaml
- replay.mjs
- roles.mjs
- runner.mjs
- serviceRules.mjs
- strategy.mjs
- tests/auth.test.mjs
- tests/auth2.test.mjs
- tests/books.test.mjs
- tests/fills.test.mjs
- tests/hosted.test.mjs
- tests/hostedlock.test.mjs
- tests/mode.test.mjs
- tests/rules.test.mjs
- tests/smart.test.mjs
- tests/traders.test.mjs
- tests/usdc.test.mjs
- usdc.mjs
- zone.mjs
