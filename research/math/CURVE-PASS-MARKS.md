# Test 65: the launch curve of pump.fun. Written 31 December 2026, 02:38 UTC, before any result was looked at

**Why this is new.** Every earlier small-coin test bought coins after they had taken off, at an assumed cost of about 5% there and back. On the launch curve
the price is an exact formula of the SOL in it, there is no gap between buying and selling, and the fee is printed in every trade: 1.25% each way.
From v SOL in the curve (30 at launch, 115 when the coin leaves), the price can still rise (115/v)^2 times.

**Data.** Every trade of every coin on the curve (`curverec.mjs`), the dead ones too. Recording A (two hours) to learn from. Recording B, made after A, scored once.
Only coins whose launch was seen, so that what happened before is known.

**A trade in the test.** 1 SOL (also shown: 0.2). Bought 3 seconds after the sign, sold 3 seconds after the reason to sell, at the curve's price of that moment
with our own SOL in it, 1.25% each way, and 0.002 SOL for sending the two orders. A coin that nobody trades any more is sold into the curve as it stands.
When a coin leaves the curve it is sold at the last price on it.

**Picking, on A only.** When to buy: SOL in the curve, age, SOL flowing in over the last seconds, number of different buyers, share of the biggest buyer, whether the maker sold.
How to sell: target, stop, trailing stop, time, or when the coin is about to leave. At most 3 rules are frozen, one of them a formula (ridge or trees), before B is read.

**Pass, on B, all of these:**
1. 50 trades or more, on 40 coins or more.
2. Average above 0 after all costs, and above 0 without its 3 best trades.
3. Better than buying other coins at the same amount of SOL in the curve at random moments, in 95 of 100 draws or more (98 for each when 3 rules are scored).
4. Average above 0 when both orders come 6 seconds late instead of 3.

A pass is not proof: it earns a practice account with a new mark. Weak points known now: four hours of one night, the 31st of December; a real order can fail or be overtaken.

## Added 31 December 2026, 04:42 UTC, before recording B was read. From here on this file is only added to
**What recording A taught about the data.** In two of three new coins pump.fun's own robot (Mayhem Mode) trades a free extra billion of the coin without fees and shifts the curve. Those coins, and
the few on other curves, are left out: both are marked at launch. What stays is the classic curve, 1,253 coins seen from launch in A.
**Settings tried on A:** 660 ways of selling at 11 heights, 1,920 formulas, 7,200 settings around the maker's share, 8 of copying winners. None was above 0 without its 3 best trades on coins it had not
learned from. So nothing here is expected to pass. The three least bad are frozen, one bet a coin, at the first of the heights 32, 34, 37, 40, 45, 50, 60, 70, 80 where it holds:
1. The ridge formula (`curve_score.py`, strength 30, learned from A), its top 5%: sell at +60%, -60%, 15% under its top, or after 2 minutes.
2. The maker still holds 25% or more of what is in the curve, 10 SOL or more came in within 60 seconds, 45 to 80 SOL in the curve: +30%, -10%, 15 seconds.
3. The same with 50% and 3 SOL, and a trailing stop of 15%.
If a rule makes money on fewer than 50 trades it is not judged, and recording goes on.

## Added 31 December 2026, 06:36 UTC, before recording B was read: what a second worker found, and the late stretch
Corrections: there were 360 ways of selling, not 660. The gain with instant orders is gone after 20 thousandths of a second, so a faster bot would not earn it. On A some settings were above 0 without
their 3 best trades, all at 80 to 100 SOL, on 18 to 24 coins; with the coins whose launch was not seen most of that went away. A third of the launches are lost because their first trade was missed.
**Late stretch, on B, to describe only (it cannot pass here):** every classic coin first seen below the height, bought at 80, 90 and 100 SOL, bets still open at the end counted at their last state.
Three fixed sales: +30%, no stop, 2 minutes; 15% under its top, 2 minutes; and hold until it leaves the curve or 30 minutes.
