# PLAN: Ghost Dip — make it the best bot it can honestly be

A web app on Solana (pump.fun), paper first, one desk (`runner.mjs --desk`), for its owner.
Hook: it proves its edge with math before it ever asks for more money. Most bots hide luck; this one shows it.
Goal you gave: $10,000 a month. Read the truth section first — the plan serves that goal the only honest way.

## The truth about $10k a month (no bot can promise it)

- Today: paper bankroll about $55 (BUILD-PLAN.md:8), stake $5 (strategy.mjs:11). Your own plan.md:5 already says a $5 stake gains about $12.50 at best before fees, and the +20% take-profit makes it about $1 a trade before fees.
- Fees are 2.25% + $0.02 per side (strategy.mjs:119). On a $5 trade that is about $0.25 round trip. The edge must beat that every time.
- $10k a month at a very good 10% a month needs about $100,000 of capital. At 2% a month it needs $500,000. No rule change turns $55 into $10k a month; anyone who says otherwise is selling you something.
- So the plan is a ladder: (1) prove the edge is real, not luck, (2) run it always-on and verify with real feeds, (3) only then raise the stake step by step, each step your decision, each step gated by the stats. If the edge is not real, the best bot is the one that tells you and stops.

First version of this plan has: edge-or-luck report, random-entry test in replay, tamper-proof journal, always-on proof, a stake ladder gated by stats.
Left for later: smart-wallet following, more coins at once, more strategies, any real-money scale-up before the gate.
Saved: on the server disk (`~/.ghost-pump/state.json`), as today.

## Files (real names, kept for ever)

| File | What | Door / guard |
|---|---|---|
| strategy.mjs | RULES: stake, stops, caps | DOOR (numbers only, owner-approved) |
| stats.mjs (new, B1) | pure math: sharpe, t-stat, drawdown, verdict; thresholds at the top | DOOR for thresholds |
| paper-report.mjs | daily report, calls stats.mjs | |
| replay.mjs | backtester, random-entry baseline (B2) | |
| ledgerhash.mjs (new, B3) | hash chain over journal lines | |
| tests/edge.test.mjs, tests/replayrand.test.mjs, tests/ledgerhash.test.mjs (new) | one test per rule | GUARD |
| desk.mjs / deskpage.mjs | show the verdict, never gate on it silently | |

My guesses: you want the ladder kept paper-only until you say otherwise; thresholds t≥2 and 200+ closes are starting values, not proven ones.
Cost guess (estimates): big jobs 600–2,000 credits each; small jobs 50–300 each.

## YOU (only you can do these)

- Approve every commit that touches money numbers (RULES), the journal format, or workflows.
- Pay for the always-on server (Render, render.yaml) and watch one full paper cycle on it.
- Decide each rung of the stake ladder. Never fund the bot wallet beyond money you can lose (RISKS.md).
- Read each pull request and let the checks go green before merge.

## BIG JOBS (in this order, one session each)

### B1. Edge-or-luck report
Agent: Ghost Solver (sums), Think harder, budget 2,000.

```
Add an edge-or-luck report to my web app "Ghost Dip".

Create stats.mjs: pure functions, no clock, no network. Input: closed paper trades from paper-report.mjs (net per close after fees). Output: mean, standard error, Sharpe-style t-stat (mean/stderr), max drawdown of the cumulative net, and a verdict: "no evidence of edge" when t < 2 or closes < 200, "unproven" when t >= 2 but closes < 400, "edge looks real" otherwise. Thresholds are named constants at the top of stats.mjs. Fewer than 30 closes: verdict "not enough trades".
Wire it into paper-report.mjs as extra lines; it never changes any trade or gate.
Tests in tests/edge.test.mjs (new): a made-up winning journal gives t >= 2; a zero-edge journal (alternating +1/-1) gives "no evidence of edge"; 10 closes gives "not enough trades"; drawdown of a known series matches by hand.
Done when:
- node --test tests/edge.test.mjs passes
- npm test passes
- the report prints the verdict and never writes anything
```
Look for: the verdict on your own journal. If it says "no evidence of edge", that is the report working, not failing.

### B2. Random-entry test in replay
Agent: Ghost Solver, budget 2,000. Start only after B1 is merged.

```
Add a random-entry baseline to my web app "Ghost Dip".

In replay.mjs add a flag --random N: replay the same recorded tape N times (default 20) where entries are picked at random moments on coins that pass the basic validity checks, with the same exits, fees and stake as the real rules. Random comes only from a seed passed in (--seed, default 1), so the same seed gives the same result.
Print the real rules' net next to the random baseline's mean and best. If the real net is below the random mean, print "rules add nothing on this tape".
Read-only as today: never writes state.json, never touches the network.
Tests in tests/replayrand.test.mjs (new): same seed twice gives identical output; the baseline uses the same fee math as strategy.mjs; a tape where the rules win shows real net above the baseline mean.
Done when:
- node --test tests/replayrand.test.mjs passes
- npm test passes
```
Look for: real rules beating random on your recorded tapes. If they don't, change rules in replay, never with money.

### B3. Tamper-proof journal
Agent: Ghost Architect, budget 2,000. Careful: it changes how things are saved, so it is big and needs your tap.

```
Add a hash chain to the journal of my web app "Ghost Dip".

Create ledgerhash.mjs: each journal line gets a hash of (previous hash + the line's own bytes), using Node's built-in crypto. Old journals without hashes still load and are reported as "unchained history", never rewritten. New lines are chained from the last line.
audit.mjs checks the chain and reports the first line that does not match, never guesses a repair.
Tests in tests/ledgerhash.test.mjs (new): editing one old line is detected at that line; deleting a line is detected; an old unchained journal loads without a crash; a fresh chain verifies clean.
Done when:
- node --test tests/ledgerhash.test.mjs passes
- npm test passes
- old state.json files load unchanged
```
Look for: "Audit: clean" on your real journal after the first chained close.

### B4. Always-on proof and the stake ladder
Agent: Ghost Architect, budget 3,000. Money decisions inside are yours alone.

```
Build the stake ladder for my web app "Ghost Dip", paper only.

Add to strategy.mjs a LADDER table (paper stakes 5, 10, 25, 50 USD) where each rung unlocks only when the edge report (stats.mjs) says "edge looks real" at the current rung's closes, and the owner sets GHOST_RUNG in the server environment. Default rung 0 (stake 5). The bot never raises its own rung. Live mode ignores the ladder entirely and keeps its existing limits.
Show the current rung, the verdict and the next rung's requirement on the desk (desk.mjs snapshot, deskpage.mjs one card line).
Tests in tests/ladder.test.mjs (new): rung cannot rise without the env value; a "no evidence" verdict blocks the next rung; live limits are unchanged.
Done when:
- node --test tests/ladder.test.mjs passes
- npm test passes
- the desk shows rung and verdict
```
Look for (owner step, money): deploy from render.yaml, watch one full paper cycle with real feed age at buy, restart once, history survives. Only then consider rung 1 — still paper.

## SMALL JOBS (Ghost Budget or Ghost Small, any day)

### S1. Verdict on the desk (after B1)
```
Add the edge verdict to the desk of my web app "Ghost Dip".

Files: desk.mjs, deskpage.mjs
Rules:
- Add the verdict string from stats.mjs to the status snapshot, paper journal only, same privacy rule as the other paper fields.
- Show it as one line under the stats card, plain colour for "no evidence", green only for "edge looks real".
Done when:
- the line shows on the desk and reads "-" with no journal
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S2. Verdict thresholds door (after B1)
```
Make the edge report thresholds of my web app "Ghost Dip" named and tested.

Files: stats.mjs, tests/edge.test.mjs
Rules:
- The constants stay at the top of stats.mjs: T_MIN 2, CLOSES_MIN 200, CLOSES_STRONG 400, TRADES_MIN 30.
- One test reads each constant and checks the verdict flips exactly at its boundary.
Done when:
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S3. Report line for drawdown (after B1)
```
Add max drawdown to the daily report of my web app "Ghost Dip".

Files: paper-report.mjs
Rules:
- One new line: "Max drawdown: $X (deepest fall of the total net)", from stats.mjs, "-" when under 30 closes.
Done when:
- the line prints on a made-up journal and npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S4. Random baseline count (after B2)
```
Make the random baseline count of my web app "Ghost Dip" a named default.

Files: replay.mjs
Rules:
- The default N for --random is a named constant RANDOM_RUNS = 20 at the top of the file; --random 50 still works.
Done when:
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S5. Ladder card words (after B4)
```
Write the ladder card words of my web app "Ghost Dip".

Files: serviceRules.mjs
Rules:
- One new SERVICE_RULES entry id 'ladder', name 'LADDER', rule text: "Paper only. The next stake unlocks on a proven edge and the owner's word. The bot never raises it alone."
Done when:
- the card shows the line and npm test passes
Change no other file. If something is missing, stop and ask me.
```

### S6. Audit line for the chain (after B3)
```
Add the chain state to the audit line of my web app "Ghost Dip".

Files: audit.mjs
Rules:
- The clean line ends with ", chain ok" when every chained line verifies, ", unchained history" when old lines have no hashes.
Done when:
- npm test passes
Change no other file. If something is missing, stop and ask me.
```

## NEXT SMALL JOBS (titles only)

1. CSV export column for the verdict (after B1)
2. Drawdown line on the desk card (after S1)
3. Random-baseline seed shown in replay output (after B2)
4. Words pass on the ladder card (after S5)
5. Colour for "unproven" in the desk verdict (after S1)
6. Report grouped by rung (after B4)
7. Chain length on the audit line (after S6)
8. One-line weekly summary in the report (after B1)

## 10 OUT OF 10 (what is still missing)

- Live feed proof on a real server (B4, owner's money) — nothing here is verified against PumpPortal or Solana yet.
- A real edge. The stats can only measure it, not create it. If B1+B2 say "no evidence", the honest best bot stops, and the $10k goal needs a different engine, not a bigger stake.
- Real-money scale-up: stays off, owner-only, after the 200-close gate and RISKS.md, with money you can lose.