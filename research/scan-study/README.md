# Rules from data and math. Written 26 Dec 2026, 21:22 UTC, before anything below was run

**1. The math.** A trade ends at +T%, at -S%, or by time, and costs C% there and back. If the price is as likely to go up as down, it reaches +T before -S in S / (T + S) of the cases, and every
sale rule then loses exactly C. To break even it must reach +T in (S + C) / (T + S). The study shows both numbers beside what really happened, so one sees if the sale or the entry is at fault.

**2. The data.** Every minute of the 446 called coins (test 50) after their first callout, $5k to $1M, $500 traded in 5 minutes. Known at that minute: size, rise in 2, 5 and 15 minutes,
distance under the highest of 30 minutes, age, volume of 1 and 5 minutes against the size, how jumpy the last 10 minutes were, callers in the last 5 minutes and so far.

**3. The rule.** On half A (coins split at random, seed 22) a ridge regression on the ranks of these numbers, their squares and products predicts the profit after costs, for five sales
(+8/-8 5 min, +16/-8 5 min, +30/-15 15 min, +50/-20 60 min, +100/-30 60 min). Its strength and the sale are chosen inside half A only, by leaving out one fifth of the coins at a time. It buys
where the prediction is in the top 5% of half A. Scored once on half B, one trade a coin at a time, an hour of rest after a loss.
**PASS:** 50 trades or more on half B, average above 0 after costs, above 0 without the best 3, and the same on coins recorded while young, dead ones too. Half B's coins were partly used by the
earlier searches of today, so a pass here alone is not enough.

**4. The full scan.** `scanlog.py` saves from now on, every minute, what GMGN shows of each young pump.fun coin: buys, sells, holders, top 10 share, bundled and insider wallets, callouts. With
the prices that follow, the same method is used on those numbers later. That test gets its own pass mark before it is run.

## Results

**Math:** +8/-8% in 5 minutes: a fair coin would win 50%, 81% is needed after costs, 30% was reached. +16/-8: 33, 54, 21. +30/-15: 33, 44, 20. +50/-20: 29, 36, 14. +100/-30: 23, 27, 7. The
coins do worse than a fair coin at every sale, so no choice of target and stop can make them pay: the entry is at fault.
**Numbers (half A, +30/-15%):** no fifth of any number was above 0. Least bad: big coins (-2.7%), little volume for the size (-3.4%), calm prices (-3.9%), old coins (-5.6%). Worst: the
fastest rises (-11.6%), the most volume (-12.2%), the jumpiest (-12.3%). So a sudden jump, the rule of today, is among the worst moments to buy.
**The rule:** half A, left-out coins: 151 trades, -3.45%. **Half B, once: 71 trades, -4.78% each, -5.21% without the best 3. FAILED.** (Any minute: -5.85%.)
