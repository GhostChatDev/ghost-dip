# Build Ghost Rotation — Pump.fun paper research bot

Archived research proposal, not runtime instructions. For the Node 22 server, its $200 daily paper pause, optional paid AI and live safeguards, use [plan.md](plan.md) and [RISKS.md](RISKS.md). The Python replay and event-level research below are not implemented by this worker.

Paste this brief into a new project. Build working software, not just a plan. Leave the Freqtrade fork untouched. Use Python 3.12+ for the strategy, ledger and tests. Check current official Pump program definitions before choosing a decoder or quote library. Start offline with deterministic fixtures. No paid services without approval.

## Mission

Start with a configurable $55 paper balance. Study one market: standard SOL-paired Pump.fun launches on Solana, spot only. Scan multiple mints but hold one position at a time. Enter only at $8,000–$15,000 USD market cap inclusive. Attempt to exit at $35,000 or earlier on a net profit trigger or safety exit. Rotate to a different qualified mint after settlement. Permanently stop new entries at $10,000 settled USD cash with no positions or pending orders. Never count a token's quoted value as cash. This replaces the earlier $200 daily profit stop for this experiment. Safety stops always override the goal. Never promise a return or force a trade.

## 1. Measure before optimizing

- Use authorized read-only Solana data and official Pump event/account definitions. Support recorded replay first, then a read-only stream. Track creation, trades, curve reserves, fees, completion, migration, canonical PumpSwap quotes and timestamped SOL/USD. Record slot, transaction and instruction order, signature, event and receipt times, mint, trader, creator, side, amount and data quality. Use integer base units and Decimal USD. Deduplicate and reconcile forks, gaps and reconnects. Never use a ticker as identity.
- Collect ALL eligible launches, including dead tokens. For each first visit to the band, report how many reach $35k before a 12% executable loss or 180 seconds, how many actually allow the intended sale, and how many never sell. Split by $8–10k, $10–12k and $12–15k with nonoverlapping boundaries. Report missing coverage separately. Don't train only on winners or graduated tokens.
- Compute USD cap from marginal SOL price × verified total supply × contemporaneous SOL/USD, normalized for decimals. Label this supply-based valuation, not liquidity. Reject unsupported supply modes, Mayhem, custom quotes, unknown programs, unverified accounts and ambiguous mint/freeze controls. Use verified official quote math for the entire proposed order, not cap ratios. Keep the last usable quote timestamp visible.

## 2. Test this original signal, not a proven edge

Use event windows, not five-minute candles. No first-slot entries. Require 30 seconds of complete history, latest synchronized quote and feed heartbeat at most two seconds old, and a working sell quote. Require cap in band at decision and again immediately before simulated purchase. Reject if estimated average buy price implies cap above $15k. Do not chase jumps over the band.

Compare the latest 15 seconds with the preceding 15 seconds. Let B and S be USD buy and sell volume in the latest window; F=B−S; F0=previous net flow. Group wallets with strong prior evidence of shared control; never treat separate addresses as proof of separate people. Exclude creator-linked buys from positive evidence, retain all sells. Count U distinct buying groups, U0 previous count. C is the largest group's fraction of B. Reject zero denominators, incomplete data, suspected circular flows, creator selling in the last 30s, U<8, C>0.25, F<=0, F<=F0, U<=U0, or a nonpositive 15-second price change. Reject estimated immediate full round-trip loss over 6%, including fees and impact.

Rank remaining candidates with this transparent hypothesis. clip(x) = max(0,min(1,x)).

```
score = 100 * (0.35 * clip(F / (B+S))
             + 0.25 * clip((F-F0) / (B+S))
             + 0.25 * clip((U-U0) / U)
             + 0.15 * (1-C))
```

Require score >=60 on two observations at least 2 seconds apart with new trades. Pick highest score, then lowest round-trip cost, then mint ID for ties. If none qualify, wait. Log every rejection. All cutoffs are trial settings; freeze them before testing. Do not claim the score is a probability.

## 3. Size and rotate

- Default paper stake: at most 10% of settled cash, capped at $50, including entry costs. Reserve exit costs separately and reduce size or skip if needed. No borrowing, averaging down, doubling after losses or simultaneous orders. Never increase risk to make the dollar target possible.
- Run three isolated paper portfolios on identical events: A exits at $35k cap; B exits at the first of $35k or $50 net profit; C at the first of $35k or $80 net profit. Default B. All use the same safety exits. Net profit = estimated proceeds for selling every held unit after all exit costs minus actual full entry debit and any other trade costs, counted once. Record realized profit separately. If cap is reached first, sell even if profit is below the dollar target. Report which goals were unreachable at entry size. Never book a trigger as a fill.
- Test safety exits at a 12% net position loss, creator sale, two consecutive nonoverlapping 5-second windows of negative flow, or 180 seconds held, whichever comes first. These are attempts, not guaranteed loss limits. Block new entries on missing prices or an unresolved exit. During migration, wait for a verified executable pool; do not invent a fill. Alert on stuck inventory, mark unquotable exposure conservatively at zero for risk, and keep tracking recovery without claiming cash.
- Pause new entries for the UTC day at 5% marked equity loss from day start or three consecutive losses. Halt for manual review at 15% drawdown from peak equity. Include a manual emergency stop, cancel pending buys and retain protective exit handling. Persist locks, daily baseline, peak, positions, fees, pending actions and goal across restarts. Recheck all limits atomically before each exposure increase. Never re-enter a traded mint during the run. Only rotate after confirmed simulated settlement. No reset of the $10k goal on restart or midnight.

## 4. Prove or reject it

- Replay in receipt order with no future information. Price at the next executable state after modeled delay. Include price impact, protocol and creator fees, network and priority fees, account funding and recoveries, slippage, failed transactions and illiquid exits. Read applicable fee state instead of hardcoding it. Stress test 0.5s, 2s and 5s delays, doubled costs and complete position loss. State where historical replay cannot model our impact on others.
- Sanity check only: ignoring impact and network costs, $5.50 × [(35000/15000) × (0.9875/1.0125) − 1] ≈ $7.02 profit. This is not $50. Never substitute this shortcut for fills.
- Compare the score with a band-only baseline and seeded random eligible entries under identical risk limits. Split chronologically by launch, prevent window overlap across splits, tune only on older data and evaluate once on untouched later launches. Report sample sizes, trade frequency, average net dollars per trade, worst drawdown, failed exits, $50/$80 hit rates and time to goal or ‘not reached’. Include no-trade days. Estimate uncertainty by resampling whole days. Never present a hypothetical streak as a forecast.
- Reject the strategy if unseen net expectancy is not positive after stressed costs, it fails to beat the baseline, or risk rules are bypassed. If evidence is thin, mark inconclusive. Require at least 30 forward paper days and 100 closed paper trades before human review; no automatic promotion. Revisions need a new version and fresh unseen data. Never self-modify during a run.

## 5. Delivery

Provide source, replay fixtures, setup commands, README, RISKS.md, a paper-only status view, a decision and fill log and automated behavior tests. Show cash, holdings, executable exit value, costs, realized net results, lock reasons and progress to $10k. Test cap boundaries including a jump from $7,999 to $15,001, score arithmetic, stale data, duplicate events, migration, failed sells, exit priority, rotation, midnight, restart and the permanent goal lock. Run tests and report actual results. Clearly separate synthetic, historical and forward paper evidence.

No real orders, wallet connection or private keys in this build. Any future real execution is separate, server-only, disabled by default and requires both TRADING_MODE=live and explicit in-app activation after risk acknowledgment, separate balances, server-side limits and a kill switch. Explain total-loss risk, scams, failed sales, fees, outages, key theft, local law and taxes. This is an experiment, not financial advice.

References to recheck: https://github.com/pump-fun/pump-public-docs ; https://pump.fun/docs/fees ; https://arxiv.org/abs/2602.14860 ; https://arxiv.org/abs/2610.39458 .
