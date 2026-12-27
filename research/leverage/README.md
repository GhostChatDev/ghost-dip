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
