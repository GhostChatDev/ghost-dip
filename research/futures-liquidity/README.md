# Jumping to liquidity on futures. Written 27 Dec 2026, 12:11 UTC, before it was run

**The owner's question:** trade on futures, and jump to where the liquidity is. Test 41 already jumped to the coins with the most trading or the biggest rise and failed. New here:

**1. Volume jump.** In one hour a coin trades 5, 10 or 20 times its average hour of the 7 days before. The hour went up or down (by any amount, or by 3% or more); any buyers, or only when 55% or
more of the trading was by those who pushed it that way. Go with it, or against it.
**2. Liquidity sweep.** In one hour the price goes under the lowest price of the 24, 72 or 168 hours before and closes above it again (or the mirror at the top); with any volume, or 3 times the
average. Bet on the snap back, or against it.
**Sales, four:** +3/-3% 12 hours; +6/-3% 24 hours; +10/-5% 72 hours; no target, -10%, 24 hours. If an hour touches both, the stop counts.

**Data:** hourly Binance futures with real funding, coins that also have a normal Binance market, listed 8 days or more, $5M or more traded in the 24 hours before. The bet begins at the open of the
next hour. One bet a coin at a time. Cost 0.2% there and back, plus funding. No borrowing.
**Tried: 288 mixes** (192 + 96). Picked on July 2020 to December 2024: 300 bets or more, above 0 also without the best 1%, and of those the highest average measured in its own noise by days
(bets of one day count as one, because coins move together). **Scored once on January 2025 to November 2026.**
**PASS, all:** 1. 200 bets or more. 2. average above 0 after costs. 3. above 0 without the best 1%. 4. above 0 at 0.3% cost. 5. above 0 in more than half of the quarters. 6. better than another
coin at the same hour, same side, same sale, in 98% of 1,000 tries.
**Not clean:** 2025-2026 was scored for other rules before. With 288 tries the best one on the old years is partly luck; only the later years count.

## Result: PASSED all six marks

Picked on the old years: **an hour with 20 times the usual trading in which the price fell 3% or more -> bet that it goes on falling, +10/-5%, 72 hours** (838 bets, +0.78%, 2.5 times the noise).
January 2025 to November 2026, once: **1,974 bets, 41% won, +0.51% each after costs**, +0.42% without the best 1%, +0.41% at 0.3% cost, 7 of 8 quarters above 0, another coin at the same
hour +0.22%, better than that in 99.5% of tries. Going with a volume jump upwards was not among the best; betting against it was.

## Trying to break it. Written 12:14 UTC, before these checks were run

1. **A second version**, plain loops over the raw files of each coin, not the tables. It must give the same bets within 2% and the same average within 0.05%.
2. **Harder conditions on 2025-2026:** one or two hours later; stops filled 0.5% and 1% worse; cost 0.5%. It counts as sturdy if it stays above 0 one hour later and with stops 0.5% worse, together.
3. **Not one lucky corner:** 10 and 15 and 30 times the trading, 2 and 5% down, other sales nearby. At least three quarters of these neighbours must be above 0. One coin or one month may not carry it.
4. **As an account:** 2.5, 5, 10 or 20% of it a bet, at most 100% in use. The largest whose deepest fall before 2025 is within 20% is picked, then shown on 2025-2026.
5. **New days:** 1 to 26 December 2026, never read for this rule. About 80 bets are too few to prove anything; the result is shown whatever it is.

## Results of the checks

1. Second version: the same 838 and 1,974 bets, the same averages. 2. **Not sturdy: one hour later -0.24% a bet**, two hours later -0.08%; stops 0.5% worse +0.21%, 1% worse -0.09%; one hour later
with stops 0.5% worse -0.57%. 3. All 11 neighbours above 0 (+0.24% to +0.90%); without the 5 best coins and without the best month still far above 0; 17 of 23 months above 0.
4. 20% a bet was picked (deepest fall 18% before 2025) and fell 30% on 2025-2026: **over its limit.** 10% a bet: +119% in 23 months, deepest fall 16%.

## How fast must it be? Written 12:14 UTC, before any minute price was read

The gain sits in the first hour. With 1-minute prices of the hour of entry (2025-2026), the same bets are entered 1, 2, 5, 10, 15 and 30 minutes after the hour closed, at the opening price of that
minute; within the first hour the minutes decide what came first, after it the hours as before. **It can be used live only if** entering 2 minutes late with stops 0.5% worse stays above 0, also
without the best 1%. Then December (1 to 26, new days) is shown at 0 and 2 minutes, with the average funding of 2025-2026, as those files are not out yet.

**Result: FAILED the speed mark.** 1,967 of the bets of 2025-2026, entered so many minutes after the hour closed:

| Late | Each | With stops 0.5% worse | The same, without the best 1% |
|---|---|---|---|
| 0 minutes | +0.73% | +0.44% | +0.34% |
| 1 | +0.42% | +0.12% | +0.02% |
| **2** | +0.23% | **-0.08%** | **-0.18%** |
| 5 | 0.00% | -0.32% | -0.42% |
| 30 | -0.10% | -0.42% | -0.53% |

The coin falls another 0.2% in the first minute and 0.4% in five. Minutes also show that hours were too strict: at 0 minutes +0.73%, not +0.51%. Funding costs these bets 0.22% on average.
**December 1 to 26, new days:** 95 bets, +0.33% at once, -0.35% one or two minutes late, noise 0.74%: too few to say anything, and it fits the same picture.

**What it means:** the pattern is real on the old and the new years, but it belongs to whoever is there in the first minute. Past prices cannot say what a bot would really get in those seconds, when
everybody sells at once. Only a live practice that reads prices as they come could tell. Reading day files, as the new-coin practice does, would show a profit nobody could have made.
