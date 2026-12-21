# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
The desk page has a sticky top bar, framed header, consistent cards with hover and focus states, readable on 390 px; every old id and text is kept so tests pass; check_app and CI pass

## Done
- Desk redesign (sticky bar, framed header, cards)
- Real trading toggle on the desk, SOL, risk tick, gate

## Left
- WalletConnect login and per-user AI keys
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
- mode.mjs
- plan.md
- render.yaml
- replay.mjs
- roles.mjs
- runner.mjs
- strategy.mjs
- tests/auth.test.mjs
- tests/books.test.mjs
- tests/fills.test.mjs
- tests/hosted.test.mjs
- tests/hostedlock.test.mjs
- tests/mode.test.mjs
- tests/smart.test.mjs
- zone.mjs
