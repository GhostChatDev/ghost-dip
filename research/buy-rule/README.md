# A better buy rule than the 15% jump? Written 26 Dec 2026, 21:09 UTC, before this search was run

**The owner's rule:** buy when the price is 2.55% or more above the lowest of the 2 minutes before.
**Data:** 1-minute prices of the 446 called coins of test 50. Coins split at random in two halves (seed 21). $500 or more traded in 5 minutes, $5k to $1M. Bought at the open of the next
minute that has a trade, if within 2 minutes; one trade a coin at a time; after a loss the coin rests an hour. Costs 5.3% up to $60k, 3% above. Stop before target within a minute.
**Tried, 360 mixes:** when: up 2.55%+, 5%+ or 15%+ in 2 minutes; up 2.55% to 15%; a dip (20% to 50% under the highest of 30 minutes, and the last minute up 2.55%+); a new high of 30 minutes, up
2.55%+. Size: $5k-8k, $8k-60k, $60k-1M, all. Age: any, 30 minutes+, 2 hours+. Sale: +8/-8% 5 min, +16/-8% 5 min, +30/-15% 15 min, +50/-20% 30 min, +100/-30% 60 min.
**How:** on half A the mix with the best average and at least 60 trades is picked. It is scored once on half B, and so is the owner's rule with the sale of today (+8/-8%, 5 min, all sizes).
**PASS on half B:** 50 trades or more, average above 0 after costs, above 0 without the best 3 trades. A pass on one day must then hold on the coins recorded since 20:53 UTC.

**First result:** picked on half A: a new high of 30 minutes at $5k to $8k, sold at +50/-20% or after 30 minutes. Half B: 78 trades, +3.62% each, +1.98% without the best 3: a pass.
The owner's 2.55% rule: 941 trades, -5.98% each. The rule of today: 662 trades, -6.51% each.
**Doubt, written at 21:09 UTC before the next checks:** a coin is in this data because somebody called it, often after it rose. The coins that died at $5k to $8k are missing. So:
(1) the same rule, buying only after the first callout of the coin; (2) the same rule on the coins recorded since 20:53 UTC while they were young, dead ones too, buying only after the
minute each was recorded. Both must have 50 trades, an average above 0 and above 0 without the best 3. If either fails, the rule fails. Nothing else is tried on the recorded coins here.

**Check 1, only after the first callout:** 88 trades, +0.62% each, but -0.93% without the best 3. **The rule fails.** The good first result came partly from hindsight in the data.
The owner's 2.55% rule on all coins: 1,580 trades, -5.74% each. The rule of today: 1,086 trades, -6.42% each. Check 2 is still run on the recorded coins, only to learn from it.

## The owner's candidate, written 21:18 UTC before it was run

Buy a coin of $10k to $100k when a minute closes above the highest price of the 15 minutes before it. Sell all at +50%, at -20%, or after 1 hour. The rest as above ($500 in 5 minutes, next
minute, costs, an hour of rest after a loss). It counts only without hindsight: buying after the first callout of the coin. PASS: 50 trades or more, average above 0 after costs, above 0
without the best 3. Then it must also hold on the coins recorded since 20:53 UTC. Shown beside it: the same coins and sale, bought at any minute with $500 traded, to see if the new high helps.

**Result: FAILED.** Without hindsight 529 trades, -8.44% each, 24% up, -8.75% without the best 3: 79 reached +50%, 292 were stopped at -20%, 158 ended after the hour. Bought at any minute, the
same coins lost -7.50%, so the new high did not help. Both $10k to $30k (-8.55%) and $30k to $100k (-8.26%) lost.

## The owner's second candidate, written 21:20 UTC before it was run

Buy 3 SOL ($183) of a coin of $10k to $50k when a minute closes above the highest price of the 30 minutes before it. No sale was named: +50%, -20% or 1 hour counts (the sale of the first
candidate); +8/-8% in 5 minutes is shown beside it. Same data, costs, checks and pass mark, without hindsight. 3 SOL moves a small coin's price more than 1 SOL: that extra is estimated from
the pump.fun curve, 2 x 2 SOL / the SOL in the curve, about 5.5% at $10k and 2.5% at $50k at most, and shown apart.

**Result: FAILED.** +50/-20% in an hour: 373 trades, -8.51% each, 25% up, -8.94% without the best 3 (62 targets, 221 stops, 90 by time). +8/-8% in 5 minutes: 467 trades, -6.64% each. With the
estimated extra cost of 3 SOL (about 4.1%): -12.6% and -10.7% a trade, about $23 and $20 lost on each $183 buy. Bought at any minute the same coins lost -9.07% and -6.77%: no clear gain from the high.

## Check 2, on 523 coins recorded while young, 20:53 to 22:43 UTC (run once, 23:54 UTC)

491 of the 523 coins were worth under $3k at the end; the middle coin had a trade in only 7 different minutes. Bought only after the minute each coin was recorded:

| Rule | Trades | Each, after costs | Without the best 3 |
|---|---|---|---|
| Picked: new 30-minute high, $5k to $8k, +50/-20%, 30 min | 19 | -13.81% | -24.78% |
| Owner: up 2.55%, +8/-8%, 5 min | 173 | -6.90% | -7.12% |
| The bot until 26 December: up 15%, +8/-8%, 5 min | 161 | -7.20% | -7.44% |
| Owner: $10k to $100k, new 15-minute high, +50/-20%, 1 hour | 56 | +0.75% | -1.82% |
| Owner: $10k to $50k, new 30-minute high, +50/-20%, 1 hour | 49 | +0.04% (about -3.9% with 3 SOL) | -2.87% |

**The picked rule is dead** (and has too few trades). The owner's two high rules came out even here, but fail the mark without the best 3, and lost over 8% on 529 and 373 trades before.
