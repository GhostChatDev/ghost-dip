# Leverage. Written 27 Dec 2026, 13:25 UTC, before it was run

**The owner's idea:** "you have 1k and bet it on 10x". Tested on the two rules that made money on paper: the new-coin fall bet (test 44) and the volume crash on futures (test 58, by hours,
and on 2025-2026 also entered 1 minute late with stops 0.5% worse, which is closer to what a bot would get).

**How:** the account starts with $1,000. Leverage 1, 2, 3, 5, 10 or 20. Each bet puts up 10%, 25% or 100% of the account as margin ("100%" is the owner's example: everything on one bet).
The bet is leverage times its margin; costs and funding grow with it. Isolated margin: a bet can lose its own margin and no more. It is closed by the exchange (liquidated, all its margin lost)
when the price goes against it by 1/leverage minus 1%. Margin in use never exceeds the account; a bet without room is skipped.

**Picked before 2025** (by hours): the mix that ends with the most money while its deepest fall stays within 30%. **Scored once on 2025-2026.**
**Leverage is worth it only if** the picked mix has leverage above 1 and, on 2025-2026: ends above the best mix without leverage; deepest fall within 30%; and in years drawn again from
whole months (2,000 draws) it is down by half at some point in fewer than 5%.
The owner's example, 100% at 10x, is shown whatever it does.

## Results: leverage is NOT worth it by the mark

**The owner's example, all of the account on each bet at 10x: the account went to $0** on all three, in 2025-2026 and in every year drawn again.

| 2025-2026, from $1,000 | 1x | 3x | 10x |
|---|---|---|---|
| Fall bet, 10% margin | $1,377, fall 10% | $2,815, fall 22% | $2,377, fall 70% |
| Fall bet, 25% margin | $2,186, fall 25% | $9,016, fall 55% | $0 |
| Volume crash at once, 10% margin | $2,193, fall 16% | $7,562, fall 42% | $23,834, fall 87% |
| Volume crash 1 minute late, 10% margin | $885, fall 35% | $498, fall 76% | $3, fall 100% |

- **Fall bet:** picked before 2025: 3x with 25% margin. On 2025-2026 it ended at $9,016, above the best without leverage ($5,002), but fell 55% on the way and was down by half in 57% of
  the years drawn again. FAILED two of three marks. At 10x a quarter of the bets were liquidated: the coin first rose 9% and then fell as expected, without us.
- **Volume crash:** the pick before 2025 was no leverage at all (1x, 25% margin). Entered at once, leverage multiplies the money and the falls alike. Entered one minute late it loses, and
  leverage loses it faster.
- **What leverage does:** it makes a bet bigger, like a bigger stake, and adds the liquidation. A small edge of about 1% a bet cannot carry it: a few losses in a row at 10x empty the account.
  The one honest use here is small: 2x to 3x with 10% margin on the fall bet (about $1,800 to $2,800 from $1,000 in 23 months, deepest fall about 20%).
- Liquidation was taken at 1/leverage minus 1%, by hourly prices; real exchanges also charge a fee for it, so reality is somewhat worse.
