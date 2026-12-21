# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Paper and Real are labelled separately on the desk; Real cannot turn on without TRADING_MODE=live, the risks tick, and the 200-close gate; no real order is sent from here; AI model id is the published DeepSeek id and the key stays on the server

## Done
- Read live gate, wallet send, desk commands, model id

## Left
- Finish 8k-15k buy and 20-80% sell so files agree (in progress)
- Add Paper/Real toggle that cannot arm live unless gates pass
- Set Ghost Dip + DeepSeek model id; key stays server-side
- Test the toggle, commit, run checks

## Decisions
- AI on the server is switched on with GHOST_AI=on, with the same $0.10 cap and key checks as `ai on`.
- Host: Render (a Docker server with a disk, about $7+/month on your own account). I can't sign up or pay for you.
- Paper only. Real money stays off, same as now.
- Public visitors can watch but can't press Start/Stop. You control it with a secret admin key.

## Files touched
- Dockerfile
- desk.mjs
- deskpage.mjs
- engine.mjs
- plan.md
- render.yaml
- replay.mjs
- runner.mjs
- strategy.mjs
- tests/books.test.mjs
- tests/fills.test.mjs
- tests/hosted.test.mjs
- tests/hostedlock.test.mjs
