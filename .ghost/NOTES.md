# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
the router bug in the before-signing check has a test that failed before and passes after; hostile cases 2 to 5 all run and pass; the new desk page is seen in a real browser picture; the desk design matches the reference photo's look; the checks pass on the last commit

## Done
- (none)

## Left
- txcheck.mjs: router bug (failing test first, then fix, commit alone) (in progress)
- ghost-scratch: run hostile cases 2 to 5 and fix what fails
- See the new desk page in a real browser picture
- deskpage.mjs: build the design to match the reference photo
- Final: full checks green on the last commit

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
- design/reference.jpg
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
- tests/hostile1.test.mjs
- tests/hostile2.test.mjs
- tests/hostile3.test.mjs
- tests/hostile4.test.mjs
- tests/hostile5.test.mjs
- tests/motion.test.mjs
- tests/router.test.mjs
- tests/txcheck.test.mjs
- tests/txfixture.mjs
- tests/usdcbot.test.mjs
- tests/walletlog.test.mjs
- tests/walletview.test.mjs
- txcheck.mjs
- usdcbot.mjs
- walletlog.mjs
