# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Real trading works for the signed-in owner on the hosted site under the same locks; a USDC buy can be prepared, signed in the wallet and recorded from its on-chain receipt; WalletConnect button exists when a project ID is set; tests, check_ci and check_app pass on the last commit

## Done
- (none)

## Left
- Fix 1 and 2: wallet address read for WalletConnect, mainnet network value (in progress)
- Fix 3: hosted desk boots with a saved real position and keeps managing it
- Fix 4: AI key endpoint accepts only the owner's wallet session
- Tests for the four fixes, then check_ci and check_app

## Decisions
- AI on the server is switched on with GHOST_AI=on, with the same $0.10 cap and key checks as `ai on`.
- Host: Render (a Docker server with a disk, about $7+/month on your own account). I can't sign up or pay for you.
- Paper only. Real money stays off, same as now.
- Public visitors can watch but can't press Start/Stop. You control it with a secret admin key.

## Files touched
- Dockerfile
- assets/vendor/solana-web3.min.js
- assets/vendor/walletconnect-solana.min.js.1
- assets/vendor/walletconnect-solana.min.js.2
- assets/vendor/walletconnect-solana.min.js.3
- assets/vendor/walletconnect-solana.min.js.4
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
- tests/deskpage2.test.mjs
- tests/fills.test.mjs
- tests/hosted.test.mjs
- tests/hostedlock.test.mjs
- tests/mode.test.mjs
- tests/review2.test.mjs
- tests/review3.test.mjs
- tests/rules.test.mjs
- tests/smart.test.mjs
- tests/traders.test.mjs
- tests/usdc.test.mjs
- tests/usdcdesk.test.mjs
- usdc.mjs
- usdcdesk.mjs
- zone.mjs
