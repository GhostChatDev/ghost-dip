# PLAN: Ghost Dip — compound and rotate

A web app on Solana (pump.fun) for its owner: the desk (`runner.mjs --desk`) buys a coin with momentum that passed a safety scan, takes profit, puts the profit back into the next stake, and moves to the next coin. Paper first.
This plan replaces PLAN-best-bot.md (its edge report is job B2 here).

**Hook:** brakes before the engine. The stake grows only while the scan, the stops and the numbers say it may.
**First version has:** a safety gate on every buy, an edge-or-luck report, pauses after losses, a stake that grows with the bankroll, a liquidity check on every buy.
**Left for later:** bigger pools after a coin graduates, several coins at once, followed wallets, random-entry test in replay, tamper-proof journal.
**Saved:** on the server disk (`state.json`), same format as today.

## What your idea needs, and what the code does today

| Your idea | Today | Where |
|---|---|---|
| Profit goes back into the trade | No. Stake is the smaller of $5 and 10% of cash, so it stops growing at $50 | strategy.mjs:98, :11 |
| Take profit, then move on | Yes. Sells at +20%, -8%, 10 minutes or $35k cap, one coin at a time, never the same coin twice in a row | strategy.mjs:130-138, :170 |
| Momentum | Yes. 15+ buys in 5 min, buys 2x sells, price rising, cap $8k-$15k | strategy.mjs:43, :170 |
| Scanned and safe | Half. The feed already counts different buyers, the top buyer's share and whether the creator sold, but plan.md:38 says that list "is a view only: nothing in it changes a buy" | feed.mjs:147-164 |
| Keeps going until $10k | Blocked. Paper buying stops for the day at -$2 or +$200 | strategy.mjs:169 |

So three things are missing: the safety gate, a growing stake, and limits that grow with the bankroll.

## The numbers (I ran them; they are a model, not a promise)

Fees are 2.25% a side (strategy.mjs:119). After fees a win at +20% adds 14.7% of the stake and a stop at -8% costs 12.1% of it.
- Break-even: 45.3% wins with no rug pulls. Each 1% of trades that end in a rug pull (I assumed 60% of the stake lost) adds about 1.8 points: 50.6% wins needed at 3% rugs, 54.2% at 5%.
- Trades to turn $55 into $10,000, at 60% wins and 3% rugs: 2,191 with 10% of the bankroll a trade, 970 with 25%. At 55% wins: 5,011 and 2,565. At 50% wins it shrinks.
- One month at 25% a trade means about 32 good-enough trades every day. The bot's real trades a day and win rate were never measured live.
- **Liquidity ceiling.** A curve holds 30 to 115 SOL (README section 1). Buying 1 SOL into a 40 SOL curve fills 2.5% above the price seen, 2 SOL 5%, and about the same again on the way out. Past roughly 0.25 to 0.5 SOL a trade in the $8k-$15k band, the curve eats the edge. Above that the profit grows in a straight line, not faster and faster: in my best case (0.5 SOL, 60% wins, 32 trades a day) about 12 SOL a month. I did not check the SOL price.

Plain: compounding is real and worth building. The safety gate matters most, because rug pulls are what turn a winning rule into a losing one. Nothing here makes $10k in a month certain.

## Ideas taken from the repos in the post

- freqtrade (docs read): four protections — cooldown after a sale, stop after several stop-losses in a window, stop at a max drawdown on the equity curve, lock a low-profit pair. Job B3.
- quant-trading-math (README read): stake size from the edge, "is it real or luck" tests. Jobs B2 and B4.
- jesse (README read): test the entry rule against random entries. Left for later.
- ai-hedge-fund (README read): kill switch, approval step, a ledger that shows tampering. Kill switch exists; ledger left for later.
- Not read: the other 16.

## Files

| File | What | |
|---|---|---|
| safety.mjs (new, B1) | `SAFE` numbers, `safety(coin)` gives `{ok, why}` | DOOR |
| stats.mjs (new, B2) | `EDGE` numbers, `edge(closes)` gives `{closes, mean, t, drawdown, verdict}` | DOOR |
| protect.mjs (new, B3) | `PROTECT` numbers, `guard(book, now)` gives `{ok, why, until}` | DOOR |
| strategy.mjs | RULES gets `compound` and `stakeCap` (B4) | owner approves |
| tests/safety2.test.mjs, tests/edge.test.mjs, tests/protect.test.mjs, tests/compound.test.mjs (new) | one test per rule | GUARD |

**My guesses:** every threshold below; that the desk snapshot can carry the new fields; that the small cards' field names stay as the big jobs name them.
**Cost guess (estimates):** big jobs 800 to 2,500 credits each, small jobs 50 to 300 each.

## YOU (only you can do these)
- Approve commits that touch stake, limits or the way things are saved.
- Pay for the always-on server and switch `GHOST_COMPOUND=on` there yourself, after B2 shows a verdict.
- Keep real USDC off until the paper gate (200 closes with a net profit, strategy.mjs:82-94) and RISKS.md.

## BIG JOBS (in this order, one session each, merge between them)

### B1. Safety gate
Agent: Ghost Architect, Think harder, budget 2,500.
```
Add a safety gate to every paper buy of my web app "Ghost Dip".

Create safety.mjs: a pure function safety(coin) that returns {ok, why}, and a SAFE object of named numbers at the top. It uses the numbers feed.mjs already computes for each coin (buyers30, topShare, creatorSold, near feed.mjs lines 147 to 164).
Rules:
1. creatorSold true: no buy, why "creator sold".
2. creatorSold null: no buy, why "creator unknown". Unknown never counts as safe.
3. topShare above 0.35: no buy, why "one wallet holds the buying".
4. buyers30 under 8: no buy, why "too few different buyers".
5. The gate runs before the paid AI review, so a refused coin costs no AI money.
6. While a coin is held and its creator sells, the paper book sells at once with the reason "creator sold".
Wire it into the one decision path in engine.mjs. Add the last answer as the field safety to the desk snapshot in desk.mjs. Real mode and its limits stay as they are.
Tests in tests/safety2.test.mjs (new): one test for each rule, one for a coin that passes, one that shows the AI review is never asked for a refused coin. Leave every existing test file as it is.
Done when:
- node --test tests/safety2.test.mjs passes
- npm test passes
- a replay of a recorded tape still runs
```
Look for: fewer buys in replay, and the reason for each refused coin.

### B2. Edge-or-luck report
Agent: Ghost Solver, budget 2,000. Start only after B1 is merged.
```
Add an edge-or-luck report to my web app "Ghost Dip".

Create stats.mjs: pure functions, no clock, no network, with an EDGE object of named numbers at the top (T_MIN 2, CLOSES_MIN 200, CLOSES_STRONG 400, TRADES_MIN 30). edge(closes) takes the net of each closed paper trade after fees and returns {closes, mean, t, drawdown, verdict}: t is the mean divided by its standard error, drawdown is the deepest fall of the running total.
Verdict: under 30 closes "not enough trades"; t under 2 or under 200 closes "no evidence of edge"; t 2 or more with under 400 closes "unproven"; else "edge looks real".
Print it in paper-report.mjs and add it as the field edge to the desk snapshot in desk.mjs, from the paper journal only. It shows only and gates nothing in this job.
Tests in tests/edge.test.mjs (new): a made-up winning journal, a journal of +1 and -1 in turn, 10 closes, and a drawdown worked by hand.
Done when:
- node --test tests/edge.test.mjs passes
- npm test passes
```
Look for: the verdict on your own journal.

### B3. Pauses after losses
Agent: Ghost Architect, budget 2,500. Start only after B2 is merged.
```
Add loss protections to the paper book of my web app "Ghost Dip".

Create protect.mjs: a pure function guard(book, now) that returns {ok, why, until}, and a PROTECT object of named numbers at the top.
Rules:
1. Three sales with the reason "stop" inside 30 minutes: no new buys for 15 minutes.
2. Bankroll 20% under its highest value: no new buys until the owner presses Start again.
3. A daily loss of 6% of the bankroll at the start of the day: no new buys until the next day. Only when RULES.compound is 1; with compound 0 the daily limits of today stay.
4. Sales always keep running during a pause.
Wire it into the one decision path in engine.mjs and add the answer as the field guard to the desk snapshot in desk.mjs. Real mode and its limits stay as they are.
Tests in tests/protect.test.mjs (new): one for each rule, and one that shows a held coin is still sold during a pause.
Done when:
- node --test tests/protect.test.mjs passes
- npm test passes
```
Look for: the pause and its reason on the desk after three stops in replay.

### B4. Growing stake with a liquidity check
Agent: Ghost Solver, budget 2,500. Start only after B3 is merged. This job is about money: read the diff before you approve.
```
Add a growing stake to the paper book of my web app "Ghost Dip".

In strategy.mjs add two RULES: compound 0 and stakeCap 500. With compound 0 everything stays as today. With compound 1, stakeUsd is stakePct times the bankroll (cash plus the cost of an open position), at most stakeCap, and the paper book keeps buying while cash is under 10000.
Liquidity check, compound 1 only: the buy quote and the sell-back quote for that stake already exist (jupQuote). When the sell-back price is more than 8% under the buy price, halve the stake and ask again, at most 3 times; after that, no buy, with the reason "too thin for this stake".
The desk switches compound on for the paper book only when the server has GHOST_COMPOUND=on. Add the next stake as the field stake to the desk snapshot in desk.mjs. The texts in roles.mjs and serviceRules.mjs that name the stake and the daily limit read their numbers from RULES. Real mode ignores all of this and keeps its limits.
Tests in tests/compound.test.mjs (new): compound 0 gives the stake of today; a bankroll of 200 with stakePct 0.1 gives 20; the cap holds; a thin quote halves the stake; three thin quotes give no buy; the real-mode limits are the same as before.
Done when:
- node --test tests/compound.test.mjs passes
- npm test passes
- old replay rule files still load
```
Look for: in replay with compound 1, the stake rising after wins and falling after losses.

### B5. Always-on paper run (yours: it costs money)
Deploy from render.yaml, set `GHOST_COMPOUND=on`, let it run. Read the verdict after 200 closes. If it says "no evidence of edge", change rules in replay, never with money.

## SMALL JOBS (Ghost Budget or Ghost Small, any day)

S1, S4, S6 and S8 share deskpage.mjs: send them one after the other. New lines go in the paper details panel and show "-" with no value (DESIGN.md).

### S1. Safety line on the desk (after B1)
```
Add the safety answer to the desk of my web app "Ghost Dip".

Files: deskpage.mjs
Rules:
- One line in the paper details panel: "Safety: " and the why text of the snapshot field safety, green when ok, plain when refused.
Done when:
- the line shows "-" with no value
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S2. Safety words on the SCANNER card (after B1)
```
Write the safety rules on the SCANNER card of my web app "Ghost Dip".

Files: serviceRules.mjs
Rules:
- The scan rule text ends with: " · creator still holds · top buyer under 35% · 8+ different buyers in 30 s", with the two numbers read from SAFE in safety.mjs.
Done when:
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S3. Boundary test for the safety numbers (after B1)
```
Add a boundary test for the safety gate of my web app "Ghost Dip".

Files: tests/safetyedge.test.mjs (new), safety.mjs
Rules:
- The test reads each number from SAFE and checks the answer flips exactly at it: topShare 0.35 passes and 0.36 is refused; 8 buyers pass and 7 are refused.
Done when:
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S4. Edge verdict on the desk (after B2)
```
Add the edge verdict to the desk of my web app "Ghost Dip".

Files: deskpage.mjs
Rules:
- One line in the paper details panel: "Edge: " and the verdict of the snapshot field edge, green only for "edge looks real".
Done when:
- the line shows "-" with no value
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S5. Drawdown line in the report (after B2)
```
Add the deepest fall to the daily report of my web app "Ghost Dip".

Files: paper-report.mjs
Rules:
- One new line: "Deepest fall: $" and the drawdown from stats.mjs with 2 decimals, "-" under 30 closes.
Done when:
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S6. Pause reason on the desk (after B3)
```
Add the pause reason to the desk of my web app "Ghost Dip".

Files: deskpage.mjs
Rules:
- One line in the paper details panel: "Buying: on" when the snapshot field guard is ok, else "Buying paused: " and its why text, in the danger colour.
Done when:
- the line shows "-" with no value
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S7. Protections in the risk docs (after B3)
```
Write the paper protections into the docs of my web app "Ghost Dip".

Files: RISKS.md
Rules:
- A new section "Paper protections" with the three pauses in plain words, their numbers as in PROTECT in protect.mjs, and the sentence "Sales keep running during a pause."
Done when:
- the section is in RISKS.md
Change no other file. If something is missing, stop and ask me.
```

### S8. Next stake on the desk (after B4)
```
Add the next stake to the desk of my web app "Ghost Dip".

Files: deskpage.mjs
Rules:
- One line in the paper details panel: "Next stake: $" and the snapshot field stake with 2 decimals.
Done when:
- the line shows "-" with no value
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S9. Compounding in the docs (after B4)
```
Write how the growing stake works into the docs of my web app "Ghost Dip".

Files: README.md
Rules:
- A new section "The growing stake (paper)" after "Run the desk": the stake is a share of the bankroll, at most stakeCap, halved when the coin is too thin, on only with GHOST_COMPOUND=on, never in real mode.
Done when:
- the section is in README.md
Change no other file. If something is missing, stop and ask me.
```

### S10. Stake in the daily report (after B4)
```
Add the stake to the daily report of my web app "Ghost Dip".

Files: paper-report.mjs
Rules:
- Each day line ends with the smallest and the biggest buy of that day in dollars, from the journal rows (price times qty plus fee).
Done when:
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

## NEXT SMALL JOBS (titles only)
1. Refused-coin count by reason in the daily report (after B1)
2. Colour for "unproven" on the desk (after S4)
3. Pause end time on the desk (after S6)
4. Bankroll high-water line in the report (after B3)
5. Words pass on the RISK card (after B4)
6. Stake cap shown beside the next stake (after S8)
7. Trades a day in the report (after B2)
8. Win rate by exit reason on the desk (after B2)

## 10 OUT OF 10 (what is still missing)
- A measured win rate, rug rate and trades a day from a real feed. Until B5 they are unknown, and they decide everything.
- A way past the liquidity ceiling: trading coins after they graduate to a bigger pool. A later big job, only if B2 shows a real edge.
- Real money: stays off, owner only, after the paper gate.
