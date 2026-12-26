# Does the $5k floor help or hurt? Pass mark written 26 Dec 2026, 20:52 UTC, before any coin was recorded or any price read

Ghost Dip buys a sudden jump. On 26 December its smallest coin went from $8k to $5k without a test. This is the test.

**Coins:** `record.py` lists new pump.fun coins on GMGN every minute for about 2 hours, each one while it is 1 to 20 minutes old and has had 60 trades. A coin
stays in the list whatever becomes of it: nothing is picked by how it ended. `prices.py` then reads 30-second prices of the first hour of each coin's life.

**The rule, nothing to choose:** the price at the end of a half minute is 15% or more above the lowest price of the 2 minutes before, higher than 5 minutes ago (or
than its first price) and $500 or more was traded in 5 minutes. Buy at the opening price of the next half minute that has a trade, if that is within a minute.
Sell as Ghost Dip does: up to $60k all at +8%, above it half at +8% and the rest at +16% or back at the buy price; all at -8%; after 5 minutes at the last price. If a
half minute touches both the stop and the target, the stop counts. A coin that lost is left alone for an hour. Cost there and back: 5.3% up to $60k, 3% above.

**Two groups by the size at the buy:** A = $5k up to $8k, B = $8k to $1M. Each jump counts by itself; no limit on open trades.

**Marks**
1. Fewer than 100 trades in A: not judged.
2. A PASSES if its average after costs is above 0 and still above 0 without its 3 best trades.
3. If A loses, the floor HURTS, and the advice is to go back to $8k. If A loses less than B, that is said too, but a smaller loss is not a pass.

**Not in this test:** the counts of buyers and sellers, the 20 different traders, the safety checks and the AI votes. GMGN's prices do not hold them. Two hours of one day only.

## Second question: can the losses teach a better rule? Written 20:55 UTC, before any price of the recorded coins was read

Ghost Dip lost $63.51 in 21 trades on 26 December, 19:19 to 20:24 UTC: 6 won (+$37.98), 8 were stopped (-$77.21, about 16% each, not 8%), 6 were sold within half a minute
because News warned after the buy (-$17.84), 1 on the word of two models (-$6.09). The ideas below come from those trades. 21 trades are far too few to pick a rule from.

**Tried, all 90 mixes:** the jump at most 50%, at most 100%, or any; buy at once, or only if the price is still as high half a minute later; sell at +8/-8% in 5 minutes,
+8/-15% in 5, +16/-8% in 5, +30/-15% in 10, or +8% and no stop in 5 (all at once, no TP1); coins of $5k to $8k, $8k to $60k, or $5k to $1M.

**How:** the coins are split by birth. On the first half the mix with the highest average after costs and at least 40 trades is picked. That one is scored once on the second half.
**It PASSES only if** the second half has at least 50 trades, an average above 0 after costs, and still above 0 without its 3 best trades. If it fails, no other mix is tried on
the second half. Test 17 tried 1.9 million settings on such coins and every finalist lost on new data, so a fail is likely.
