# Handoff: Ghost Dip

Written 26 December 2026 (UTC) for the next Claude session, on another account. Read this file and the top of `JOURNAL.md` first.

## Start on the new account (for the owner)

1. Connect GitHub at https://claude.ai/connect-github. If it asks, install the Claude GitHub App for the repository `ghost-dip`.
2. Start a new cloud session in Claude Code and choose the repository `GhostChatDev/ghost-dip`.
3. In that session, open the cloud environment menu in the title bar, tap **Edit**, then **Network access**: choose **Limited**, leave **Allow package managers** ticked, and put these under **Allowed domains**: `ghost-dip-desk.onrender.com`, `ghostchatdev.github.io`, `api.jup.ag`, `dev.jup.ag`, `www.gmgn.cc`, `gmgn.ai`, `openrouter.ai`, `pumpportal.fun`, `api.mainnet-beta.solana.com`, `api.dexscreener.com`, `fomo.family`, `api.fomo.family`, `frontend-api-v3.pump.fun`, `api.geckoterminal.com`, `api.hyperliquid.xyz`.
4. First message: "Continue my project ghost-dip. First read HANDOFF.md on the branch claude/relaxed-goodall-11g0hy, then the top of JOURNAL.md. Keep the rules in it. Practice money only."

Render, the page, the practice money and the keys stay as they are: they hang on GitHub and Render, not on the Claude account. What does not come along: this chat, Claude's memories, and the one test that is set to run on 28 December (next steps, 3).

For Claude: if your session has its own branch, start it from `claude/relaxed-goodall-11g0hy`, or from `main` once pull request 81 is merged.

## The owner

Not a coder. Uses an Android phone (the wallet app's browser) and a MacBook. Explain in short, plain words. Say what to tap when a setting is needed.

## What this is

- A trading bot with a web page, "the Desk". It trades with **practice money** only.
- Live page: https://ghost-dip-desk.onrender.com (Render, updates by itself after a merge to `main`). Site: https://ghostchatdev.github.io/ghost-dip/
- Code: Node 22, no packages. `desk.mjs` = the web server, `runner.mjs` = the bot, `deskpage.mjs` = the page, `watch.mjs` = what visitors see.
- Practices, next to each other, each with its own practice money: small coins (`wide.mjs`, `bigrules.mjs`), pools (`pools.mjs`), two bets on a fall (`falls.mjs`), and new in pull request 81: new coins with TP1 and TP2 (`newcoins.mjs`), a volume crash (`crash.mjs`) and follow the buyers (`flow.mjs`). Since 1 January also follow the callers (`callers.mjs`; its math is Rust: change `rust/ghostmath/src/lib.rs`, run `rust/build.sh`, commit `ghostmath.wasm` with it).
- On 26 December at 11:58 UTC the live page showed: small coins -$4.67 after 10 trades (3 won), pools +$11.29 after 3 closed pools, the two fall bets none finished. Far too few to judge anything.

## Where the work is

Pull request 81 (https://github.com/GhostChatDev/ghost-dip/pull/81) was merged on 26 December at 12:50 UTC; GitHub shows Render and the site deployed. A second session then worked on branch `claude/kind-cori-15iccr`: tests 48 and 49, and later the owner's changes of 26 December (rules 11, 14 and 15), waiting for a pull request and the owner's merge. Pull request 81 held:

- scanning coins from $8k;
- **TP1 and TP2**: in the coin pools (half out at 25% up, the rest at 50% up or back at the price it began with) and in the new-coin practice;
- the journal, this file, and the tests of 26 December (`research/jump-test`).

## The owner's rules (keep them)

1. Paper only. Do not touch the real-money code. Keep `TRADING_MODE` on paper. AI limit $10 a day, never higher.
2. Write the test first, see it fail, then fix it. Never weaken, skip or remove a test.
3. Before each push run: `npm test`, `node tests/terminal.test.js`, `node tests/pumpbot.test.js`, `node --test tests/phonebrowser.check.mjs`, and the browser script inside `.github/workflows/web.yml`. Also `tests/lookbrowser.check.mjs`, `tests/signinbrowser.check.mjs`, `tests/usdcbrowser.check.mjs`.
4. If a check goes red: find the last commit where it passed, see what changed, make it fail in your workspace, prove the cause.
5. Before changing or deleting a file, search for what else loads it.
6. Never print or commit keys, never ask for one in chat. If Render needs a setting, say what to tap.
7. Do not merge and do not force-push. Say when all checks are green; the owner merges.
8. A new pull request only when the owner asks.
9. At the end of each part: what changed, what passed, what could not be checked.
10. Show only the public wallet, never a private key. The page shows roles, never the names of AI models.
11. 10 SOL practice money ($610), 1 SOL a buy, at most 2 open in the main practice. After 50 finished trades with these rules that made money in total: 2 SOL for a coin over $60k, 3 SOL over $250k (26 December).
12. If a rule passes its test, put it live as practice. If not, keep trying.
13. Every new test goes into `JOURNAL.md`, with its pass mark written down **before** the run.
14. **26 December: "add tp1 and tp2. Thats the rule."** Take profit in two steps. Later that day, for small coins: "buy then exit once you got 8% or more". In the main practice a coin of $60k or less sells all at +8%; a bigger one in two steps (+8%, +16%).
15. **26 December:** both bets on a fall are switched off. Buy coins of $8k to $1M.
16. **26 December:** a rising price is the signal and does not block a practice buy (`chase` in `bigrules.mjs`). For later, when real money is turned on: "do quick double check then buy it". Not built: real money still buys only if the price did not fall and rose at most 2%.
17. **26 December:** a coin of $60k or less may cost 7% there and back (`smallFair` in `bigrules.mjs`), bigger ones 3%. At 450 MB the recording is cleared to its newest 20 MB (`record.mjs`).
18. **26 December:** "adjust the lowest buy 5k mc": Ghost Dip and the callout accounts buy coins of $5k to $1M. A coin of $5k to $60k: 1 SOL, sold all at +8%, out at -8% or after 5 minutes, at most 7% cost there and back, all safety checks. Real money keeps $8k to $15k.
19. **26 December:** practice accounts that buy callouts (`callouts.mjs`), apart from Ghost Dip. Judge them only by the pass mark in `JOURNAL.md`. On past prices "First call" failed (test 50), so the owner was advised not to pay for a key. The key `GMGN_API_KEY` goes into Render only, read-only, trading off.
20. **26 December:** only three quick models in the practice (`voters.mjs`): Trader (decides alone, buy and sell), Advisor (a decisions model, stands in), Reviewer (lessons, plan). No Grok, no X. Test a model before building it in.
21. **26 December:** new small-coin buys are off (`SMALL_BUYS`) until a rule passes its test. Before testing a rule on called coins, buy only after the first callout: else the data knows the future.
22. **27 December:** the owner switched new small-coin buys **on** again, in practice only, knowing the tested rules lost. Judge them by the pass mark in `JOURNAL.md` ("Small buys switched on again").
23. **27 December:** ideas from open-source bots are tested on our own coins first (test 55). Their code is GPL: take ideas, copy nothing. The pause after 3 stops is in; trailing stops and adding money to losers are not.
24. **27 December:** the owner aims at $10,000 a month. Say plainly what it needs (top of `JOURNAL.md`). A rule on hourly prices must also be tested entered 1, 2 and 5 minutes late (test 58) before it is called usable.
25. **27 December:** leverage was tested (test 59): everything at 10x went to zero. The owner chose 2x on the new-coin fall bet, a tenth of the account a bet (`NEWC2`), a live practice of the volume crash (`crash.mjs`), and small-coin buys off. Judge both by their pass marks in `JOURNAL.md`.
26. **31 December:** the owner asked to use math to make the bot better. Six textbook portfolios, a hedge for the fall bet and a rebuild of the best one (tests 60 and 61, `research/math`): none passed all marks. The one that came closest, FLOW, runs as practice on trial (`flow.mjs`, test 62). Do not change its settings before 180 days. Five faults that could stop the bot were fixed; the one left is that trade logs are never shortened.
27. **31 December:** the owner had the AI switched off for practice trades (`AI_PAPER=off`): "then try the pure math logic instead". A math formula picking jumps did not pass (test 63) and is not built in: the practices run on their rules. Real money's AI check is unchanged.
28. **31 December:** "well focus on pump fun. find a way to make it profitable". The launch curve was recorded trade by trade and tested (test 65, `research/math/CURVE-PASS-MARKS.md`): nothing passed. Formula and AI together (test 64) failed too. Prediction markets were looked into: no proven way for a small bot. Any new pump.fun test should leave out coins in which the wallet BwWK17cbHxwWBKZkUYvzxLcNQ1YVyaFezduWbtm2de6s trades.
29. **1 January:** "Follow the call out on pump fun". Tested on a public dataset (test 66): callouts in general lose 8% to 20%. One lead, frozen in `research/pump-callouts/README.md`, needs callouts of after 30 November 2026: pump.fun's Developer API has them ($10 a month and an identity check, the owner decides).
30. **1 January:** the owner asked to watch the callers' data and to build it in Rust with math. That is the practice Follow the callers (test 67), judged after 300 bets. Do not change its settings or its list of wallets before that. pump.fun's paid feed is not an option for following chosen callers: its terms (8.3d, 8.4) forbid tracking or targeting persons.
31. **1 January:** the owner set up a second Desk on Render, `ghost-dip`, and deleted it about half an hour later. The Desk is still `ghost-dip-desk` (https://ghost-dip-desk.onrender.com), with its old trades.
32. **2 January:** the owner: "turn it all on", "keep improving", "he see all call outs", "learn from lose and tweak it". Small-coin buys are on in `render.yaml` (practice). New: Pile-in (test 68), the list of what the callers buy, the card Who is winning? (`luck.mjs`). The lessons from the small coins' own trades failed (test 69): do not change that rule on a few trades. `research/pump-callouts/crowd.py` shows a gain that is not real; read test 68 before using it.
33. **2 January, afternoon:** "still losing, improve it, use blood language and superpowers". Blood (github.com/anomalyco/blood, pre-alpha) is used only to check the money math a second time (`blood/ghostcheck`), never on the server. The cause of the losses is looked for first: test 70 holds the callers' rule against what they really did.
34. **2 January, evening:** the two caller practices got a switch, `CALLER_BUYS` (Render, `off` stops new bets). It is on purpose not in `render.yaml`: a value there is put back at the next sync, over what the owner typed in Render. That holds for `SMALL_BUYS` too, which is `on` in that file: if the owner wants it off for good, change it there as well. An automatic brake was tested and not built (journal 71).

## What the owner wants

A win like the two in the pools card (+$12.60 and +$12.76) most of the time, "a sure win", by moving money from coin to coin. The goal is $100 in 4 hours.
**There is no sure win, and nothing tested comes near $100 in 4 hours.** Say so plainly. Never promise it.

## What the tests of 26 December say (journal, tests 33 to 47)

- The two pool wins were luck: on a fair list of coins, dead ones included, a coin rises 50% before it falls 20% only about 1 time in 5, and 95 of 100 coins that once reached $77k are now under $10k.
- No sign that can be seen beforehand picks the right small coin. 37 million settings were tried; the 3 best failed on new days. One of them won 87% of its trades and still made nothing.
- TP1 and TP2 win more often. On small coins they lose a little less than one target, but still lose. In the best plan below they win more often and earn a little less than no target at all.
- The second bet on a fall that runs live **failed** on six years of prices: 63% won, -0.37% a bet.
- Jumping every hour to the strongest coin loses. Jumping once a day by the last 7 days made money on average, but only through a few giant winners.
- 32 published claims were read at the source: nothing there makes money most of the time for a small outsider.
- **Best lead: bet on the fall of a coin 30 days after it was first listed, with TP1 and TP2.**

## The best plan

Now built as practice (`newcoins.mjs`). Do not change its settings, or the test no longer counts:

- a coin that was first listed as a future 30 days ago, is now lower than on its first day, and traded $1M in the last 24 hours;
- bet on its fall. **TP1: half out at 5% down**, then the stop of the rest goes to the entry price. **TP2: the rest out at 20% down**;
- stop at 50% up; everything out after 3 days; at most 5 open.

On 2025 and 2026, years it was not picked on: 275 bets, 73% won, +1.24% a bet after costs. A win makes about 5%, a loss about 9%, the worst lost 50%.

| Stake | A usual win | A usual loss | Worst bet | A month on average |
|---|---|---|---|---|
| $61 (1 SOL) | +$3 | -$5 | -$30 | about +$9 |
| $250 (4 SOL) | +$12.60 | -$22 | -$125 | about +$37 |

**Lately it made much less:** from June to November 2026 59 bets and +$9.56 in all at $61 a bet, so under $2 a month. December so far: one bet, -$0.40.

**It is a weak lead, not a proven one.** A second, separate check got the same numbers, and found: it only works around day 28 to 31; the average can still be zero; most new listings are now company shares, not coins; at 4 to 10 bets a month it takes years to prove.

## Next steps, in this order

1. Done: on 26 December at 14:48 UTC the live page loaded and all five practices were running (new-coin card: 947 coins, read through 25 December). Still to look at, signed in: the SCANNER card, because no small-coin trade had happened since 05:09 UTC.
2. Done: the owner had both older bets on a fall switched off (26 December). After the merge, check their cards are gone from the live page.
3. Done on 28 December: the three-day test ran and all four rules failed (test 22). Nothing is waiting on it.
4. Done: TP1 and TP2 are in the main practice account for coins over $60k (`paperReason` in `strategy.mjs`; real money still uses `exitReason` alone). The log gets one sale for the whole trade, so the lock on real money counts it as one.
5. Look at the new-coin card after 30 finished bets, in 3 to 8 months: a first look, not a proof.
6. Answered: no $5 buys; 1 SOL is the smallest. These exact rules have no test on past prices: watch the Ghost Dip card (it counts again from the merge).
7. When the owner is ready: make the repository private and keep only the page public.

Both ideas that were not tested yet have now failed: collecting the funding without a price bet (test 49) and the slow jump with a bet against the weakest coins beside it (test 48). No untested idea is left on this list.

## Traps

- The page is one template string: no backticks and no unescaped `${` in it. Its source must not hold the word "fresh".
- Binance's public price store can be read at `https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/`. A day's files come at about 8 to 11 UTC the next day.
- Hyperliquid listed only 8 new coins in 2026. GeckoTerminal answers about 18 questions a minute.
- Lists of coins that are still traded make every rule look better than it is. Keep the dead ones in.
- The store's monthly futures files go on printing a closed future's last price with no trade. Stop a test at the last hour with a trade.
- A high share of wins says nothing by itself. Look at the average after costs, and at it without the best trades.
- From this workspace only the REST part of the GitHub API works (`gh api repos/...`).
- What a visitor sees: `curl -X POST -H 'content-type: application/json' -d '{}' https://ghost-dip-desk.onrender.com/status`
- The owner's Default cloud environment now allows `ghost-dip-desk.onrender.com`, `ghostchatdev.github.io` and `api.geckoterminal.com`.
- The browser checks import Playwright; here it was linked at `/opt/ghost-check/node_modules/playwright` from `/opt/node-tools/node_modules/playwright`.

## Not checked

- The live page as the signed-in owner. Real money was never used. No AI key was used in these tests.
- Bets of the new-coin practice on the live server: its card has read the list, but has finished one bet only.
- 14 of the 50 published claims could not be opened.
