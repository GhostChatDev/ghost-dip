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

## Results (run on 27 December; 446 called coins, 728 recorded coins)

| Entry: up 15% in 2 minutes, on the recorded coins | Trades | Each, after costs | Without the best 3 |
|---|---|---|---|
| Today's sale +8/-8%, 5 min | 405 | -6.47% | -6.55% |
| Trailing T3 (picked) | 334 | -1.95% | -3.83% |
| Grinding G (wrong target, see below) | 358 | -26.79% | -27.01% |
| Grinding G2 (fair target) | 728 | -26.70% (77% of trades won) | -26.84% |

The dip entry was no better (T3 -3.18%, today's sale -7.20%). **No sale passes.** Shrinking targets did about as badly as today's sale.

- **Mistake of mine, fixed after the first run:** G sold at +3%, under the 5.3% cost, so it could not win. G2 sells at 3% after costs. It was added after the result was seen.
- **Added after the result was seen:** stop fills 8% under their level, as the live stops filled (about -16%). Then T3 is -9.49% on the called coins against -10.07% for today's
  sale, and another sale is picked: **the gain of the trailing stop needs good fills.**
- **StoplossGuard met its mark:** recorded coins -$122 with it, -$1,078 without (29 against 282 trades, about the same per trade). It was put into the practice account.
- **Look-ahead check:** 0 faults.
