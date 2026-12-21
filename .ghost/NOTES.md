# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Owner signs in with a Solana wallet (signature checked on the server), then sends their own AI key that stays in memory; tests and CI pass

## Done
- Desk redesign (sticky bar, framed header, cards)
- Real trading toggle on the desk, SOL, risk tick, gate
- Wallet sign-in for the owner and the owner's own AI key

## Left
- USDC trading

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
- zone.mjs
