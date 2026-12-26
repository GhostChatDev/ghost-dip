# Journal

Every trading test, what was built and what was fixed, from the work of 23 to 26 December 2026 (UTC).

**Read this first**

- No rule here has been shown to make money. The goal, to make $100 in 4 hours (at first it was 1 hour), has not been reached.
- Best lead so far: betting that a coin's price will fall back after a sharp rise over 4 hours, only while Bitcoin is up on the day (tests 27 to 31). On past prices it made about $1 a day with bets of about $61 (1 SOL, a unit of the Solana currency). It may well be luck: it was the best of 9,216 versions tried, part of its recent gain came from the whole market falling, and an earlier version of the idea failed on coins it had never seen (test 26). Such a bet can lose more than an ordinary buy. A practice-money version has been running on the live page since 26 December (pull request 80). It had no finished bets when this was last updated.
- No result here comes from a real trade. The numbers come from past prices, live price quotes, made-up test markets, practice money and published summaries. No real order was placed during this work.
- The research scripts and price data were kept outside this repository, in a temporary work folder, so they can be lost. The numbers were copied from the test outputs and were not run again for this journal.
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
- **Result:** PENDING. Reference on 67 unused coins (usual/careful fills): A 115 trades -3.9%/-7.2%; B 97 -2.3%/-6.0%; C 31 +7.4%/+0.1%; D 66 +1.4%/-0.6%. Extra check on 136 new coins: the four rules +0.4% to -1.5% per trade. A 115-minute recording of bigger coins: typical 1-hour change under 0.5%.
- **Verdict:** Not yet judged
- **Weak points:** Must be run after 28 December 18:38 UTC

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

## Faults found and fixed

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
- In the second fall practice, found before it was pushed: a missing bracket would have broken the whole page; two failed Bitcoin price reads in a row would have dropped every bet for that hour; coins with a quiet day were skipped although the tested rule includes them; the card could say it watched 0 coins just after a restart.

- In the $8k change, found before it was pushed: a coin whose creator had sold could be bought; one unlucky price check could hide a coin for a minute just as it jumped; the page still said the practice account did not use the new-coin list.

## Not done, or not checked

- No tested rule was shown to be profitable; the dollar goal ($100 in 4 hours, earlier 1 hour) was not reached.
- The 200-closed-trades mark needed before real money was not reached; the real-money lock stays closed.
- Real money was never tested with a real order or wallet.
- The AI votes and the X check were never tried with a real AI key during this work.
- The signed-in Desk was never looked at during this work.
- Price delay on the live server is unknown; lateness was measured only on the test machine.
- The change to scan from $8k has not yet run on the live server.
- The pool practice was not checked over several days.
- The three-day forward test is pending until 28 December 18:38 UTC.
- Published papers were read only through search summaries.
- The FOMO site's trader data could not be read without a login.
- Not changed: the green line under the demo balance is always green.
- Visitors can read why a coin was sold if trades are shown (noted around PR #78).
- The fall practices run on the live server since 26 December and it can reach the futures price list. Whether its hourly price reads work cannot be seen from outside, and the new rule has no result from new data.
