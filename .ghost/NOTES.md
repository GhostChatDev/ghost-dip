# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
the live terminal page uses the Vercel desk's colours, type and card style at desktop, tablet and phone with no failing browser check; I say plainly why live trades were not arriving and what I could not test

## Done
- Read the Vercel desk's colours, type and card style
- Restyle the live terminal page (index.html) to match the desk
- Paper bot: when the chain refuses the top coin, try the next coin
- Live terminal: per-coin trades from Solana's public socket, no key
- Finish the notes and run the GitHub checks

## Left
- (none)

## Decisions
- Finish and check B1 before starting the next build step.
- Keep the existing web stack and live trading unchanged.

## Files touched
- .github/workflows/ghost-screenshots.yml
- deskpage.mjs
- engine.mjs
- feed.mjs
- ghost-scratch/why.mjs
- ghost-speak-web.html
- index.html
- net.mjs
- runner.mjs
- safety.mjs
- strategy.mjs
- tests/backfill.test.mjs
- tests/confirm-grace.test.mjs
- tests/safety2.test.mjs
- tests/safety3.test.mjs
