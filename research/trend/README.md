# Trend following on big coins, as a whole portfolio. Written 27 Dec 2026, 11:47 UTC, before it was run

**Why:** small coins cost about 5% a round trip and everything tested on them lost (tests 50 to 55). Big coins cost about 0.2%. Trend following is the best documented rule for them;
the form below follows, from memory, a published study of crypto trends (Donchian channels of many lengths, 20 most traded coins, sized by risk). Tests 41 and 48 judged single
bets of one fixed length; this is judged as one account, which is how such a rule is meant to be held: many small losses, a few big gains.

**Data:** hourly Binance futures with real funding, made into days (UTC). Only coins that also have a normal Binance market (no company shares or metals), listed 90 days or more.
**Universe:** on the first day of each month the 20 coins with the highest median daily trading over the 90 days before.
**Signal:** for each length of 5, 10, 20, 30, 60, 90, 150, 250 and 360 days (those the coin is old enough for): in when the day closes above the highest close of that many days before;
out when it closes under a stop that starts at the middle of the channel and only moves up. For falls the mirror image. The signal is the average over the lengths.
**Size:** each coin by its own risk (signal / its volatility over 90 days), then all together scaled to 20% a year by their joint movement of 90 days, at most 100% of the account in use.
**Late on purpose:** the practice reads day files, so a day's signal is traded at the close of the NEXT day. Costs 0.1% of everything traded, and real funding.

**Tried, four:** rises only or rises and falls; the 20 coins or only BTC and ETH. The one with the best Sharpe ratio (return for each unit of risk) from July 2020 to December 2024 is
**scored once on January 2025 to November 2026.**
**PASS, all of these on 2025-2026:** 1. above 0 after costs. 2. Sharpe 0.5 or more. 3. never more than 25% under its best point. 4. better than the same positions moved to
another time (1,000 random shifts) in 95%. 5. above 0 without its best coin. 6. above 0 at twice the cost.

**What I already know, so what is not clean:** other rules were scored on 2025-2026 before (tests 41, 44, 48), and I have seen that BTC, ETH and SOL stand lower at the end of it than at the
start. That favours betting on falls too, so the choice is made by the years before only. 23 months are short: a Sharpe of 0.5 can still be luck.

## Result: FAILED

Picked on 2020-2024: BTC and ETH, rises only (Sharpe 1.15, +155.8%, deepest fall 29.7%). **January 2025 to November 2026, once: -8.4%, Sharpe -0.17**, deepest fall 22.9%, -11.8% at twice
the cost, better than the same positions at another time in 72.4%. It fails marks 1, 2, 4, 5 and 6. Just holding BTC: -36.3%. The other three were not scored on these years.
