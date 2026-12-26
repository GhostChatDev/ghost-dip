# Handoff: Ghost Dip

Written 26 December 2026 (UTC) for the next Claude session, on another account. Read this file and the top of `JOURNAL.md` first.

## The owner

Not a coder. Uses an Android phone (the wallet app's browser) and a MacBook. Explain in short, plain words. Say what to tap when a setting is needed.

## What this is

- A trading bot with a web page, "the Desk". It trades with **practice money** only.
- Live page: https://ghost-dip-desk.onrender.com (Render, updates by itself after a merge to `main`). Site: https://ghostchatdev.github.io/ghost-dip/
- Code: Node 22, no packages. `desk.mjs` = the web server, `runner.mjs` = the bot, `deskpage.mjs` = the page, `watch.mjs` = what visitors see.
- Practices that run on the live page, next to each other: small coins (`wide.mjs`, `bigrules.mjs`), pools (`pools.mjs`), two bets on a fall (`falls.mjs`).

## Where the work is

- Branch `claude/relaxed-goodall-11g0hy`, pull request 81 (https://github.com/GhostChatDev/ghost-dip/pull/81), open, waiting for the owner to merge.
- It holds: scanning coins from $8k, the journal, this file and the tests of 26 December (`research/jump-test`).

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
11. 10 SOL practice money ($610), 1 SOL a trade, at most 2 open in the main practice.
12. If a rule passes its test, put it live as practice. If not, keep trying.
13. Every new test goes into `JOURNAL.md`, with its pass mark written down **before** the run.
14. **New, 26 December: "add tp1 and tp2. Thats the rule."** Take profit in two steps.

## What the owner wants

A win like the two in the pools card (+$12.60 and +$12.76) most of the time, "a sure win", by moving money from coin to coin. The goal is $100 in 4 hours.
**There is no sure win, and nothing tested comes near $100 in 4 hours.** Say so plainly. Never promise it.

## What the tests of 26 December say

- The two pool wins were luck: on a fair list of coins, dead ones included, a coin rises 50% before it falls 20% only about 1 time in 5, and 95 of 100 coins that once reached $77k are now under $10k (tests 33 to 35).
- No sign that can be seen beforehand picks the right small coin. 37 million settings were tried; the 3 best failed on new days. One of them won 87% of its trades and still made nothing (test 36).
- TP1 and TP2 on small coins: wins more often (21% to about 30-40%), loses a little less, still loses (test 37).
- The second bet on a fall that runs live **failed** on six years of prices: 63% won, -0.37% a bet (test 40).
- Jumping every hour to the strongest coin loses. Jumping once a day by the last 7 days made money on average, but only through a few giant winners (test 41).
- **Best lead: bet on the fall of a coin 30 days after it was first listed, with TP1 and TP2 (test 44).**

## The best plan

Rule B6b, frozen. It passed all four marks on 2025 and 2026, years it was not picked on:

- a coin that was first listed as a future 30 days ago, and is now lower than 3 hours after it was listed, with $1M or more traded in the last 24 hours;
- bet on its fall. **TP1: half out at 5% down**, then the stop of the rest goes to the entry price. **TP2: the rest out at 20% down**;
- stop at 50% up; everything out after 3 days; at most 5 open.

275 bets, 73% won, +1.24% a bet after costs and funding. A win makes about 5%, a loss about 9%, the worst lost 50%. About 12 bets a month.

| Stake | A usual win | A usual loss | Worst bet | A month on average |
|---|---|---|---|---|
| $61 (1 SOL) | +$3 | -$5 | -$30 | about +$9 |
| $250 (4 SOL) | +$12.60 | -$22 | -$125 | about +$37 |

The average is small and can still be luck (90% range +0.3% to +2.1% a bet). It needs 30 or more practice bets on new days before anyone trusts it.

## Next steps, in this order

1. The owner merges pull request 81. Then look at the live page: it must load, and the practices must go on.
2. Build the new-coin bet with TP1 and TP2 as a practice of its own (own practice money), test first. Prices from Hyperliquid, like `falls.mjs`: a coin's first daily candle tells when it was listed. Card on the page and in the visitor view, like the fall cards. Needs 30 finished bets to judge.
3. Pools: TP1 and TP2 (half out at +25%, the rest at +50%), test first. On past prices this changes little, but it is the owner's rule.
4. Ask the owner whether to stop the two older bets on a fall: both failed their big tests (26 and 40).
5. After 28 December 18:38 UTC: run the three-day test, `research/forward-test/README.md`. Judge only by its four pass lines and write the result into the journal (test 22). The session on the old account is also set to run it once at 18:47 UTC; it only reports in its own chat.
6. Open question to the owner: use $5 a trade for coins under $60k (practice), and 1 SOL for bigger ones?
7. When the owner is ready: make the repository private and keep only the page public.

Ideas not tested yet: collecting the funding without a price bet (hold the coin and bet the same amount on its fall; B7 in `research/jump-test/futures/PASS-MARKS.md`); the slow jump of test 41 with a bet against the weakest coins beside it.

## Traps

- The page is one template string: no backticks and no unescaped `${` in it. Its source must not hold the word "fresh".
- Binance's public price store can be read at `https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/`. GeckoTerminal answers about 18 questions a minute.
- Lists of coins that are still traded make every rule look better than it is. Keep the dead ones in.
- A high share of wins says nothing by itself. Look at the average after costs, and at it without the best trades.
- From this workspace only the REST part of the GitHub API works (`gh api repos/...`).
- The owner must sign in on the live page to see the private parts; what a visitor sees: `curl -X POST -H 'content-type: application/json' -d '{}' https://ghost-dip-desk.onrender.com/status`

## Not checked

- The live page as the signed-in owner. Real money was never used. No AI key was used in these tests.
- Rule B6b on new days, and on Hyperliquid's own listing dates.
