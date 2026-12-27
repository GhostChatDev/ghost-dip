# Ideas from open-source trading bots. Written 27 Dec 2026, 05:27 UTC, before any of them was run on our coins

**Read (not run, no code copied, both are GPL-3.0):** `freqtrade/freqtrade` (engine: shrinking targets "minimal_roi", trailing stop, protections such as
StoplossGuard, a look-ahead bias check) and `iterativv/NostalgiaForInfinity` (the best-known strategy for it: buys dips in established large coins on 5-minute
candles, many "do not catch a falling knife" checks, no real stop, and adds money to losing trades, "grinding"). **Neither publishes a checked live profit record**
that I could find; NostalgiaForInfinity points to backtests.

**Already in this bot:** a coin rests after a loss; the day stops after losing 1 SOL.

**Tested here, on our own coins:**
- Entries: up 15% or more in 2 minutes (the bot's), and a dip (20% or more under the 30-minute high, the last minute up 2.55%+). $5k to $1M, $500 traded in 5 minutes.
- Sales: today's +8/-8% 5 min; shrinking targets R1 (+50 at once, +30 after 2 min, +15 after 5, +5 after 10; stop -20; 30 min) and R2 (+30, +15 after 1, +8 after 3,
  +3 after 5; stop -15; 10 min); trailing T1 (stop -15; after +15, 10% under the peak; 30 min), T2 (-20; after +30, 15% under; 60 min), T3 (-8; after +8, 5% under; 10 min);
  and grinding G (no stop; add 0.24, 0.26, 0.28 of the first buy at -12, -16, -20%; sell all at +3% on the average price, or after 60 min).
- Costs 5.3% up to $60k, 3% above, on all money put in. Within one minute the stop counts first. Buys only after the coin was known (first callout, or first recorded).

**Choose / score:** for each entry the best sale of R1 to T3 is picked on the 446 called coins, and scored once on the coins recorded on 26 and 27 December.
**PASS:** 50 trades or more, average above 0 after costs, and above 0 without the best 3. G is shown, not picked: it passes only by the same mark AND if its worst trade loses
no more than the worst trade with a stop.
**StoplossGuard** (no new buys for an hour after 3 stops within an hour) cannot make a losing rule win. It is judged by one thing: does it lose less money in all.
**Look-ahead check:** every signal is worked out again with the prices cut off at that minute; any difference is a fault.
