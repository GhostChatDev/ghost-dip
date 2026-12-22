# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
A daily paper report: what the bot's exit rules did, per exit reason and per UTC day, from the saved paper journal. Paper only.

## Done
- paper-report.mjs + tests/paper-report.test.mjs: report by exit reason and by UTC day, paper rows only, no network, nothing written (13 tests pass)
- PR #35 is merged into main (commit 6f90288). Its last review said "needs a person" for txcheck.mjs and usdcbot.mjs: read them before funding the bot wallet.
- Reviewed gap from PR #35: with the bot on, the shared admin link can still reach Start. runner.mjs canStart() refuses it, but the request reaches the runner first and answers 200. Reported, not changed.
- feed-check.mjs in the build sandbox: Verdict: FEED DOWN (portal DOWN not connected, rpc DOWN not connected, 0 trades in 20 s). The live feed is still not proven.

## Left
- Nothing from this task.
- Bot, still to do: on the hosted site a Start sent with the shared admin link still reaches the runner and gets a 200 answer. With the bot on, the runner refuses it (canStart in botmode.mjs), so the bot loop does not start. Refusing it at the desk with 403 is not done. That is access code, so it was not changed in this task.
- Bot, still to do: txcheck.mjs and usdcbot.mjs (the code that signs real swaps) are tested only against a fake Jupiter and a fake chain. Read them before funding the bot wallet.

## Decisions
- The report is a command (`node paper-report.mjs`), not a desk panel, so it does not touch the new desk page.
- Real SOL rows and bot rows are ignored and counted, never mixed into the paper numbers; no coin address, wallet or signature is printed.
- A buy while a position is open is reported as a problem and the first position stays the one that is paired, as the paper book is.

## Files touched
- paper-report.mjs
- tests/paper-report.test.mjs
- plan.md

## Earlier task (PR #35, merged)
## Goal
the router bug in the before-signing check has a test that failed before and passes after; hostile cases 2 to 5 all run and pass; the new desk page is seen in a real browser picture; the desk design matches the reference photo's look; the checks pass on the last commit

## Done
- usdcbot.mjs + tests/router.test.mjs: router gap fixed, committed alone
- tests/hostile1-5.test.mjs: all five hostile cases run and pass
- New desk page opened in a real browser: no errors, no sideways scroll
- deskpage.mjs: design to match the reference photo
- Final: full checks green on the last commit

## Left (state checked 2026-12-21, after PR #35 was merged)
- strategy.mjs/mode.mjs/audit.mjs: USDC option in step (strategy.mjs reads opts.usd), nextBot rules (botmode.mjs, used by runner.mjs), books check (books.mjs booksBot). Built. audit.mjs still reads the paper journal only; it has no bot check.
- runner.mjs + desk.mjs: bot book (runner.mjs botTick), /bot, /kill and /unkill for the owner's wallet session only (desk.mjs, tests/botroutes.test.mjs), funds check (runner.mjs reads r.funds). Built.
- deskpage.mjs: Paper/Bot switch and bot panel (#botsw, #botkill, #botack), no CSS motion (tests/motion.test.mjs). Built.
- RISKS.md (USDC bot section), .env.example (OWNER_WALLET, BOT_WALLET_SECRET, JUPITER_API_KEY, BOT_MIN_CLOSES), render.yaml, README live-test steps. Built.
- Run related tests + check_app + check_ci; look at screenshots. Done for PR #35.
- Still to do: the two bot items under "Left" at the top of this file.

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
- tests/irisrefuse.test.mjs
- tests/motion.test.mjs
- tests/router.test.mjs
- tests/startowner.test.mjs
- tests/txcheck.test.mjs
- tests/txfixture.mjs
- tests/usdcbot.test.mjs
- tests/walletlog.test.mjs
- tests/walletview.test.mjs
- txcheck.mjs
- usdcbot.mjs
- walletlog.mjs
