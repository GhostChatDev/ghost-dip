# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Paper and Real stay labelled and Real cannot arm without the gates; buys stay $8k–$15k and sell from +20%; a coin in the buy zone is flagged only when a smart wallet is on it; the agent sees call count before a paper buy; checks pass

## Done
- (none)

## Left
- Finish 8k-15k buy and 20-80% sell so files agree (in progress)
- Add Paper/Real toggle that cannot arm live unless gates pass
- Set Ghost Dip + DeepSeek model id; key stays server-side
- Scan smart wallets; buy zone at $8k only if a smart wallet is on the coin
- Agent sees call count and decides; test and commit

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
- roles.mjs
- runner.mjs
- strategy.mjs
- tests/books.test.mjs
- tests/fills.test.mjs
- tests/hosted.test.mjs
- tests/hostedlock.test.mjs
- tests/smart.test.mjs
