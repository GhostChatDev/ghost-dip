# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Paper/Bot switch and bot panel show on the desk and stay off unless TRADING_MODE=live + owner sign-in + risk tick; /bot and /kill are owner only and tested with a fake network; bot limits checked before every order; no animation except graphs; RISKS.md, .env.example, render.yaml, README updated; rel

## Done
- Check the branch: run the bot tests again, see if runner.mjs and desk.mjs edits survived
- runner.mjs + desk.mjs: bot book, /bot and /kill routes (owner only), funds check; commit with tests
- deskpage.mjs: Paper/Bot switch, bot panel with limits, kill switch and risk tick, labelled USDC
- Remove all motion except graphs; new test file for it; handle locked tests/motion.test.mjs
- RISKS.md, .env.example, render.yaml, README: bot settings and a small live-test guide

## Left
- Wallet balance graph: the bot wallet's live USDC balance is the one moving thing (history in the bot book, line in the desk header and bot panel) (in progress)
- Run related tests, check_app, check_ci; look at screenshots; list what was not checked

## Decisions
- Bot is off unless the server has TRADING_MODE=live, the owner is signed in with OWNER_WALLET and the risk box is ticked. Small limits: 1 USDC a trade, 1 positio
- The bot engine files (botkey, usdcbot, botmode, books) on the PR #34 branch are the base. I trust them only after I run their tests again.
- The sandbox may have lost the uncommitted runner.mjs and desk.mjs edits, so I redo them from the notes if they are gone.
- tests/motion.test.mjs is a locked test that checks the motion CSS. Removing motion forces a new test file; the old motion tests that no longer fit will fail, so

## Files touched
- .env.example
- README.md
- RISKS.md
- audit.mjs
- botkey.mjs
- botrun.mjs
- desk.mjs
- deskpage.mjs
- ghost-scratch/hostile-1.test.mjs
- ghost-scratch/hostile-2.test.mjs
- ghost-scratch/hostile-3.test.mjs
- ghost-scratch/hostile-4.test.mjs
- ghost-scratch/hostile-5.test.mjs
- render.yaml
- runner.mjs
- tests/audit.test.mjs
- tests/botkey.test.mjs
- tests/botroutes.test.mjs
- tests/motion.test.mjs
- tests/walletlog.test.mjs
- usdcbot.mjs
- walletlog.mjs
