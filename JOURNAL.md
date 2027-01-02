# Journal

Every trading test, what was built and what was fixed, from the work of 23 to 26 December 2026 (UTC).

**Read this first**

- No rule here is a sure win, and none ever will be. The goal, to make $100 in 4 hours (at first it was 1 hour), has not been reached.
- Best lead so far: betting that a coin falls 30 days after it was first listed, with two profit targets, TP1 and TP2 (tests 44, 46 and 47). On two years of prices it was not picked on it won 73% of 275 bets and made 1.24% a bet after costs, about 75 cents on a $61 bet. The worst bets lost half of what was put in. That is about $9 a month on $61 a bet over the two years, but from June to November 2026 it was only $9.56 in all (59 bets). A second, separate check got the same numbers and called it a weak lead: it can still be luck. It is built as practice (pull request 81). Taken apart on 27 December (test 57): nothing improves it, it earned $230 on $610 in 23 months at 1 SOL a bet, and since April 2026 it makes only 0.51% a bet.
- The best lead before that, a bet on a fall after a 4-hour jump while Bitcoin is up (tests 27 to 31), failed on six years of prices: it won 63% of 5,229 bets and still lost money (test 40). The owner switched both fall bets off on 26 December.
- Second lead, only on paper: on futures, a coin that falls 3% in an hour with 20 times the usual trading goes on falling (test 58), but the gain is gone within two minutes.
- For a goal of $10,000 a month: the new-coin fall bet at 20% of the account a bet made about 2.9% a month in 2025-2026 and 0.9% since April. That needs an account of about $340,000 to $1.1 million, and these coins are too thinly traded for bets of that size.
- Small new coins lose whatever the rule: 95 of 100 coins that once reached $77k are now worth under $10k (tests 34 to 37).
- Buying on pump.fun's launch curve, at its real fee of 1.25% each way, loses too (test 65), and two of three new coins hold a robot that trades free coins against the buyers.
- The practice account lost $63.51 in 21 trades within an hour on 26 December. Every rule for buying small coins that rise, tested that day on real prices, lost too (tests 50, 52 and 53), and no model could pick the good ones (test 51). New small-coin buys are switched off.
- Buying what people call out on GMGN lost about 6 to 7% a trade on one day of callouts, and lost before costs too (test 50).
- The two ideas the handoff listed as not tested yet both failed (tests 48 and 49): betting against the weakest coins beside the slow jump, and collecting the funding with no price bet.
- No result here comes from a real trade. The numbers come from past prices, live price quotes, made-up test markets, practice money and published summaries. No real order was placed during this work.
- The scripts of tests 33 to 49 are in `research/jump-test`. Those of the earlier tests, and all price data, were kept outside this repository, in a temporary work folder, so they can be lost. The numbers were copied from the test outputs and were not run again for this journal.
- Failures are listed like everything else, so the same idea is not tried twice by mistake.
- When a new test is run, add it at the end of "Trading tests" with its pass mark written down before the run.

## Trading tests, in order

### 1. Real quote check of round-trip cost

- **Tested:** Live Jupiter quotes: buy, then sell back at once
- **Data:** Four real quote pairs that fitted the check; three others did not fit
- **Settings tried:** none (measurement)
- **Result:** Buy and sell back returned about 97.3% in the four quotes. It showed the pool fee was being charged twice in the paper books.
- **Verdict:** Bug confirmed and fixed (PR #49)
- **Weak points:** Very small sample; quotes, not fills

### 2. First market recording and entry funnel (24 Dec)

- **Tested:** How many new pump coins pass each buy rule
- **Data:** 10.7 minutes, 658 coins
- **Settings tried:** one rule set
- **Result:** Reached $8k-15k: 7. With 15+ buys: 5. Buys at least 2x sells: 2. Rise 0-60%: 0. Volume $500+: 0.
- **Verdict:** Rules passed nothing; judged too narrow
- **Weak points:** Short window

### 3. Replays of growing 24 Dec recordings, six entry rule sets

- **Tested:** Current rules ($8k-15k, rise up to 60%, 2x buys) against five looser ones
- **Data:** Recordings of 0.59 h (1,531 coins), 0.71 h (1,908 coins), 0.85 h (2,615 coins)
- **Settings tried:** 6 rule sets
- **Result:** 0.59 h: current 1 trade -16.1%; $8-15k up to 150% 1.5x: 3 trades, 1 won, -10.1%; any rise 1.2x: 14, 5 won, -10.6%; $4-15k up to 60% 2x: 8, 0 won, -44.4%; $4-15k up to 150% 1.5x: 23, 6 won, -22.8%; same at 1.2x: 27, 8 won, -18.6%. 0.71 h: current 2 trades, 1 won, -0.6% each; others -3.9% (4 trades), -8.8% (19), -30.9% (12), -21.3% (32). 0.85 h: current 2 trades -0.6%; up to 150% 1.5x: 4 trades, -3.9%; any rise 1.2x: 21, 8 won, -13.0%; $4-15k up to 60%: 15, 1 won, -30.6%; up to 150% 1.5x: 36, 9 won, -20.9%.
- **Verdict:** Every rule set lost
- **Weak points:** Under one hour of one day; very few trades for the narrow rules. An earlier look (33 minutes, 1,471 coins) had only 1 coin pass.

### 4. 96 rule-set sweep

- **Tested:** Buy rules by size band, rise limit, buy/sell ratio and exit pairs
- **Data:** 51 minutes, 2,615 coins (324 over $15k, 255 over $35k), split into two halves of coins
- **Settings tried:** 96
- **Result:** Best ($8-15k, any rise, ratio 1.5, +80/-20): 15 trades, 6 won, average +23.2% (halves +45 and +8.7). Ratio 1.2, +80/-20: 21 trades, 7 won, +10.4% (+29.8 and +0.8). $35-150k any rise 1.5 +80/-20: 14 trades, 5 won, +9.7%. Most looser rules with +20/-8 lost.
- **Verdict:** Used for the new buy rules (PR #66: no rise limit, 1.5 buys per sell, up to 3 coins)
- **Weak points:** 15 trades, could easily be luck; positive only with the wide +80/-20 exit; best of 96 picked on the same data; a later recording lost

### 5. Simulated market: does a full AI yes lead to a buy

- **Tested:** Buy path before and after the fix, in a made-up market
- **Data:** Simulated market, 4 runs each in the later round
- **Settings tried:** old vs new code
- **Result:** First run: 28 full yes answers, 0 buys. Later: old 54 yes, 0 buys; new 60 yes, 12 buys.
- **Verdict:** Bug confirmed and fixed
- **Weak points:** Made-up market; proves the code path, not profit

### 6. 25 Dec early live recording: funnel and exit sweep

- **Tested:** Several sell rules on the current entry, with and without the volume rule
- **Data:** 25 minutes, 1,100 coins (0.42 h; 262 coins at $3k+, 50 at $8k+)
- **Settings tried:** about 10 exit rules on 2 entry variants
- **Result:** Current entry, 7 coins: +20/-8/10m win 29%, average +6.1%, median -27.4%, without best -29.2%; +30/-15 +6.9%; +50/-15 0.0%; trail 5% +1.2%; trail 10% -6.1%; trail 15% -7.7%; +100/-20 -2.0%; hold 10 min -70.0%. No volume rule, 19 coins: +20/-8 -3.8%, +20/-15 -3.9%, +30/-15 -3.1%, +50/-15 -4.2%, trail 5% -1.2%.
- **Verdict:** No sell rule made money once the best coin was removed
- **Weak points:** 7 and 19 coins; 25 minutes

### 7. AI answer delay replay

- **Tested:** Buying after AI answers that take 5 to 60 seconds (all answered yes), against no AI
- **Data:** Same 0.42 h recording, 262 coins
- **Settings tried:** four delays plus no-AI variants
- **Result:** AI 5 s: win 0%, average -33.4%, 87% of buys lost to the price having moved; 15 s -46.1% (82%); 30 s -39.5% (81%); 60 s -46.5% (82%). No AI: 7.3 buys/h, win 12%, average -15.1% (64% lost). Size $5-20k +20/-8: 51.1 buys/h, win 29%, average -1.1%.
- **Verdict:** Waiting for the AI loses the coin; rules now buy at once and the AI works beside the trade (PR #72)
- **Weak points:** Very few coins behind the AI rows (1 coin)

### 8. Replay after 30 minutes and price-after-delay traces

- **Tested:** Old AI-first flow against buy-at-once rules; whether a coin still fits after a delay
- **Data:** 1,501 coins (about 30 minutes); 26 real coin records; simulator
- **Settings tried:** 3 flows; several delays
- **Result:** Old AI-first 60 s: 3.8 buys/h, win 50%, average -0.1%, without best -15.7%, 83% lost to price. New rules at once: 21.2/h, win 30%, -5.2%, without best -31.2%. $4-20k, 20 traders: 71.6/h, win 34%, -4.5%, without best -8.0%. Still a buy after 0 s: 2 of 12; after 4-15 s: 1 of 12; after 30-60 s: 0 of 12. Helper traces: still fits after 10 s 69% (8% within 0 to +2%), 30 s 56% (0%), 60 s 25% (0%, median price move -15%). Simulator approved coins that became buys: no wait 38 of 56; 15 s 17 of 46; 30 s 4 of 22; 62 s 17 of 94.
- **Verdict:** Speed fixes the missed buys, but every flow still lost on average
- **Weak points:** Short recording; small trace sample; a $0.50 AI limit also ran out in the simulator

### 9. Reading of published studies

- **Tested:** Whether published work shows a profitable rule for these coins
- **Data:** Search summaries of published work
- **Settings tried:** quoted: 416 variations on 1,411 coins; a 2,023-trade replay
- **Result:** 416 variations on 1,411 coins: none clearly made money. 2,023-trade replay: trailing 5% +3.1% against -27.6% for holding 30 minutes. Cost about 2.5%.
- **Verdict:** No solid published edge
- **Weak points:** Summaries only, papers not read; the author of the replay sells a bot

### 10. Proposed rules replay

- **Tested:** $4k-20k, 20 traders, +30/-15
- **Data:** One hour of real coins (first 25 minutes, next 32 minutes)
- **Settings tried:** proposed rules against the owner's rules
- **Result:** First 25 minutes about +2.5% per trade (slightly negative without the best coin); next 32 minutes about -6.4%. Over one hour about -6% per trade for the new rules and -8% for the owner's.
- **Verdict:** Loses
- **Weak points:** One hour; approximate figures

### 11. Real-market checks of the running bot and late-price fix A/B (25 Dec about 03:00-04:02)

- **Tested:** Whether real coins get bought, what creator-sold coins did, and a filter meant to speed up prices
- **Data:** Short live runs of a few minutes to 24 minutes
- **Settings tried:** filter on vs off
- **Result:** First 90 s to 6 min: 6 coins reached the size, none bought (4 buy ratio, 1 volume $66, 1 creator sold); 8 coins met the numbers, none bought. 6 creator-sold coins: 3 crashed (one from $8,000 to about $10), 3 went up. About 1 in 9 looks had a price too old. Filter A/B: prices too late 43% with it, 44% without.
- **Verdict:** Filter did not work and was removed. Reading newer-version transactions did work (old code read 3 of 6, new 6 of 6; PR #74).
- **Weak points:** Lateness measured on the test machine only; tiny samples

### 12. Market size and liquidity study

- **Tested:** How often coins of each size fall by half, and real round-trip cost by size
- **Data:** About 1 hour recording (799 coins at the 05:41 reading), each followed up to about 10 minutes; live quotes for cost
- **Settings tried:** size bands (measurement, no rules tuned)
- **Result:** Fell by half within 10 min: $4-8k 26% (164 coins, liquidity about $5k); $8-15k 52% (97, about $10k); $15-25k 58% (45, $16k); $25-45k 44% (18, $29k); $45-100k 27% (11, $51k). Later bigger-coin watch: none of 38 above $45k fell by half, 1 fell 15%; none of 31 coins above $100k rose 10%. $100 round trip about 6-10% on the smallest coins tried ($4-15k), about 1-4% above $60k.
- **Verdict:** Bigger coins are cheaper and safer but barely move; led to test accounts on bigger coins (PR #76, #77)
- **Weak points:** Small groups; about 10 minutes each; quotes, not fills; one quote pair read negative cost

### 13. Live Desk practice results (running account)

- **Tested:** What the deployed paper bot actually did
- **Data:** Live page readings on 25 Dec
- **Settings tried:** live rules
- **Result:** 2 trades: -$0.78 (-15.6%) and -$0.66, account $98.55. Later: owner's account 2 trades, 0 wins, -$1.45; new-rules account 9 trades, 3 wins, -$5.28 (one -15% stop sold at -53.4%); AI account 0 trades; AI asked about 5 coins for $0.07. First liked coin (64/100) lost 13.3%; the watcher's sell would have been 5% better. First Ghost Dip rule trades: +9.4% and -15.0%, account $98.28.
- **Verdict:** Losing
- **Weak points:** Very few trades. Owner's account: of 297 coins that reached size, creator confirmed 23; creator unknown 614 and sold 352 (counts of checks).

### 14. 88-minute replay for the $11k-500k rules (11:14-12:43)

- **Tested:** New rules, sudden pump with low liquidity, no-buy-rule, several sizes, buy ways and sell ways
- **Data:** 443 real coins, 88 minutes, all costs taken off
- **Settings tried:** 5 size bands, several buy ways, 5 sell ways (+15/-8, +30/-10, +40/-12, +80/-20, +8/-8); dozens of combinations
- **Result:** +15/-8: new rules 32 trades -7.1%; sudden pump low liquidity 27 trades -5.4%; no buy rule, low liquidity 228 trades -5.0%. $30-60k -1.9% on 10; $300-500k about even on 2. Best idea (20% jump in 2 min, +8/-5): +4.4% on 13 trades. An earlier 21-minute look: 4 pump trades all lost about 9%.
- **Verdict:** Loses; PR #78 was delivered with that stated
- **Weak points:** The one positive result is the best of dozens on 13 trades; cost about 5%

### 15. Ghost Dip entry rule: picked on one recording, fair-tested on a second

- **Tested:** Entry signals and exits chosen on recording 1, then run unchanged on recording 2
- **Data:** Two recordings of small coins made 25 Dec
- **Settings tried:** 10 entry signals x 6 exits = 60; on the second recording 9 other entries x 6 exits
- **Pass mark set before:** Make money on the second recording
- **Result:** First recording: 19 trades, 52% won, +2.6% per trade. Fair test: 33 trades, 42% won, -4.4%. All 9 other entries x 6 exits also lost. Cost about 5%; a -8% stop really ends about -16%; coins it would buy rose only about 1% on average. Test copies: rules only +6.2%, -11.9%, -6.5%; random stand-in votes -15.0%, -2.7%; later 8 trades 1 won, 9 trades 2 won, latest +4.5%. 9 of 12 yes-voted coins were not bought because cost was over 3%.
- **Verdict:** FAIL
- **Weak points:** The first result was most likely luck; the find script charges the $0.02 fee only once

### 16. Quiet coin then new high

- **Tested:** Coin quiet for 1 hour (under $500) that rises within 15 minutes to a new high
- **Data:** 31 small coins, about 7 days of price history
- **Settings tried:** 4 rise sizes, 5 sell ways
- **Result:** +10%: 26 cases, typical result 1 h later -4.5%; +20%: 15, -4.6%; +30%: 10, -8.3%; +50%: 6, -15.6%. All before about 5% costs. Typical best moment +3 to +6%; none doubled; all 5 sell ways lost.
- **Verdict:** FAIL
- **Weak points:** Small number of coins and cases

### 17. Very large small-coin rule search

- **Tested:** Rules and simple models on new small coins: 58 features, 7 entry modes, 124 exits, plus 288 ridge/logistic/tree models
- **Data:** Two recordings: first to train, second to test; 5 finalists frozen before the test
- **Settings tried:** 1,942,325 (about half of it a first pass thrown away for a look-ahead bug)
- **Pass mark set before:** Frozen finalists make money on the unseen recording
- **Result:** Train then test, average per trade: C1 30 trades +1.96%, then 24 trades -7.78%; C2 21 +3.76, then 24 -12.15; C3 26 +12.08, then 38 -9.33; C4 20 +3.38, then 19 -3.11; C5 21 +2.95, then 19 -7.06. Test dollars per hour: -5.9, -9.22, -11.2, -1.87, -4.24. Without the position limit: -3.63, -7.06, -6.75, -2.77, -3.98%. Buy-any +8/-8/300 s: -5.3% and -5.2%. Cost about 5.3%.
- **Verdict:** FAIL: all 5 lost 3% to 12% per trade
- **Weak points:** 19-44 test trades; one data feed, with price jumps of up to about 2500x

### 18. Costs and dollar-goal study

- **Tested:** Real cost by coin size, what $100 an hour would need, portfolio simulation, hindsight upper bound, triangle arbitrage
- **Data:** Live quotes and the recordings of one day
- **Settings tried:** cost bands, two exit/entry variants, 157 arbitrage checks on 97 coins
- **Result:** $5 market cost / all-in / breakeven: $11-30k 2.82/5.54/5.87%; $30-60k 2.70/5.42/5.73; $60-150k 2.54/5.27/5.56; $150-300k 2.22/4.95/5.21; $300-500k 1.74/4.48/4.69; coins over $100M 0.20% market, 2.98% all-in. $100 an hour needs +667% on money at work. Simulation, no jump rule: recording 1 30.7 trades/h, win 17%, -6.3% (+/-2.8), -$9.7/h; recording 2 -5.7%, -$10.6/h. With 15% jump: -2.6% (+/-6.7), 50% win; -4.0%, 36%. Perfect hindsight bound $178/h and $218/h. +8/-8 needs 86% wins. Arbitrage: 5 of 157 positive (3.2%), median -0.33%, best +0.96%, all tokenized stocks; with 1% bot fees 0 of 157. Coin round trips positive: 7 of 1797, 18 of 2257, 0 of 181.
- **Verdict:** Dollar goal not reachable with what was tested
- **Weak points:** Quotes, not fills; one holiday day

### 19. $5 a trade against 1 SOL a trade

- **Tested:** The same rule at two trade sizes, with measured price impact added
- **Data:** Both recordings
- **Settings tried:** 2 sizes x 2 recordings
- **Result:** Recording 1: $5, 18 trades, -2.6% each, -$2.30; 1 SOL, 5 trades, +11.7%, +$36. Recording 2: $5, 16 trades, -5.2%, -$4.17; 1 SOL, 5 trades, -5.1%, -$15.50.
- **Verdict:** Bigger size does not make the rule profitable
- **Weak points:** 5 trades at 1 SOL; price impact from a separate measurement

### 20. Week-of-prices rule search

- **Tested:** Dip, trailing and old-coin-crash rules; four finalists picked on one half and tested on the other
- **Data:** 162 pools; half A before a cut time (63 coins) to pick, half B after it (about 2 days) to test
- **Settings tried:** 1,828,456
- **Pass mark set before:** Positive on the unseen half; checked against random entries and without best trades
- **Result:** A (dip 20 with trailing): pick 55 trades +5.3%, test 115 trades, 31 coins, -3.9% (median -13.1; random -1.7; -$20/day). B: pick 54 +5.1%, test 97 trades -2.3% (median -8.9; random -1.2; -$16/day). C (old-coin crash): pick 54 +3.2%, test 31 trades, 13 coins, +7.4% (median +3.5; random +0.2; +$3.7/day; without best 3 +2.0; without best 3 coins 0.0; 95% range -1.7 to +17.2). D: pick 50 +2.7%, test 66 trades +1.4% (+$6.7/day; -0.4 without best 3). With careful fills: A -7.2, B -6.0, C +0.1, D -0.6. Approximation of that day's live rule: -4.5% (random -4.9%).
- **Verdict:** A and B FAIL; C and D unproven
- **Weak points:** A and B first showed +29.8% and +37.4% because of one broken-feed coin, removed after seeing it. C leans on one +148% trade, filled far above its +8% target (limited to the target, C makes +0.1%); of 864 nearby settings, 4% to 52% were positive depending on the data and how strictly fills were counted; on new coins A was -3.4% (14 trades). An independent checker reproduced the numbers exactly.

### 21. Outside trading ideas test

- **Tested:** Today's rule, only 48-hour-old coins, selling 25% below the top, and -8% or 10% below top
- **Data:** The two 25 Dec recordings (setup differs from the other tests)
- **Settings tried:** about 4 variants
- **Result:** Recording 1 / 2: today's rule -6.1% / -4.5%; 48-hour-old coins only 2 trades each; sell 25% below top -1.3% / -5.1%; -8% or 10% below top +7.7% / -0.5%.
- **Verdict:** No reliable gain
- **Weak points:** The +7.7% is one big winner; median about -10%

### 22. Saved three-day forward test of four rules

- **Tested:** Four frozen rules (A-D) on coins not yet seen in time
- **Data:** 298 coins listed; window 25 Dec 18:38 UTC to 28 Dec 18:38 UTC
- **Settings tried:** 4 frozen rules
- **Pass mark set before:** At least 30 trades on at least 15 coins; average above 0 after costs; still above 0 without the 3 best trades; random does as well fewer than 5 times in 100; holds with careful fills
- **Result:** Run on 28 December, on 294 coins with prices (1 left out for a broken feed, 3 with too little trading). Careful fills (usual fills in brackets): A 586 trades on 137 coins, 39% won, -7.07% a trade (-4.40%); B 488 on 137, 42%, -8.37% (-5.74%); C 217 on 94, 71%, -5.66% (-1.34%); D 393 on 132, 41%, -8.73% (-6.64%). Without the 3 best trades: -7.22, -8.57, -5.78, -8.98%. Random moments did as well in 0%, 0.2%, 0.1% and 3.3% of tries. With $610, 2 places and 1 SOL a trade: -$16.76, -$15.87, -$29.12 and -$15.73 a day. A second scorer written apart got the same trades, coins and averages
- **Verdict:** FAILED, all four. They chose better moments than chance, and still lost: with careful fills all four are below zero even before costs
- **Weak points:** Three days only; a minute without a trade has no price (the middle coin has one in about 8% of the minutes); costs are assumed, about 5% there and back, no real fills
- **Before the run:** Reference on 67 unused coins (usual/careful fills): A 115 trades -3.9%/-7.2%; B 97 -2.3%/-6.0%; C 31 +7.4%/+0.1%; D 66 +1.4%/-0.6%. Extra check on 136 new coins: the four rules +0.4% to -1.5% per trade. A 115-minute recording of bigger coins: typical 1-hour change under 0.5%.

### 23. Pool-fee (liquidity provider) study

- **Tested:** Putting money into trading pools for fees: entry conditions and exit rules, including moving to the highest-fee pool
- **Data:** 281 pools, about 10.6 days
- **Settings tried:** about 220,000 rule and exit combinations (14,400 entry conditions)
- **Pass mark set before:** Make money on unseen data and without the best 3 trades
- **Result:** Best on the selection half: 20 trades +$282 (+$33/day), 45% win, +$17 without best 3, but all 479 matching entries averaged -$4.89 per $305. Unseen: 3 trades +$104, $0 without best 3; 241 matching unseen entries -$21 per $305 (-7%); -$42/day extrapolated. All data: 24 trades +$214, of which fees $14; -$38 without best 3. Median 4-hour fees $0.10 (max $71); cost about 3.2% per move. Move to highest-fee pool: about -$510/day hourly, -$81 every 4 h. Independent rebuild: -$6.75 per entry over 1,730; 2-slot 22 trades -$257 (fees $13); 82% of reruns lose with 30% misses; one positive cell (48 h hold) +$3.95 (2-slot -$76).
- **Verdict:** FAIL: does not make money (a practice version was still built at the owner's request, PR #80)
- **Weak points:** Short history; a few outliers carry the positive totals

### 24. Big-coin price rules study (and published-evidence check)

- **Tested:** Hourly and 15-minute rules on big coins: dips, spot, cross-coin reversal and momentum, short after a jump
- **Data:** 23 coins hourly (about late May to 25 Dec); 15-minute data for 8 and 7 coins; split 65/35
- **Settings tried:** about 24,000 hourly and 27,000 15-minute (plus about 400 cross-coin each)
- **Pass mark set before:** Strict pick on the first part must win on the unseen part
- **Result:** Strict picks ($/day, pick then unseen): hourly +4.86 then +0.31; 15m dip +4.82 then -2.43; spot +4.43 then +2.54 (2 trades on one coin; -$121 without); cross reversal +5.77 then -8.78; momentum +12.7 then -9.9. 15m short after jump, unseen: 704 trades +0.15%, 55% win, +$4.76/day, $321, max drop $95; $73 without best 3; +$1.12/day without one coin; -$1.60/day at 0.3% cost; 1x $971 (15% drop), 2x $1434 (29%), 5x $2539 (60%). Second check: one bar late +0.013% or -0.043%; second price source -0.138% against +0.068%; -$0.25/day against +$2.77; one coin $180 of $321. Hourly version (jump z over 6 across 4 h, take 6%, stop 10%, 12 h): 60 trades in about 7 months, 47 wins, +2.36% each, $433 with $305 bets (about $2/day), $253 without best 10; 9 unseen trades +4.1%, 8 wins; other coins same moments -0.66%. Evidence check: no real evidence anything makes $100 in 4 hours; lending about $21-44 a year.
- **Verdict:** 15-minute rule FAILS; hourly fall bet survived only as a weak lead
- **Weak points:** Picked after seeing results from about 24,000; one coin gave $154 of the $433; only 9 unseen trades

### 25. Fall bet on the coins that can be bet against

- **Tested:** The same hourly fall rule on 17 of the 23 coins that have a futures market
- **Data:** Same history as the big-coin study
- **Settings tried:** 1 frozen rule
- **Result:** 23 wins of 30, about 2% a bet after estimated costs, about 1 bet a week, about 19 cents a day with 1 SOL. The detector matched the research jumps exactly. About 7 months would be needed to judge it live.
- **Verdict:** Weak lead; built as practice only
- **Weak points:** Same data that suggested the rule; estimated costs; 30 bets

### 26. Big never-seen test of the fall bet (rule written down before running)

- **Tested:** Frozen rule: z over 6, take 6%, stop 10%, 12 h, 2 open, on coins the rule had never seen
- **Data:** Futures data for 177 coins: 160 the rule had never seen and 17 of those it was found on; real funding rates applied afterwards
- **Settings tried:** 1 frozen rule, several reporting slices
- **Pass mark set before:** Average without the best 3 above 0 AND average above the 95th percentile of random entries; real funding checked after
- **Result:** PRIMARY (never-seen coins with $1M+ a day): 91 bets, 57% won, -0.86% per bet (without best 3 -1.09%); random mean -0.074, 95th percentile +0.319. Own 17 coins on futures: 31 bets, 74% won, +1.72% (without best +1.279); on $1M+ days only, 18 bets +0.05%, without best -1.12%. Never-seen any size: 339 bets, 66%, +0.48% (+0.436); $10M+: 20 bets -1.18%. With real funding: primary -0.87% (without best -1.10), -1.07% at 0.3% cost, -1.37% at 0.6%; any size +0.35/+0.15/-0.15%; own coins +1.74/+1.54/+1.24%. By daily volume: under $100k 57 bets +2.52% (81% won); $100k-1M 203, +0.20% (65%); $1M-10M 67, -0.96% (57%); over $10M 12, -0.18% (58%).
- **Verdict:** FAIL
- **Weak points:** Random control not like-for-like; 90% bootstrap range -2.07 to +0.35; unseen across coins, not across time; only coins that survived

### 27. One new search for a better fall rule, on futures prices

- **Tested:** Bet on a fall after a jump: jump length 1, 4 or 12 hours, jump size, entry now / 3 hours later / after the first falling hour, take, stop, hold time, and whether Bitcoin was up or down over the day before
- **Data:** Hourly futures prices, 177 coins, about 201 days; coins with at least $1M traded a day. Picked on the first 121 days, scored once on the last 80
- **Settings tried:** 9,216
- **Pass mark set before:** On the last 80 days: average above 0 without the best 3 bets, above the 95th percentile of random entries, and still above 0 at 0.3% cost
- **Result:** Picked: jump over 4 hours with z over 4, only when Bitcoin is up over the past 24 hours, bet at once, take 6% down, stop 15% up, out after 12 hours. First part: 148 bets, +1.10% each. Last part: 61 bets, +2.08% each (+1.89% without best 3), +1.88% at 0.3% cost; random entries +0.25%, 95th percentile +0.76%
- **Verdict:** PASSED the mark. A lead, not proof
- **Weak points:** The best of 9,216 settings, so some of it is probably luck. An earlier test had already looked at the later months. Only coins still listed today

### 28. Harder checks of that rule

- **Tested:** Against a random other coin at the same hours; resampling whole days and weeks; month by month
- **Data:** The same futures prices
- **Settings tried:** 1 rule
- **Result:** Random coin at the same hours: +0.39% (95th percentile +0.90%); the rule did better in all 1,000 tries. 90% range by day (34 days): +0.78% to +3.41%; by week (11 weeks): +1.10% to +3.33%. By month, all days: June 21 bets +1.31%, July 37 +0.77%, August 41 +1.58%, September 47 +0.83%, October 30 +1.99%, November 18 +2.11%, December 16 +2.12%
- **Verdict:** Held up on these checks, but on the first 121 days the result depends on the exact settings (test 30)
- **Weak points:** June to early October were used to pick it, so those months prove nothing on their own. About $1 a day at 1 SOL a bet

### 29. A rule that re-picks itself as the market changes

- **Tested:** Every 14 days pick the setting again on the 60 days before, then use it for the next 14 days
- **Data:** The same futures prices
- **Settings tried:** about 9,800 settings at each re-pick
- **Pass mark set before:** Better than the fixed rule on the last 80 days, above 0 without the best 3, and above random coins at the same hours
- **Result:** Last 80 days: 52 bets, +0.11% each (-0.24% without best 3); the fixed rule 61 bets, +2.08%; random coins at the same hours +0.99% (95th percentile +1.92%). Over all re-picked days: 91 bets, +0.40%, against 141 bets, +1.54%, for the fixed rule (not a fair comparison: the fixed rule was picked using some of those days)
- **Verdict:** FAILED. Following what just worked lost the edge; the fixed rule was kept
- **Weak points:** One choice of 60 and 14 days was tried

### 30. Independent check of the new fall rule

- **Tested:** A second, separate check rebuilt the rule from its own code and tried to show it is luck or a mistake: the same hours with other coins, real funding, resampling, nearby settings, later entry, delisted coins
- **Data:** The same futures prices plus real funding and finer candles where the site keeps them
- **Settings tried:** 4,779 (every setting of the search with enough bets), for diagnosis only
- **Result:** The same numbers: 61 bets, +2.08%, 75% won. With real funding +1.99%. The same entry times with another coin: +0.66% (99th percentile +1.42%). Above the same-hour average: +1.33%, 95% range by day +0.05% to +2.59%. On the last 80 days 86% of all those settings made money too (72% without their 3 best bets, the middle one +0.69%), and the chosen one beat 93% of them. On the first 121 days, entering 1 hour late drops +1.10% to +0.12%. On the last 80 days, 8% of bets hit the 15% stop. On the first 121 days the gain mostly disappears with small changes: betting every signal instead of at most 2 at once made -0.01% a bet (302 bets), a jump size of 3 instead of 4 made +0.18%, a 2-hour jump -0.18%. So the first-period number looks tuned
- **Verdict:** No mistake found; marked "weak": it beats fair comparisons, but how big and lasting the edge is stays unclear
- **Weak points:** The last 80 days were a falling market (middle coin -52%), and about a third of the gain is just betting on a fall then. An earlier test had already looked at those months. Order-book depth not checked. Only 7 of 58 delisted coins had enough prices to add

### 31. The built code replayed over the same history

- **Tested:** 201 days of hourly prices fed through the program that was built, comparing the moments it would bet with the research list
- **Data:** The same futures prices
- **Settings tried:** 1 rule
- **Result:** 805 signals in the research, 805 in the code, all the same; none missed, none extra
- **Verdict:** The code picks what was tested
- **Weak points:** Checks the signals, not live prices or fills

### 32. Small coins: where to find them and what they cost to trade (26 December)

- **Tested:** Which lists show coins of each size, and what buying and selling one straight back costs
- **Data:** 22 minutes of Jupiter's five popular-coin lists and 15 minutes of the live link of new pump coins, with real price offers
- **Settings tried:** none (measurement); three trade sizes: $61 (1 SOL), $20 and $5
- **Result:** Coins with a market cap of $8k-11k on the popular lists: none. On the live link: 5 that passed the number checks. Share of coins that cost 3% or less to get in and out, at $61 / $20 / $5: popular lists $11k-20k 0, 1 and 3 of 5; $20k-60k 1, 1 and 7 of 9; $60k-500k 15, 22 and 23 of 26. Live link $8k-11k 1, 2 and 2 of 5; $11k-20k 0, 1 and 5 of 5; $20k-60k 0, 1 and 1 of 1
- **Verdict:** Small coins are found on the live link, not on the popular lists. At 1 SOL a trade, almost none under $60k pass the 3% cost rule (2 of 25 here)
- **Weak points:** Short windows on one night; small groups; offers, not real fills

### 33. What the two pool wins of 26 December were

- **Tested:** Where the +$12.60 and +$12.76 of the live pool practice came from
- **Data:** The live page at 10:31 UTC, prices from Jupiter and DEX Screener
- **Settings tried:** none (measurement)
- **Result:** The pools stood at $251.84 of $244 after 10 hours. Fees brought $0.44, coin prices +$13.90, costs -$6.50. Two coins rose 56% and 54% (+$12.60, +$12.76), one fell 20% (-$8.54). The +$12.60 coin fell about 77% in the 6 hours after the sale
- **Verdict:** The wins came from two coins going up, not from pool fees; selling at +50% saved them
- **Weak points:** Three finished pools

### 34. A fair list of small coins, the dead ones too

- **Tested:** What becomes of new pump.fun coins once they were worth $77k (the least a coin needs for the pool rule)
- **Data:** 11,710 coins born 11 November to 26 December that finished the launch curve, found by name search sorted by birth only; 1,753 of them once reached $77k
- **Settings tried:** none (measurement)
- **Result:** 1,661 of the 1,753 (95%) are now under $10k, 21 are still over $77k. Only 124 (7%) had their top more than 24 hours after birth
- **Verdict:** Nearly every coin on a "hot" list dies within days. Lists of coins that are still traded hide this
- **Weak points:** Coins whose names the search words did not hit are missing

### 35. Buying a small coin at any normal moment, and the live pool rule, on that fair list

- **Tested:** How often a coin rises 50% before it falls 20%, and what that makes with 1 SOL
- **Data:** 5-minute prices of the first 711 coins of the list in random order; moments before 17 December when the coin was worth $60k-600k, at least 1 hour old and traded; 326 coin-days on 175 coins
- **Settings tried:** 12 ways of selling
- **Result:** +50% before -20%: 19% of the time, -$10.34 a trade ($61 in). +25%/-20%: 33%, -$8.33. +15%/-30%: 46%, -$8.12. +100%/-30%: 14%, -$14.17. No way of selling made money. Moments like the pool rule's (a day old and more): the target came first 18% of the time, a pool share lost $4.79, the coin itself $7.82 (careful fills). On last week's saved prices of 281 pools the pool rule had 2 wins and 6 losses
- **Verdict:** Two wins out of three, as on the live page, was luck. The rule needs about 40% wins to break even
- **Weak points:** 5-minute prices; costs worked out from pool size, not real offers

### 36. Which signs tell beforehand that a coin will rise?

- **Tested:** 33 signs that can be seen at the moment of buying (age, size, trading in the last 15 minutes to 24 hours, price change over 5 minutes to 24 hours, distance from the top, how wild the price is, how the other coins do), alone, in pairs and in threes
- **Data:** The fair list: picked on moments before 17 December, scored once on 17 to 26 December (77 coins)
- **Settings tried:** about 37 million (268,000 sets of signs, 138 ways of selling); 3 frozen
- **Pass mark set before:** At least 40 trades on 30 coins and 7 days; average above 0, also without the 3 best; better than random moments in 98% of 1,000 tries; still above 0 with careful fills
- **Result:** On the picking days only 18 of 94,395 sets of one or two signs were above 0 without their 3 best trades. Scored: S1 23 trades, 87% won, average -$0.03, worst -$46; S2 19 trades, 68% won, -$0.75; S3 38 trades, 66% won, -$2.32. With careful fills -$4.40, -$7.80 and -$8.08
- **Verdict:** FAIL, all three. Winning 87% of the time still made nothing: one loss ate about eight wins
- **Weak points:** 707 of the 1,753 coins were in when it was scored; few trades

### 37. TP1 and TP2 on small coins

- **Tested:** The owner's rule: half sold at TP1, the stop of the rest to the entry price, the rest sold at TP2, against one target
- **Data:** 290 trades on 175 coins of the fair list before 17 December, careful fills
- **Settings tried:** 9
- **Result:** One target +50%: 21% won, -$12.55 a trade. TP1 +25%, TP2 +50%: 29%, -$11.81. TP1 +15%, TP2 +50%: 33%, -$11.19. TP1 +15%, TP2 +30%, stop -30%: 42%, -$10.98. TP2 at +100% or +200%: 17% to 26%, -$12.60 to -$15.46
- **Verdict:** Two targets win more often and lose a little less, but they do not turn a losing buy into a winning one. TP2 far away makes it worse
- **Weak points:** No scoring days were used for this one

### 38. What real people made

- **Tested:** Wallets picked blindly from trades of coins worth $20k-2M, robots left out, every trade of 14 days read from the chain
- **Data:** 835 wallets looked at, 265 trade like a person, 9 read before time ran out, 8 of them bought 3 or more small coins (184 coins)
- **Settings tried:** none (measurement)
- **Result:** 2 of 8 ended ahead. $13,510 put in, $0.90 came back per $1. 18% of the coins made money. Of coins held over a day none did
- **Verdict:** In line with published counts (test 45)
- **Weak points:** 8 people

### 39. The popular coins of 25 December, a day later

- **Tested:** What became of the coins the bot sees on the popular lists, and which count told it beforehand
- **Data:** 680 hourly moments of 305 coins worth $60k-600k, recorded on 25 December with buyers and holders, looked up again about 22 hours later
- **Settings tried:** none (measurement); 11 counts
- **Result:** 28% were up, 5% were up 50% or more; the middle coin was down 6%. The third with the most traders in the last hour did worst: -17% on average against +1% for the others. Number of holders and top holders told nothing
- **Verdict:** A crowd is a reason to stay away, not to buy
- **Weak points:** One day, a holiday

### 40. The second fall bet (test 27) on six years it had never seen

- **Tested:** The rule exactly as it runs on the live page: a 4-hour jump of over 4 times the usual while Bitcoin is up on the day, out at 6% down, 15% up or 12 hours
- **Data:** Hourly prices and real funding of all 933 coins Binance ever listed as a future, also those taken off, to 31 May 2026
- **Settings tried:** 1 frozen rule
- **Pass mark set before:** Average above 0, also without the best 1%; above 0 in more than half of the years; better than another coin at the same hours in 98% of 1,000 tries; still above 0 at 0.3% cost
- **Result:** 5,229 bets, 63% won, -0.37% a bet. Every year from 2020 to 2026 was below 0. Another coin at the same hours: -0.12%. On last week's coins and months the same code gives +0.75% a bet, so the code agrees with test 27; the years before do not
- **Verdict:** FAILED all four. The good result of tests 27 to 30 was a lucky stretch
- **Weak points:** Another exchange than the one the practice reads

### 41. Jump to the strongest coin and move on

- **Tested:** The owner's idea: hold the 1, 2 or 5 coins that lead by price change or by trading over the last 1 to 168 hours, look again every 1 to 168 hours
- **Data:** The same futures prices; picked before 2025, scored once on 2025 and 2026
- **Settings tried:** 378, each from up to 12 starting hours; 1 frozen
- **Pass mark set before:** Average per hold above 0 after costs, also without the best 1%, and better than random coins at the same times in 98% of 1,000 tries
- **Result:** Moving every hour to the coin that rose most in the last hour lost in both parts (-0.12% a move). Picked: every 24 hours the 2 coins that rose most over 7 days. Before 2025 +0.85% a day; 2025-2026 +1.50% a day, 42% won, better than random in all 1,000 tries, but -0.60% without the best 1%
- **Verdict:** FAILED one of three marks. Slow jumping has something in it, but it lives on a few giant winners, wins less than half the time and was below 0 in the last two quarters
- **Weak points:** At full size the swings would eat the account; fixed small stakes only

### 42. A better fall bet

- **Tested:** Jump length, jump size, Bitcoin condition, target, stop and time
- **Data:** The same; picked before 2025, scored once on 2025 and 2026
- **Settings tried:** 28,250; 2 frozen
- **Pass mark set before:** As test 40, by quarter instead of by year
- **Result:** B3a (12 times the usual in 1 hour, Bitcoin up, 20% down, no stop, 24 hours): 480 bets, 69% won, -0.63%, worst bet -397%. B3b (the same with a 15% stop): 566 bets, 57% won, +0.50% (+0.29% without the best 1%), 5 of 8 quarters above 0, better than another coin in 99.7% of tries, +0.30% at 0.3% cost
- **Verdict:** B3a FAILED. B3b PASSED, but weakly: the 90% range of its average is -0.5% to +1.4%
- **Weak points:** No stop means a bet can lose several times what was put in

### 43. Buy a big fall

- **Tested:** The mirror of test 42: buy after a fall
- **Data:** The same
- **Settings tried:** 25,000; 2 frozen
- **Pass mark set before:** As test 42
- **Result:** B5a (8 times the usual in 4 hours, +6%, no stop, 4 hours): 388 bets, 62% won, -0.42%. B5b (2 times the usual in 1 hour, Bitcoin down, +10%, -30%, 7 days): 328 bets, 59% won, +0.10%, -0.07% without the best 1%
- **Verdict:** FAILED, both
- **Weak points:** None that would change the verdict

### 44. Bet against new coins, with TP1 and TP2

- **Tested:** Betting on the fall of a coin 1 to 30 days after it was first listed, for 1 to 60 days
- **Data:** The same; 396 coins listed before 2025 to pick, 537 listed in 2025 and 2026 to score
- **Settings tried:** 4,500 with one target, 10,800 with TP1 and TP2; 2 frozen
- **Pass mark set before:** As test 42 (the other coin is any coin with $1M a day at the same hour, sold the same way)
- **Result:** B6a (1 day after listing, Bitcoin up over 7 days, 20% down, stop 15%, 7 days): 217 bets, 53% won, +2.13%, but better than another coin in only 87.7% of tries. **B6b (30 days after listing, price lower than 3 hours after listing: half out at 5% down (TP1), then the stop goes to the entry price, the rest out at 20% down (TP2), stop 50% up, 3 days): 275 bets on 275 coins, 73% won, +1.24% a bet (+1.11% without the best 1%), 6 of 8 quarters above 0, better than another coin in 98.4% of tries, +1.04% at 0.3% cost.** Wins +5.0% on average, losses -8.8%, worst -50%. 17 of 23 months above 0. 90% range of the average: +0.3% to +2.1%. About 12 bets a month
- **Verdict:** B6a FAILED one mark. B6b PASSED all four: the best lead so far, and it wins most of the time
- **Weak points:** 1 of 6 rules scored that day, so some luck is likely; small margin above another coin; the worst bets lost half the stake. Three small slips, found later, none of which changes the average: the $1M check counted 25 hours instead of 24 (6 bets too many); "3 hours after listing" is the close of the hour that began 3 hours after the first one; four clock times in the pass-mark file had been guessed too late and were corrected after the score (nothing else in it was changed)

### 45. What published studies say about jumping from coin to coin

- **Tested:** 50 claims about traders and pool owners who move from coin to coin, collected by two helpers; a third one opened the sources
- **Data:** Papers, company reports and open code of 2021 to 2026
- **Settings tried:** none (reading)
- **Pass mark set before:** none (reading)
- **Result:** 32 claims confirmed at the source, 4 where the source says something else, 14 that could not be opened. In six weeks of 2026 ordinary pump.fun traders got back 0.754 for every 1 they put in, and 14.1% of 6.7 million wallets were ahead. The best tenth of them got back 0.980 in the weeks after. Coin creators got back 1.56 and buyers in the first blocks 1.49. Copying winning wallets lost 3.8% a trade. In pools: jumping into 194 pools when trading spiked lost $0.33 per $40; one wallet that jumped through 176 pool positions in 3 days ended 0.63 SOL ahead; of 198 pool wallets 68% were in profit, yet together they lost 8,665 SOL; one author worked out that $100 a day needs about $7,150
- **Verdict:** Nothing that was opened shows a rule that makes money most of the time for a small outsider
- **Weak points:** Most of it covers days or weeks of a falling market; many claims come from the same few authors; 14 could not be read

### 46. A second, separate check of test 44

- **Tested:** The same rule, built again from its text by a helper that had not seen the code; settings next to it; luck; where such bets could be placed
- **Data:** The same prices, the list of coins of Hyperliquid, and 1 to 25 December 2026 (new days)
- **Settings tried:** 828 ways of selling and 51 ages, only to see whether the chosen one stands alone
- **Pass mark set before:** none (a check)
- **Result:** 272 bets, 73% won, +1.24%: the same. At day 30 nearly every way of selling makes money (98% of 828), but only from day 28 to 31; on the days before and after it is about zero. TP1 and TP2 make it win more often and earn less: without them 60% won and +1.62%. With whole weeks drawn again the average lies between -0.01% and +2.41%. Compared with real coins only it was better in 96% of tries, under the 98% mark. Two hours late halves it. Since April 2026 only 20 of 69 bets were on coins (+0.25%); the others were on new futures of company shares. Only 35 of the 272 bets had a market on Hyperliquid, which listed about one new coin in one to two months in 2026. The new days: one bet, -0.65%
- **Verdict:** The numbers are right; it is a WEAK LEAD
- **Weak points:** At the pace of the last months (about 9 bets a month) it takes some 350 bets, over three years, to prove an average of 1%

### 47. The built practice over the same two years

- **Tested:** The code of the new practice (`newcoins.mjs`), day by day, against the bets of test 44
- **Data:** The hours of 553 coins that turned 30 days old in 2025 and 2026, then the real public files of 1 to 25 December 2026
- **Settings tried:** none
- **Pass mark set before:** The same bets, the same hours and the same results as the test
- **Result:** 272 bets, 73.2% won, +1.24%, worst -50%, $206 on $61 a bet. All 269 bets that are in both begin in the same hour and end the same; the other 6 and 3 come from the 25-hour slip of test 44. On the real files it read 947 coins and 25 days without an error and made one bet, JNJ, -0.65% (-$0.40). Run again after the faults under "Faults" were fixed: the same 272 bets and the same JNJ bet. A reviewer's own simulation gave the same 16,500 bets in 3,800 made-up markets
- **By month:** 2025: 175 bets, +$114.17. 2026 to November: 97 bets, +$91.55, of which June to November 59 bets, 38 won, +$9.56; the last three of those months 11 bets
- **Verdict:** PASSED: the practice does what was tested
- **Weak points:** It makes fewer bets and less money lately. Its prices come a day late, so it shows what happened the day before

### 48. Jump to the strongest coins and bet against the weakest beside them (B8)

- **Tested:** Test 41's slow jump with a second leg: every 24 hours, a bet on a rise of the 2 coins that rose most over 7 days and a bet on a fall of the 2 that rose least. Also 27 nearby settings for a second pick
- **Data:** Binance futures, 933 coins, hourly prices and real funding, June 2020 to November 2026
- **Settings tried:** 1 rule fixed beforehand (C1), and 27 to pick a second one from before 2025
- **Pass mark set before:** On 2025-2026, all four: average per bet above 0, also without the best 1%; better than random coins at the same times in 98% of 1,000 tries; above 0 at 0.3% cost; above 0 in more than half of the quarters
- **Result:** Before 2025 the bet against the weakest made -0.02% a bet, and none of the 27 settings stayed above 0 without its best 1%, so there was no second pick. On 2025-2026: 33,496 bets over 12 starting hours, 52% won, +1.03% a bet (rises +1.43%, falls +0.64%), but -0.47% without the best 1%. Better than random coins in all 1,000 tries, +0.95% at 0.3% cost, 6 of 8 quarters above 0. The worst single bet lost 643% of its stake: a coin bet to fall went up 7 times in a day
- **Verdict:** FAILED one of four marks, the same one as test 41. The second leg does not remove the need for a few giant winners, and it adds bets that can lose many times the stake
- **Weak points:** The rise side had already been seen on 2025-2026 (test 41). The first run held closed futures at a frozen price (see test 49); it gave 50.4% won and -0.43% without the best 1%, the same verdict

### 49. Collect the funding without a price bet (B7)

- **Tested:** Hold a coin and bet the same amount on its fall while those betting on a rise pay a high funding, so that price moves should cancel. Every day the K coins with the highest funding of the last 3 days
- **Data:** 481 coins that have both a Binance future and a Binance normal market, hourly prices of both and real funding, 2020 to November 2026
- **Settings tried:** 12 (K of 1, 2, 3, 5; a floor of 0, 0.1% or 0.3% of funding a day), picked on 2020-2024; one scored
- **Pass mark set before:** On 2025-2026, all four: above 0 in more than half of the weeks; total above 0; above 0 without its best 5 weeks; above 0 at 0.6% cost
- **Result:** Before 2025 none of the 12 was up in more than half of the weeks; the best (K=1, floor 0.1%) made $209 in five years, about 11 cents a day on $610. On 2025-2026 it lost $405.48: funding +$90.17, costs -$84.18, the two prices -$411.47. Up in 21% of weeks. 6 of 69 holds lost $518 on price, when the normal coin fell much harder than the future around a closing, or the future jumped much higher than the coin. Had the two always moved together, it would have made $6 in 23 months: the funding hardly paid the costs
- **Verdict:** FAILED all four
- **Weak points:** When the exchange closed a future, the test sells the normal coin at the end of that hour; the real settlement price was not read. A data fault was found after the first score: the monthly files go on printing a closed future's last price with no trade, and the first run held that frozen price. It gave -$381 (K=1, floor 0.3%), also failing all four. The pass mark and the rule were not changed

### 50. Buy what people call out on GMGN

- **Tested:** "First": buy a coin at its first callout. "Crowd": buy when the third different person calls it within 5 minutes. Bought in the first minute that begins 30 seconds or more after the callout, sold as Ghost Dip sells (up to $60k all at +8%, bigger ones in two steps, -8% stop, 5 minutes). `research/callouts`
- **Data:** 2,730 callouts of 23.5 hours, 25 to 26 December 2026, from GMGN's own feed; 1-minute prices of 446 coins from GMGN: 300 drawn from those of $8k to $1M, and 146 called at $5k to $8k
- **Settings tried:** 1 for each rule, nothing was picked
- **Pass mark set before:** At least 100 trades; average above 0 after costs (5.3% there and back up to $60k, 3% above); above 0 without the best 3; better than random minutes of the same coins in 95% of 1,000 draws. Set before any price was read, for $5k to $8k before any score
- **Result:** First, $8k to $1M: 191 trades, -7.39% each, 30% up, -$860 at 1 SOL a trade, no better than random minutes (-7.13%). First, $5k to $8k: 122 trades, -5.85% each, 43% up, -$436; better than random minutes (-7.75%) in 98% of draws, but still a loss. Before costs both lose too (-2.43% and -0.55%). Crowd: 49 trades, -9.03% each; $5k to $8k only 3 trades
- **Verdict:** First FAILED in both sizes. Crowd not judged, under 100 trades
- **Weak points:** One day only. When a minute touched both the stop and the target, the stop was counted; with the target counted instead First still loses (-3.76% and -1.92%), Crowd too (-5.35%). The cost of a $5k to $8k coin is assumed. "Good callers" was not tested: GMGN tells a caller's record only to an account's own key. A first score, on prices GMGN had cut short, was thrown away; the rules and the pass mark were not changed after it

### 51. Can a quick model tell a good jump from a bad one?

- **Tested:** Three models chosen by the owner, asked BUY or SKIP about real past jumps, numbers only. `research/model-test`
- **Data:** 384 jumps of 15% in 2 minutes, one a coin, from the called coins of test 50
- **Settings tried:** 2 wordings. With the first all three said SKIP to everything; the second is scored
- **Pass mark set before:** At least 50 BUYs that did better than the SKIPs by 2.6 times the noise; good enough alone if they also made money
- **Result:** All jumps -7.43% after costs. BUYs of the Trader -6.12% (90), the Advisor -7.04% (205), the Reviewer -5.31% (14); gaps 1.8, 1.1 and 1.1 times the noise. Answers in 1.0, 0.3 and 1.0 seconds
- **Verdict:** FAILED: none useful by the mark, none makes money
- **Weak points:** One day, called coins only, without the counts of buyers and sellers that the live bot has

### 52. A better buy rule than the 15% jump, and the owner's rules

- **Tested:** 360 mixes of when, size, age and sale, picked on half of the coins and scored once on the other half; then three rules of the owner. `research/buy-rule`
- **Data:** 1-minute prices of the 446 coins of test 50
- **Settings tried:** 360, one scored; the owner's three as he gave them
- **Pass mark set before:** At least 50 trades, above 0 after costs, also without the best 3, and the same without hindsight and on newly recorded coins
- **Result:** Picked: a new 30-minute high at $5k to $8k, +50/-20%, 30 minutes: +3.62% on the second half, but +0.62% and -0.93% without the best 3 once it buys only after the first callout. Up 2.55%: 1,580 trades, -5.74%. $10k to $100k, new 15-minute high, +50/-20%, 1 hour: 529 trades, -8.44%. $10k to $50k, new 30-minute high: 373 trades, -8.51%, about -12.6% with 3 SOL a buy. The rule of today: 1,086 trades, -6.42%
- **Second check:** 523 coins recorded while young, 491 of them under $3k two hours later. The picked rule: 19 trades, -13.81%. Up 2.55%: 173, -6.90%. The rule of today: 161, -7.20%. The owner's $10k to $100k rule: 56, +0.75%, but -1.82% without the best 3; $10k to $50k: 49, +0.04%, -2.87% without the best 3
- **Verdict:** FAILED, all of them
- **Weak points:** One day. Coins are in the data because somebody called them, often after a rise: that hindsight made the picked rule look good

### 53. Rules from data and math

- **Tested:** What each sale needs to win, and a rule built from 11 numbers of the scan by ridge regression. `research/scan-study`
- **Data:** 29,513 minutes of 375 coins of test 50, only after their first callout
- **Settings tried:** 5 sales and 3 strengths, chosen inside half A; one scored on half B
- **Pass mark set before:** As in test 52
- **Result:** +8/-8% needs 81% wins after costs, a fair coin gives 50%, these coins gave 30%. No sale and no fifth of any number was above 0. The fastest rises, the most volume and the jumpiest prices did worst (about -12%). The built rule: 71 trades on half B, -4.78%
- **Verdict:** FAILED. No choice of target and stop can help: the moment of buying is at fault
- **Weak points:** One day; buyers, sellers and holders are not in it. They are being recorded since 26 December, 21:15 UTC

### 54. A rule from the full scan: buyers, sellers, holders, big wallets, callouts

- **Tested:** The method of test 53 on 22 numbers that GMGN shows of each young coin, minute by minute. `research/scan-study`, part 4
- **Data:** Two recordings of the night of 26 December, about two hours each: 151 coins to build the rule, 88 other coins to score it
- **Settings tried:** 5 sales and 3 strengths, chosen inside the first recording; one scored on the second
- **Pass mark set before:** 50 trades or more on the second recording, above 0 after costs, also without the best 3; fewer than 50: not judged
- **Result:** No fifth of any number was above 0. The best rule lost on the first recording too (-3.19%). On the second: 8 trades, all lost, -9.97% each
- **Verdict:** NOT JUDGED (too few trades), and nothing speaks for it
- **Weak points:** Four hours of one night; coins GMGN showed with 60 trades and $4k or more

### 55. Ideas from open-source trading bots

- **Tested:** Read freqtrade and NostalgiaForInfinity, wrote their ideas anew: shrinking targets, trailing stops, adding money to losing trades, a pause after stops, a look-ahead check. `research/github-ideas`
- **Data:** 446 called coins to pick, 728 coins recorded while young to score
- **Settings tried:** 2 entries with 5 sales picked from, plus grinding and the pause
- **Pass mark set before:** A sale: above 0 after costs, also without the best 3. The pause: loses less money in all
- **Result:** Best: trailing stop 5% under the peak after +8%: -1.95% a trade against -6.47% for today's sale, and about no better once stops fill 8% worse. Grinding wins 77% of trades and loses 27% a trade. Pause after 3 stops: -$122 against -$1,078. No look-ahead fault
- **Verdict:** No sale passes. The pause met its mark and was built into the practice account
- **Weak points:** 1-minute candles; two days; neither project publishes a checked live record

### 56. Trend following on big coins, as one account

- **Tested:** Hold what rises over 5 to 360 days, sized by risk; rises only or both ways, 20 coins or BTC and ETH. `research/trend`
- **Data:** Daily prices and real funding of 482 Binance futures; picked on July 2020 to December 2024, scored once on January 2025 to November 2026
- **Settings tried:** 4, one scored
- **Pass mark set before:** Above 0, Sharpe 0.5, at most 25% under its best point, better than other timing in 95%, above 0 without its best coin and at twice the cost
- **Result:** Picked: BTC and ETH, rises only (+155.8%, Sharpe 1.15 before 2025). Then -8.4%, Sharpe -0.17, deepest fall 22.9%; holding BTC lost 36.3%
- **Verdict:** FAILED five of six marks. It lost much less than holding, but it lost
- **Weak points:** 23 months, and a falling market

### 57. The new-coin fall bet taken apart: which bets win, and how much to bet

- **Tested:** Five reasons to skip a bet, and six sizes. `research/fall-size`
- **Data:** All bets of the rule: 234 before 2025, 276 in 2025-2026; a third version of the code
- **Settings tried:** 5 reasons and 6 sizes, one of each picked before 2025
- **Pass mark set before:** The reason must beat the bets it leaves out by 2 times the noise; the size must keep the deepest fall within 20%
- **Result:** Same numbers as test 44 (73% won, +1.22%). The picked reason did worse than what it left out. The picked size, 40%, fell 37%. At 10% a bet (now) +$230 on $610 in 23 months, at 20% +$528 with a deepest fall of 20%. Since April 2026 only +0.51% a bet
- **Verdict:** FAILED, both picks. The rule itself holds, without additions
- **Weak points:** 2025-2026 was scored before for this rule; the edge shrinks; few of these coins can be bet against outside Binance

### 58. Jump to liquidity on futures

- **Tested:** The owner's idea: a sudden jump in trading (5, 10, 20 times the usual), and sweeps of old highs and lows, with it or against it. `research/futures-liquidity`
- **Data:** 482 Binance futures, hourly, with real funding; picked on July 2020 to December 2024, scored once on 2025 and 2026; then 1-minute prices of the entry hours, and 1 to 26 December
- **Settings tried:** 288, one scored; on average they lost 0.29% a bet
- **Pass mark set before:** 200 bets, above 0 after costs, also without the best 1% and at 0.3% cost, more than half of the quarters, better than another coin in 98%. Before use: above 0 when 2 minutes late with stops 0.5% worse
- **Result:** Picked: an hour with 20 times the usual trading that fell 3% or more, bet that it falls on, +10/-5%, 72 hours. 2025-2026: 1,974 bets, 41% won, +0.51%, 7 of 8 quarters, better than another coin in 99.5%. A second version gave the same bets. But: 1 minute late +0.42%, 2 minutes +0.23%, 5 minutes 0.00%, 1 hour -0.24%. Two minutes late with stops 0.5% worse: -0.08%. December: 95 bets, +0.33% at once, -0.35% a minute late
- **Verdict:** PASSED on paper, FAILED for use: the gain is in the first minute. Chasing a volume jump upwards was never among the best
- **Weak points:** What an order really gets in those seconds is not in any price file. 2025-2026 was scored for other rules before

### 59. Leverage

- **Tested:** The owner's idea, "you have 1k and bet it on 10x": leverage 1 to 20 with 10, 25 or 100% of the account as margin, on the fall bet and the volume crash. `research/leverage`
- **Data:** The bets of tests 44 and 58; picked before 2025, scored on 2025-2026; years drawn again from whole months
- **Settings tried:** 18 mixes for each rule
- **Pass mark set before:** The pick has leverage above 1, ends above the best without leverage, deepest fall within 30%, down by half in fewer than 5% of drawn years
- **Result:** All of the account at 10x: $0 on every rule. Fall bet: picked 3x with 25% margin, $9,016 from $1,000 but a fall of 55%, down by half in 57% of years; at 10x a quarter of the bets were liquidated. Volume crash: the pick was no leverage; one minute late it loses and leverage loses faster. Fall bet at 2x to 3x with 10% margin: $1,832 to $2,815, deepest fall about 20%
- **Verdict:** FAILED. Leverage is a bigger bet plus a liquidation; an edge of about 1% a bet cannot carry 10x
- **Weak points:** Liquidation by hourly prices at 1/leverage minus 1%, without the exchange's fee

### 60. Balanced portfolios: six textbook methods and their mix

- **Tested:** Buy the best fifth and bet against the worst fifth of the 100 most traded coins, sorted by: momentum, reversal, funding (carry), lottery coins, calm coins, share of buyers who take the price (FLOW); and all six together. `research/math`
- **Data:** Binance futures, hourly, with real funding and taker buys, closed coins too; January 2021 to November 2026
- **Settings tried:** 7, textbook settings written down before the run, none picked from the data
- **Pass mark set before:** Sharpe 1.0; above 0 in 4 of 6 years and in 2025-2026; deflated Sharpe 0.95 (8 trials); above 0 at twice the cost, and without the best 1% of days; deepest fall 35%
- **Result:** Sharpe and total on the account: momentum 0.45, +67% (deepest fall 39%); reversal -1.51, -92%; carry 0.69, +95% (-31% in 2026); lottery -0.73, -76%; calm -0.31, -58%; FLOW 1.21, +240% (every year up, 2025 +66%, 2026 +19%, deepest fall 20%); mix -0.27, -9%. FLOW's deflated Sharpe: 0.37
- **Verdict:** FAILED, all seven. FLOW passes five marks and fails the luck check
- **Second check (FLOW only), rebuilt from the written rules:** same result (1.23, +247%), no look-ahead found, holds when the buy is a day late (1.14) and without company shares and metals (1.28), and beat all but 0 to 5 of 1,000 random signals. It is fragile: without its 5 best coins 0.91 (deepest fall 32%); before 2025 only 0.84; about a third of the Sharpe is funding; on $610 with orders of $10 or more, as one netted account, 0.92 (+111%). Changing the trial count or the window to make it pass would be picking after the fact
- **Weak points:** About 40 coins at once; costs assumed (0.1% each way); the writer knew roughly how these years went

### 61. The new-coin fall bet, hedged with Bitcoin

- **Tested:** The bets as they run, each with a bet on a rise of Bitcoin of the same dollars, half closed at TP1. `research/math`
- **Data:** The same futures, 2020 to November 2026
- **Settings tried:** 1
- **Pass mark set before:** On 2025-2026 and on 2020-2026: average above 0 after costs, t value higher and deepest fall smaller than unhedged
- **Result:** The unhedged bets came out as in test 46 (275 bets, 73% won, +1.24% in 2025-2026). Hedged, 2025-2026: +1.15% a bet, t 2.12 against 2.17, deepest fall 20% for both. 2020-2026: +1.91%, t 5.58 against 5.22
- **Verdict:** FAILED. The noise of these bets is in each coin, not in the market
- **Weak points:** Bitcoin as the only hedge

### 62. FLOW on trial as practice, on new days (written before its first day was read)

- **Tested:** Test 60's FLOW as a practice (`flow.mjs`), on days it has never seen. It failed the luck check, so this is a trial, not a pass. To fit $610 it runs as one account: the 7 weekday books are netted and no change under $10 is made. It trades at the day's closing price with what was known the day before (the public files come a day late). Funding is not counted
- **Data:** Binance's public daily files, from 1 December 2026. As in test 60, the 100 most traded futures; by December 2026 many of them are company shares, not coins
- **Settings tried:** none; fixed on 31 December 2026
- **Pass mark set before:** After 180 days: above 0 after costs, also without its 5 best days. Before that nothing is judged. Even then it would be a first look, not a proof
- **Result:** Running. Read on 31 December, after the mark was written: 1 to 29 December, -$10.38 on $610. The same code picked the same coins as test 60 on 6 past days
- **Verdict:** Not yet judged
- **Weak points:** On past prices, run this way, it made a Sharpe of 0.92, a third of it funding that is not counted here; a proof takes years

### 63. A math formula instead of the AI, on the same kind of jumps (written before its result was looked at)

- **Tested:** A ridge formula on the numbers known at a jump (size, jump, change, volume, age, distance under the high, the last 10 minutes, buyers, sellers, holders, liquidity) picks which jumps to buy; held against buying every jump and against test 51's AI picks. Jumps, selling and costs as in test 51. `research/math/jumps.py`
- **Data:** Recordings of small coins on 25 December: the formula learns from the first (11:16-12:46 UTC) and is scored once on the two later ones, one jump a coin
- **Settings tried:** 1 formula; its strength chosen inside the first recording. It buys the share of jumps the AI Trader bought (90 of 384), by a line set on the first recording
- **Pass mark set before:** At least 50 buys; better than the jumps it left by 2.6 times the noise; good enough to trade only if its buys made money, also without the best 3
- **Result:** 54 jumps, in effect from the second recording alone (the third has 4 jumps on one coin). Every jump -9.74% after costs; the formula's 27 buys -8.50% (11% up), 0.9 times the noise, 1.24 points better. The AI's buys in test 51 beat their "every jump" by 1.31 (Trader), 0.39 (Advisor) and 2.12 points (Reviewer, 14 buys): the two cannot be told apart. A second check found no look-ahead
- **Verdict:** NOT GOOD ENOUGH TO TRADE: every version lost. Whether it beats buying every jump is NOT JUDGED: the mark asked for 50 buys, which 54 jumps could not give (a mistake in writing it). Counting every jump afterwards, some versions reach 2.9 times the noise, still losing about 5.5% a buy or more; that was chosen after the fact and does not count
- **Weak points:** 80 minutes of one day; other coins than the AI saw; 10-second looks, not 1-minute candles

### 64. The formula and the AI together (written before any AI answer on these jumps)

- **Tested:** Buy a jump only when the formula of test 63 and the AI Trader both say BUY. The AI is asked once per jump, the question of test 51 without the callout counts. `research/math/combine.py`
- **Data:** Every jump of test 63's later recordings, at least 60 seconds apart (287), the noise counted by coin
- **Settings tried:** 1 rule. Also shown, to describe only: each alone, either one, and the Advisor in place of the Trader
- **Pass mark set before:** At least 20 buys on 10 coins; average above 0 after costs, also without the best 3. Fewer buys: not judged
- **Result:** 287 jumps, every one -8.17% after costs. The rule (formula and Trader): 49 buys on 27 coins, -5.90% each, 35% up, -6.87% without the best 3. On the same jumps, the formula alone 72 buys -6.11%, the Trader alone 168 -7.09%, the Advisor alone 169 -7.12%, either 191 -7.02%, formula and Advisor 45 -4.78% (noise about 1.2 points for the smaller groups). The 574 AI answers cost $0.04
- **Verdict:** FAIL: together they lose less than either alone, and still lose. The formula and the AI cannot be told apart
- **Weak points:** The formula's own result on these jumps was already seen (test 63's second check: it loses); about an hour and a half of one day

### 65. The launch curve itself (written before any result)

- **Tested:** Buying pump.fun coins while they are still on the launch curve, where the price is an exact formula and the real fee is 1.25% each way. `research/math/CURVE-PASS-MARKS.md`
- **Data:** Every trade of every coin on the curve, recorded live on 31 December: the first two hours to learn from, the next two to score once
- **Settings tried:** On the first recording 360 ways of selling at 11 heights, 1,920 formulas, 7,200 settings around the maker's share, 8 of copying winners; 3 frozen
- **Pass mark set before:** On the second recording: 50 trades on 40 coins; above 0 after costs, also without the best 3; better than random coins at the same height in 95% of draws; above 0 with orders 6 seconds late
- **Result:** Scored once on the second recording: the formula 44 coins, -9.5% each; "the maker still holds a quarter and money pours in" 72 coins, -1.5% (-8.2% without the best 3); the same with half 61 coins, -0.3% (-7.9%). The last stretch (80 to 100 SOL), both recordings, every coin: -4% to -17% on 54 to 90 coins. Buying every coin: about -3% to -8%. Copying the wallets that won in the first hour lost, and most of them lost in the second. Buying at the very instant of the sign made money, but nothing was left of it 0.02 seconds later. A second worker checked the simulator and found no fault that hides a profit
- **Found on the way:** In 67% of new coins a wallet that pays no fee trades within seconds of the launch, most likely pump.fun's own Mayhem robot with its free extra billion. When it sells, the curve loses about 11 times the SOL it takes out. Holding those coins lost 12% to 17% in 3 minutes. No earlier test left them out
- **Verdict:** FAILED, all three. The price of the curve is fair or worse for anyone who is not in the same instant as the trade
- **Weak points:** Four hours of one night; a third of the launches were missed; missed trades make the early results look 2 to 4 points too good; what happens right after a coin leaves the curve was not recorded

### 66. Following callouts made on pump.fun

- **Tested:** Buying a coin when somebody calls it out on pump.fun itself, at delays of 0 to 3 minutes, with six ways of selling; then only good callers, three callers on one coin, coins that had already run, and sizes. `research/pump-callouts`
- **Data:** The public Karma dataset: 14,848 callouts by 800 callers, 9,860 coins, July to November 2026, a price for every minute of the hour
- **Settings tried:** 6 sales, 3 delays, about 40 groups; described, none scored on unseen data
- **Pass mark set before:** None for this look. One for the lead below, in the folder's README
- **Result:** First callout of every coin: -8.4% a trade after 5 minutes, -15.5% after 15, -19.9% after 49, 28% or fewer up. The best fifth of callers made +8.8% before and lost 3.8% (bought at once) or 6.4% (a minute later) after. Three callers on one coin: -11.5%. Coins that had doubled before the callout seemed to make +5.2%, but only because the dataset's price at the callout holds later prices: -8.5% without it. Coins under 400 SOL lose 10% to 15%; coins of 400 to 16,000 SOL about break even when bought in the first minute (+1.5%, +-1.9) and not a minute later (-0.8%)
- **Lead, not proven:** On those mid-size coins, callers whose 5 or more earlier calls made money: +10.1% (+-9.5) on 423 trades, sold after 15 minutes; +6.8% (+-9.3) a minute later, +0.2% without the best 1%. Found by looking at many groups. Frozen before any callout of after 30 November was read
- **Correction, same day:** That counts only coins that nobody had called before. Counted the way test 67 trades (the first of the good callers, whoever called before), it is weaker: +4.9% (+-6.2) on 684 trades, -0.1% without the best 1%; a minute later +2.1% (+-6.0), -3.0%. Second half of the period, a minute later: -1.6%
- **TP1 and TP2 tried on it:** 12 ways (half sold at +10% to +100%, the rest at +30% to +300%, with and without a stop at -30%). Every one did worse than selling after 15 minutes: -8.5% to +1.1%. A few big winners carry the result and early profit-taking cuts them off, so test 67 does not use it
- **Verdict:** Following callouts in general FAILED. The lead is not judged: it needs new callouts
- **Weak points:** Callers were found through leaderboards; minute prices, not fills; prices in SOL or in another coin, sizes are rough; costs assumed

### 67. Follow the callers, live practice (written before its first bet)

- **Tested:** The owner's idea: watch the callers of test 66 and trade what they buy. 133 callers whose 5 or more callouts of July to November 2026 made money on average are watched on the Solana chain, because they buy about 74 seconds (middle value) before they call. When the first of them buys a coin on PumpSwap that is worth 400 to 16,000 SOL, for 0.1 SOL or more, the practice buys 1 SOL of it at once and sells 15 minutes later. One bet a coin in 24 hours, 9 at a time. `callers.mjs`, the math in Rust (`rust/ghostmath`)
- **Data:** Live, from the day it is merged. Prices are worked out from what the pool holds at that moment, its hidden amount, the coin's real fee and our own order
- **Settings tried:** none; the rule of test 66, with the caller's buy in place of the callout
- **Pass mark set before:** 300 finished bets by 30 callers or more; average above 0 by more than twice its noise (counted by caller); above 0 without the best 1%; above 0 for a copy that buys a minute later; better than the same coins bought at a random later moment (16 to 45 minutes on) in 95 of 100 draws
- **Made exact before the first bet:** Judged once, on the first 300 finished bets; later ones are booked only. A sale more than 5 minutes late (the bot was away) is booked, not judged. When a pool is gone as the minute-later or the random-moment copy would buy, that copy kept its money: 0. When a caller uses a route of machines with next to no fee, the bet pays the normal fee of that size (1.25% down to 0.90%). If the first buyer could not be followed, no later one is for 24 hours. Wallets that change more than 60 times a minute, or make more than 100 transactions in 10 minutes, are left out for a day. "The first buyer" is the first one the bot knew of: one whose buy it learned of only after another's is counted as missed, and the other's bet stands. Buys of more than two hours before an outage ended are counted, not looked at
- **Changed before the first bet, same day:** In the first live try the practice missed a caller who bought 16.6 SOL of a fitting coin: the public server kept back 31 of 73 messages that carried trades. Now the live connection only says which wallet changed, and the chain's own list of that wallet tells what it did; every wallet is also looked at in turns. Measured on the chain afterwards, with 13 wallets that were trading just then among the 133: 43 of 43 transactions seen, 40 within 30 seconds, 6 seconds in the middle (before: none of them) A buy found more than 30 seconds late is counted as missed. The card shows the share of their transactions looked at in time, with those given up counted as late. pump.fun's paid feed of callouts is not used: its terms forbid using it to track or target persons
- **How it listens, changed again on 2 January 2027** (the rule is the same; the Desk had run the earlier way since 23:02 UTC the day before): the public server now allows 10 questions of a kind in 10 seconds, and 98% of the messages about these wallets were other people's transactions that only name them. So every 3 seconds it looks at the balances of all wallets, 100 in one question, and looks up a transaction only when a wallet's own balance moved. Answers took 0.05 seconds instead of 2.3; in a 7-minute run with the callers' own wallets 35 of 35 transactions were looked at within 30 seconds. A price from a server that is behind, from before the caller's own buy, is asked again: it would have made the bet look too good. What they do while the bot restarts is counted as missed. Each transaction shows the wallet's balance before and after it, and these must link up like a chain from the last balance that is explained to the one of now: a missing link means a missing trade, and it goes on looking for 10 minutes. In simulations of 3 to 4 hours with refused questions, servers 2 to 6 seconds behind, strangers naming the wallets up to 3,000 times an hour and a restart every 20 minutes, 99% or more of the trades were found and 86% to 99% within 30 seconds; after half an hour without the server, 77% of what happened in it
- **Result:** Not started
- **Verdict:** Not yet judged
- **Weak points:** Most of what they buy is never called out, so this is not the same as following callouts; in the old data (only buys that were called, which is too kind) it was +3.3% (+-3.7) a bet against -2.2% after the callout; a real order can fail or be overtaken; loud wallets are left out

### 68. Pile-in: when callers buy the same coin (looked at on old data, then a live practice; written before its first bet)

- **Tested:** The owner's idea of 2 January 2027: callouts pull more and more money into a coin. First on the dataset of test 66 (`research/pump-callouts/crowd.py`), then live
- **Old data:** Coins of 400 to 16,000 SOL, bought once 3 callers had BOUGHT within 30 minutes: +16.4% (+-13.6) after 15 minutes, 154 coins, both halves above 0; 2 callers: +8.7% (+-8.9), 350 coins. **Not to be believed:** the data holds only buys that were called out later, and callers call after the coin has risen. Those who waited 5 to 9 minutes before calling were 33% ahead by then. Counted from what is known for sure, the callouts themselves: 3 callers +0.4% (+-10.2), 2 callers +4.7% (+-8.5), a minute later -2.6% and -0.6%
- **Live practice:** 241 wallets: the 133 of test 67 and 108 more who called the most mid-size coins (`callers.json`, `more`). When a second of them has bought the same coin on PumpSwap within 30 minutes, each for 0.1 SOL or more, and it is worth 400 to 16,000 SOL, the practice buys 1 SOL of it at once and sells 15 minutes later. Every buy of theirs counts, called out later or not, so the fault above cannot happen. One bet a coin in 24 hours, 9 at a time, a practice wallet of its own with 10 SOL. All the rest is as in test 67
- **Settings tried:** 5 kinds of crowd, 3 sales on old data; the live one was chosen for its number of coins (about 4 a day), not for its result
- **Pass mark set before:** Judged once, on the first 200 finished bets, by 20 callers or more (the one who made it a pile-in); average above 0 by more than twice its noise (counted by caller); above 0 without the best 1%; above 0 for a copy that buys a minute later; better than the same coins bought at a random later moment in 95 of 100 draws
- **Result:** Not started
- **Verdict:** Not yet judged
- **Weak points:** It is the second test on the same kind of coins, so one of the two can pass by chance a little more easily; some callers may be one person with two wallets; about 50 days to 200 bets

### 69. Three lessons from the small-coin practice's own trades

- **Tested:** What the Reviewer wrote on the owner's Desk on 2 January 2027 after 7 trades (5 won, 2 lost): the winners were older coins (14.7 hours against 1.8), had more buys in 5 minutes (536 against 338), and the stops chased rises of 180% to 295%. Held against jumps it had never seen. `research/math/lessons.py`
- **Data:** The three price recordings of tests 51 and 63, every jump in them, bought and sold as the practice does, costs of 5.3% up to $60k and 3% above
- **Settings tried:** One for each lesson, half way between winners and losers, fixed before the run: older than 6 hours; 430 buys or more in 5 minutes; a rise of under 150% in 5 minutes. And all three together
- **Pass mark set before:** At least 30 trades on 15 coins; average above 0 after costs, also without the 3 best; above 0 in at least two of the three recordings; better than the jumps it leaves out by more than twice the noise
- **Result:** 177 jumps on 78 coins, all of them: -6.00% a trade. Older than 6 hours: 111 trades, -6.33%, worse than the younger ones by 0.88 (noise 2.91). Rise under 150%: 170 trades, -5.78%; only 7 were left out, too few to tell. 430 buys or more in 5 minutes: 1 trade. All three: none
- **Seen afterwards:** Before costs the jumps make about nothing (-0.2% at $5k to $20k, -1.6% at $20k to $60k, -1.2% at $60k to $250k, -3.9% above, on few). The loss is the price of buying and selling, 3% to 5.3% a trade. No way of choosing among these jumps makes up for that; a run of wins or losses on the Desk is chance around it
- **Verdict:** FAILED, all of them. The small-coin rule was not changed
- **Weak points:** Old recordings (25 and 26 December); few jumps with very many buys or very large rises

### 70. The rule of Follow the callers on what the callers really did in the last days

- **Tested:** The owner reports that it loses. The rule of test 67, unchanged, on the callers' own trades read back from the chain: every buy they made, called out or not, all of it after the callers were picked (their record ends on 30 November 2026). This is the fair test the dataset of test 66 could not give. `research/pump-callouts/december.mjs`, `december.py`
- **Data:** All transactions of those of the 133 wallets that strangers do not flood (300 a day or fewer on their list), whole days, the newest first, as many as the public server lets be read; prices of each coin by the minute from GeckoTerminal
- **Settings tried:** One: the rule of test 67. Costs as in the live practice: the coin's own fee on both sides and the size of 1 SOL in the pool. Bought at the end of the minute after the caller's buy, sold 15 minutes later
- **Pass mark set before:** At least 150 bets by 20 callers; average above 0 by more than twice its noise (counted by caller); above 0 without the best 1%. If instead the average is below 0 by more than twice its noise, the live practice is taken to lose, and the owner is told to switch it off
- **Other questions, to describe only:** holding 2 to 60 minutes, coin sizes, the second caller (Pile-in), what the callers themselves make with these buys
- **Result:** Not read yet

**Early look at test 70, by mistake:** at 65 bets I wanted to see only the number of bets, and the average was printed too (-13.6%). The test goes on to 150 bets as written down, whatever that number was.

**Corrected before the result was read (2 January, about 18:05 UTC).** A second check wrote its own scoring from this text: same bets, same results, so the script does what it says. But it took bets the live practice would not take. Mended, without knowing in which direction it moves the average (only its size was reported, up to 2.7 points): the size of a coin is now the one right after the caller's buy, as in the live practice; pools not priced in SOL and coins without 6 digits are left out; the oldest 24 hours read only tell what was bought before and give no bets; only whole days count; a caller's list that is cut off is no longer taken as complete; an answer of the price site that failed is asked again. The rule and the pass mark are the same as before.

### 71. A brake for practices that are surely losing (2 January 2027)

**Why:** the owner wrote "still losing, improve it". Every practice already says when it is "losing, and not by bad luck", but goes on betting.

**The idea:** a practice opens no new bet once its average is so far below zero that bad luck does not explain it. Bets that are open run to their end. It is worked out again from the finished bets each time, so nothing extra is saved.

**Pass mark, written down before the run** (`research/brake.mjs`, made-up results, no trades): looked at after every bet from the 30th on, up to 1,000 bets.
1. A practice that truly makes nothing (average 0) is stopped by mistake at most 1 time in 20, also when most bets lose a little and a few win a lot, as with small coins.
2. One that truly makes +5% a bet is stopped at most 1 time in 100.
3. One that truly loses 6% a bet (what the small coins lose) is stopped within 300 bets at least 8 times in 10.
The mildest brake (1, 1.25, 1.5, 1.75 or 2 times the range shown on the page) that meets 1 and 2 is taken, and 3 then says if it is of use.

**Result: it does not pass, so it is not built.** 4,000 made-up practices of each kind. At 1.5 times the range a practice that makes nothing is stopped by mistake in 2.5% of cases, but in 5.3% when results look like those of small coins; at 1.75 times it is 0.8% and 2.3%. When all the profit comes from rare big wins (1 bet in 50) no setting meets mark 1: 33% are stopped by mistake at 1.75 times and 25% at 2 times. Mark 2 holds from 1.5 times on. Mark 3 fails at 1.75 times: a rule that loses 6% a bet is stopped within 300 bets in 84% of cases with even results, but only in 48% with results like those of small coins. So a practice's own bets show too slowly that it loses. Holding the rule against many past trades (test 70) and a switch for the owner do it better.


## What was built and changed

- PR #48 (merged): new home page, private Desk, design; 417 tests.
- PR #49 (merged): 60-minute block on a coin after a loss, pool fee charged once, three test books (+30/-10, +40/-12, +80/-20) with a table; 458 tests.
- PR #50 (merged): midnight UTC sale-day fix; 464 tests.
- PR #51 (merged): real-money lock counts all AI cost; USDC bot midnight fixes; about 470-473 tests.
- PR #52 (merged): iPhone zoom fix, new warm design, phone wallet sign-in, fix for a crash from one request.
- PR #53 (merged): midnight and double-counted USDC buy fixes.
- PR #54 (merged): safer real USDC orders (7,500 random runs found no problem).
- PR #55 to #59 (merged): wallet address trim; only the owner wallet can press Start; SOL balance; sign in from the top; faster balance and AI key status.
- PR #60 (merged): stay signed in 30 days, Sign out, copy coin.
- PR #61 (merged): 500 MB data cap; packing a 300 MB day uses 79 MB of memory instead of 378 MB.
- PR #62 (merged): $100 paper account, smart wallet switch, live chart, status box, scan fixes; 588 tests.
- PR #63 (merged): second scan, 20 bugs and 4 real-money fixes; 613 tests. In a made-up market the old code made 0 trades every time and the new code bought every time (3 runs each).
- PR #64 (merged): Journal and 'What we learned' card, with the false-advice fix.
- PR #65 (merged): AI answer, unknown creator and moved-price fixes; watch 24 coins; more room for AI answers; 656 tests.
- PR #66 (merged): new paper buy rules (no rise limit, 1.5 buys per sell, up to 3 coins); 677 tests.
- PR #67 (merged): two text fixes.
- PR #47, #44, #39, #19: closed without merging at the owner's request.
- PR #68 (merged): coin finder, set-up card, practice data gathering, settings that persist, wide layout; 770 tests.
- PR #69 (merged): password sign-in, visitor watch page, Goal card; 806 tests.
- PR #70 (merged): cheaper AI calls (simulated cost per coin about 2.8c down to 0.2-0.9c); 821 tests.
- PR #71 (merged): AI limit $5 a day.
- PR #72 (merged): AI team where the rules buy at once, one AI researches (including a search on X) and one watches, plus an autopilot plan; 857 tests. Made-up market: old 2 trades against new 13 and 20.
- PR #73 (merged): second paper account with wider rules ($4k-20k, 20 traders, +30/-15); AI limit $10. Made-up market: 95 buys with the new account running beside against 99 without.
- PR #74 (merged): read newer-version transactions; show price delay on the Desk.
- PR #75 (merged): third paper account where the AI decides. 10 paired runs: 150 buys with it against 147 without (new-rules account 107 against 119; AI account 22).
- PR #76 (merged): test accounts on bigger coins ($60k-300k), +15/-8/2 h; about 923-935 tests. 11 real minutes: no coin passed; a looser copy bought and sold at the stop.
- PR #77 (merged): owner's account on bigger coins, fee double-count fix, faster price checks; 955 main tests; 16 problems from two reviews fixed; 24 of 26 deliberate breaks caught; a 20-minute real run bought 3 and sold 1 at the stop (-12.3%).
- PR #78 (merged): market cap $11k-500k without a liquidity limit, X check, one agent 'Ghost Dip' with role votes (Buying, Crowd, Risk, Timing, News, Watcher); buy on a +15% jump in 2 minutes, sell +8/-8/5 minutes; 974 tests.
- PR #79 (merged): 10 SOL practice, 1 SOL a trade, 2 open at once, -1 SOL daily stop; 1001 tests; live page showed $607.79 of $610.
- PR #80 (merged 26 December): a pool-fee practice (about $244, 4 SOL: 1 SOL in a calm SOL/USDC pool and 1 SOL in each of 3 coin pools; a coin pool is left when the coin is 20% down or 50% up, among other reasons; the test on past prices failed, test 23) and a practice bet on a fall (z over 6, take 6%, stop 10%, 12 h, 23 coins, 17 of which can be bet on; it failed the wider test, test 26), with a runner fix for price waits and a flaky test fix.
- research/forward-test/ in the repository (README.md, rules.json, pools.json with 298 coins, fetch.py, score.py): the saved three-day test.
- Then, also in PR #80: a second practice bet on a fall with the new rule, beside the first one, with its own practice money (1 SOL a bet, 2 at once). A full look over the real market took four minutes and gave no errors.
- This journal.
- 26 December: the practice account scans coins from $8k (it was $11k). It also takes busy new coins from the live link of new pump coins, never one whose creator has sold. A coin that twice in a row costs over 3% to get in and out is priced again only after a minute. The trade size stays 1 SOL, so most small coins are still not bought.

- 26 December, the owner's rule "add tp1 and tp2": (1) a new practice, `newcoins.mjs`, with a card of its own: the bet of test 44 with 1 SOL a bet, half out at 5% down (TP1), then the stop at the entry price, the rest at 20% down (TP2). It reads Binance's public day files, so it runs a day behind and a stop loses nothing. (2) The coin pools: half out when the coin is 25% up (TP1), the rest at 50% up (TP2) or when it is back at the price it began with. Practice money only. The main practice account still sells everything at +8% or -8%: its selling code is shared with the real-money part, which the owner does not want touched.
- 26 December, a second session, after pull request 81 was merged: tests 48 and 49 and their scripts. Nothing in the bot or the page changed. At 14:48 UTC the live page loaded at phone width with no script error and all five practices running; the new-coin card had read 947 coins through 25 December; the value line had a point every five minutes for 24 hours. No small-coin trade since 05:09 UTC.
- 26 December, the owner's choices in chat, built the same day (not live until merged): (1) both bets on a fall are switched off; an open bet is still followed to its end. (2) Ghost Dip buys coins of $8k to $1M, 1 SOL a buy. (3) A coin of $60k or less when bought is sold all at once at +8%, as before ("buy then exit once you got 8% or more ... on small mc token"). A bigger one sells half at +8% (TP1), the rest at +16% (TP2) or back at the buy price; before TP1 the stop is -8%; 5 minutes as before. The log gets one sale for the whole trade. (4) After 50 finished trades with these rules that made money in total, a coin over $60k gets 2 SOL and one over $250k 3 SOL, and back to 1 SOL when no longer ahead. (The owner first named other sizes, up to 5 SOL, then chose the recommendation.) The count of trades starts again; money and trades stay. Real money and its lock are untouched.
- 26 December, later, the owner: "dont block the buy on that. Thats the signal to buy". In the practice account a price that rose no longer blocks a buy (since the vote, while buying, or in the price offer). The buy pays the newest price. A falling price and a cost over 3% still block. Real money is unchanged; the owner's wish for later is a quick double check, then buy. Not tested on past prices.
- 26 December, evening, the owner's choices in chat (not live until merged): (1) a coin of up to $60k may lose 7% when bought and sold straight back, before 3%; bigger ones keep 3%. Small coins cost about 5.3% there and back (test 17), so the 3% limit kept most of them out. Not tested on past prices; it lets dearer trades in. Later: the smallest coin is $5k, before $8k, for Ghost Dip and the callout accounts; also not tested on past prices when it was chosen. (2) The callout practice, `callouts.mjs`, with a card of its own: four practice accounts of 10 SOL, 1 SOL a buy, one coin at a time. "First call", "Crowd" (3 different people within 5 minutes), "Good callers" (at least 10 calls in 30 days, 3 in 10 doubled) and one that buys coins of the same size that nobody called, to compare. The sizes, selling rules and safety checks of Ghost Dip; the lock on real money does not read them. It needs `GMGN_API_KEY` in Render. **Pass mark, set before the first trade:** after at least 7 days and 100 trades an account must be above 0 after costs, still above 0 without its 3 best trades, and better a trade than the uncalled coins. (3) "Once reach 450mb clear it and stay the 20mb files": the recording of market data is cleared at 450 MB down to its newest 20 MB and goes on at once. Before, it stopped until the next day at 500 MB. Trades, balances and lessons are in other files.
- 26 December, night, the owner's choices in chat (not live until merged): (1) all models of the practice are replaced by three quick ones: a Trader that alone decides to buy and to sell, an Advisor (a decisions model) asked at the same moment that decides only when the Trader is silent, a Reviewer that writes lessons and the plan. No X, no web search, no "sixth coin is bought anyway". The locked real-money code still names the old models and was not touched. (2) New small-coin buys are switched off (`SMALL_BUYS` in Render), because tests 50 to 53 all lost; open coins are still sold. (3) The Trader also gets the number of callers of a coin once a GMGN key is set. Old tests about the removed models were rewritten for the new ones, none removed.
- 27 December, the owner: "Research first on github what is profitable trading open source and read the code and apply": the practice account now waits an hour after 3 stops within an hour (`pauseAfterStops`, `stopPause` in strategy.mjs). It counts stops of small coins only, and its copies follow it. Real money is unchanged. Not live until merged. The count of 50 trades for "small buys switched on again" goes on with the pause in: fewer trades, so it takes longer; its pass mark is unchanged.

- **Small buys switched on again (27 December).** The owner's choice, practice money only; nothing in the rules changed. **Pass mark, written before the first new trade:** after 50 finished trades counted from this change, the total after costs is above 0, also without the best 3. If it fails, switch them off again. Expected to fail: tests 50, 52 and 53 lost 5% to 9% a trade.
- 27 December, the owner: "Yes build": (1) New small-coin buys are off again (`SMALL_BUYS`). The count of 50 trades of "small buys switched on again" ends here unfinished, by the owner's choice; how many trades it had made was not readable from outside. (2) The new-coin fall bet runs with 2 times leverage and a tenth of its account as its own money in each bet (`NEWC2`); a bet open from before keeps its size. **Pass mark, written before its first bet:** after 30 finished bets, above 0 after costs, also without the best 3, better than the bets on other coins, and the account never more than 30% under its best point. (3) A new practice, "Volume crash" (`crash.mjs`), on Hyperliquid's public prices: test 58's rule, bet within seconds after the hour. **Pass mark, written before its first bet:** after 100 finished bets, above 0 after costs, also without the best 3. It is another market than the one tested, so nothing of test 58 carries over. One real read on 27 December: 177 coins answered in half a second, hours in the expected form; only 17 coins there trade $5M a day, so the practice asks for $1M (38 coins). Expect few bets: 100 may take a year or more. Not live until merged.

## Faults found and fixed

- 31 December, a search for faults that could stop the bot (each shown by a script before the fix): a practice account that had spent its last dollar crashed the bot at every restart; a callout coin could be written off right after a restart, before any price had arrived; many callers' record lookups held back the callout feed until its callouts were too old; one coin whose listing date never answered stopped the new-coin practice for good; the volume-crash practice judged a bet at today's price after being off, far past its stop. All five fixed, each with a test. Not fixed: the trade logs are never shortened, which slows saving after many months (the lock on real money counts them).
- A request with an odd web address crashed the server, and USDC order records were visible to visitors (PR #48).
- CI failed at the smallest phone width (PR #48).
- The pool fee was charged twice in the paper books (PR #49).
- Sale day was wrong around midnight UTC, and the USDC bot had midnight faults (PR #50, #51).
- One request using the public wallet address crashed the old server; of 5,040 odd requests tested, only that one crashed it (PR #52).
- A USDC buy could be counted twice around midnight (PR #53).
- Hosted AI stayed locked after one failed call.
- A silent price link was never reconnected.
- One coin could use the whole day's AI budget.
- A held coin with no price could block the bot forever.
- The 12 watch places were taken by old coins and AI money went on them (main reasons for 0 trades; PR #63).
- The AI's thinking used up the 160-token answer room, so it never said yes (PR #63, #65).
- A price that moved more than 2% during the roughly 20 s AI answer cancelled the buy; a missed trade led to 'creator unknown' (PR #65).
- The 'What we learned' card gave false 'skip' advice in 148 of 150 luck-only runs (PR #64); about 1 in 5 EARLY looks can still be false.
- Newer-version transactions could not be read, so some coins were refused as 'creator unknown' (PR #74).
- Fees were counted twice on sales (PR #77).
- Real review findings on the bigger-coin and one-agent changes: 16 problems (PR #77), then 8 and 10 (PR #78), including a way the X check could block all buying.
- A fault that could have opened the real-money lock was found in unmerged code and fixed.
- Pool and fall practice faults found by review rounds (6 + 6 + 8 + 1): a pool written off after a data gap; 100% fee share when liquidity was missing; a bet settled wrongly after a long stop; made-up gain from a drained pool; calm-pool fee undercount (fixed in PR #80).
- A flaky test (V11, caused by clock slots) that also failed on the main branch (fixed in PR #80).
- Research data faults handled: a look-ahead bug in the first search pass (discarded); price jumps of up to about 2500x in the small-coin recordings (test 17); one coin with a broken price, jumping 3x back and forth 261 times, had inflated two results to +29.8% and +37.4% (test 20).
- The store's monthly futures files go on after a future is closed, with the last price and no trade (155 of 933 coins end that way). Tests 48 and 49 first held that frozen price; they now stop at the last trade. Earlier tests were not rerun: in them a rule that picks by past change could have counted a closed coin for a few days.
- In test 49's script, found on the picking years: a normal market that closed while its coin was held turned the totals into "not a number".
- In the owner's new sell and size rules, found by a second reader before the merge: after TP1 the watcher still saw the old target and stop; with under 1 SOL of practice money the AI was still asked about coins; "What we learned" compared a test book over more days than the account; the status box said "It just sold: even". Each fixed with a test that failed first.
- In the second fall practice, found before it was pushed: a missing bracket would have broken the whole page; two failed Bitcoin price reads in a row would have dropped every bet for that hour; coins with a quiet day were skipped although the tested rule includes them; the card could say it watched 0 coins just after a restart.

- In the $8k change, found before it was pushed: a coin whose creator had sold could be bought; one unlucky price check could hide a coin for a minute just as it jumped; the page still said the practice account did not use the new-coin list.

- In the new-coin practice, found before it was pushed: the first version read Hyperliquid's price list, which had only 8 new coins in 2026, so it would hardly ever have made a bet. It now reads the files the rule was tested on. Two more: a day without a file (2 days in two years, for some coins) would have closed a bet as if the coin was gone, and an empty list of coins would have skipped a day without a word.
- Two reviewers then went through TP1 and TP2 and the new practice. Eleven findings, all fixed with a test that failed first: a price file that comes late (10 of 270,000 in 2026 came 54 hours late) was never read again, so a bet could miss its target or not be made: it now waits up to 4 days; one file that cannot be read would have stopped the practice for good; a late first file moved a bet by some hours; a fall of exactly 5% or 20% was often not counted; a crash in the middle of a pool's price offer counted TP2 twice; a half-sold pool could be left for a better one it could not pay; the card said "behind" next to a profit; it did not say that $1M a day must be traded; its text stayed in the page after Sign out; two spacing slips on small phones; and three tests did not test all they named. Afterwards the code was broken on purpose in 95 ways, and the tests noticed every one (before: 50 of 78).
- In the callout practice, before it was pushed: it could ask GMGN two callout questions at once, which is over the free plan (5 points a second, 3 a question). Now one at a time with a pause, and five minutes' rest after a refusal.
- Found in the live trades of 26 December: a coin was bought at a newer, higher price and then judged by the older, lower price seen before the buy. That looked like a fall of 8%, so it was sold within a second or two (two trades, -$22.45 together). It came in with "a rising price does not block a buy" (pull request 83). Now a held coin of the practice is judged only by prices newer than its buy.

- After small buys were switched on again (27 December), "Why no buy today" still listed "small-coin buying is switched off" until midnight UTC, because the day's reasons are kept over a restart. That old reason is now dropped at the start when the buys are on.

## Not done, or not checked

- The callout practice has not run with a real key. GMGN's feed was read with its public test key only. GMGN gives a free key only to an account with $100 or more in it (seen by the owner on 26 December). The feed holds only callouts made on GMGN: 107 of 107 said so. Those made on pump.fun need pump.fun's own service: $10 a month and an identity check.

- The dollar goal ($100 in 4 hours, earlier 1 hour) was not reached. One rule passed its marks on past prices (test 44); on new days it has made one bet so far (-0.65%), which says nothing.
- The 200-closed-trades mark needed before real money was not reached; the real-money lock stays closed.
- Real money was never tested with a real order or wallet.
- The AI votes and the X check were never tried with a real AI key during this work.
- The signed-in Desk was never looked at during this work.
- Price delay on the live server is unknown; lateness was measured only on the test machine.
- The change to scan from $8k is on the live server since 26 December 12:51 UTC. Whether its scan finds coins shows only on the signed-in page, which was not looked at.
- The pool practice was not checked over several days.
- Published papers were read only through search summaries until test 45; of its 50 claims 32 were read at the source.
- TP1 and TP2 are in the main practice account for coins over $60k only (the owner's choice of 26 December). These exact rules have no test on past prices. The nearest ones lost: buying any new coin with +8/-8 (test 17, about -5% a trade) and two targets on small coins (test 37). TP1 then a sale back at the buy price comes out about even, a little below after costs.
- The FOMO site's trader data could not be read without a login.
- Not changed: the green line under the demo balance is always green.
- Visitors can read why a coin was sold if trades are shown (noted around PR #78).
- The fall practices run on the live server since 26 December and it can reach the futures price list. Whether its hourly price reads work cannot be seen from outside, and the new rule has no result from new data.
