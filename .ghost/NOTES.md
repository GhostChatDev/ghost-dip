# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
the live terminal page uses the Vercel desk's colours, type and card style at desktop, tablet and phone with no failing browser check; per-coin trades come from Solana's public socket with no key; I say plainly what I could not test

## Done
- Read the Vercel desk's colours, type and card style
- Restyle the live terminal page (index.html) to match the desk
- Per-coin trades of a held coin now come from Solana's public socket (logsSubscribe), free and with no key
- Say on the page where the trades come from
- Check it in the browser at three sizes, save and run GitHub checks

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
- tests/safety2.test.mjs
- tests/safety3.test.mjs

## Lessons
- The browser check for the terminal is `ghost-speak-web.html`, run by the "Web dashboard checks" workflow (.github/workflows/web.yml).
- Its fake mints must be 44-character base58 strings: the page's chain socket watches them by address, and the fake log notice builds the address from base58.
- The fake log notice writes the token count at byte 105 with 1e6 scale, the same layout as pumplogs.mjs.
- The sandbox cannot reach wss://pumpportal.fun or wss://api.mainnet-beta.solana.com ("non-101 status code"), so the live sockets are checked only with fake sockets. A real check must be done on a phone or computer with internet.
- Command that runs the browser check here: `NODE_PATH=/opt/ghost-check/node_modules node` with the same script as the workflow step "Run browser checks".
