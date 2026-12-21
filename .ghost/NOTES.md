# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Visitors on a hosted desk get no bot data (test); the bot signs only a transaction whose instructions pass the check (tests that fail on a bad one); live feed removed; wallet balance graph and scrollable on-chain receipts card show; related tests, check_app and check_ci pass

## Done
- (none)

## Left
- Fix review 1: hosted /status hides bot wallet, balance and trades from visitors (owner session only) + test (in progress)
- Fix review 2: read the transaction's instructions before signing (allowed programs, no direct transfers, owner checks) + tests
- Desk page: remove the live feed; wallet card with balance graph; scrollable on-chain receipts card
- Update RISKS.md wording; run related tests, check_app, check_ci, see_app

## Decisions
- Bot is off unless the server has TRADING_MODE=live, the owner is signed in with OWNER_WALLET and the risk box is ticked. Small limits: 1 USDC a trade, 1 positio
- The bot engine files (botkey, usdcbot, botmode, books) on the PR #34 branch are the base. I trust them only after I run their tests again.
- The sandbox may have lost the uncommitted runner.mjs and desk.mjs edits, so I redo them from the notes if they are gone.
- tests/motion.test.mjs is a locked test that checks the motion CSS. Removing motion forces a new test file; the old motion tests that no longer fit will fail, so

## Files touched
- .env.example
- DESIGN.md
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
- tests/botprivacy.test.mjs
- tests/botroutes.test.mjs
- tests/motion.test.mjs
- tests/txcheck.test.mjs
- tests/txfixture.mjs
- tests/usdcbot.test.mjs
- tests/walletlog.test.mjs
- tests/walletview.test.mjs
- txcheck.mjs
- usdcbot.mjs
- walletlog.mjs
