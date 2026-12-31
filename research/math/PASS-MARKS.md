# Math tests 60 and 61. Written 31 December 2026, 00:20 UTC, before anything below was run

Data: the hourly futures prices of tests 38 to 49 (Binance, every USDT future ever listed, the closed ones too, September 2019 to November 2026), with volume, taker buys and real funding.
The methods and their settings are textbook ones, fixed here. Nothing is picked from the data, so all of 2021 to November 2026 is a test.
Weak point known before the run: whoever wrote this knows in broad terms how crypto markets went up to 2026. Only new days can settle that.

## 60. Balanced portfolios (long some coins, short others, the same money on each side)

Universe each day: the 100 coins with the most dollars traded over the last 30 days, listed at least 60 days, traded the day before; no stablecoins or index products. 40 or more, else no position.
In each: long the best fifth, short the worst fifth, each side half of the account, inside a side by 1 / (the coin's swing over 30 days), no coin over a tenth. Bought at the 01:00 UTC
price of the next day. Weekly ones are split into 7 books, one for each weekday. A closed coin is sold at its last traded price.
Cost: 0.1% of every dollar traded, each way, and the real funding.

| Name | Sorted by | How often |
|---|---|---|
| MOM | rise over 21 days (buy the strongest) | weekly |
| REV | fall over the last day (buy the losers) | daily |
| CARRY | funding of the last 7 days (short the coins whose buyers pay the most) | weekly |
| MAX | best single day of the last 30 (short the lottery coins) | weekly |
| LOWVOL | swing over 30 days (buy the calm, short the wild) | weekly |
| FLOW | share of volume from buyers who took the price, 7 days (follow them) | weekly |
| COMBO | all six, each scaled to a 10% yearly swing by its last 60 days, averaged | daily |

**Pass, all six of these, or it fails:**
1. Sharpe ratio 1.0 or more over 2021 to November 2026, after costs and funding.
2. Above 0 in 4 or more of the 6 years, and above 0 over 2025 and 2026.
3. Deflated Sharpe ratio 0.95 or more, counting 8 trials (the seven here and test 61).
4. Still above 0 at twice the costs (0.2% each way).
5. Still above 0 without its best 1% of days.
6. Deepest fall 35% or less.

Only a portfolio that passes goes on: built as practice, with a new pass mark for its new days.

## 61. The new-coin fall bet, hedged with Bitcoin

The bets of the rule as it runs (30 days after listing, lower than 3 hours after listing, $1M in the last day, TP1 5%, TP2 20%, stop 50%, 3 days, 5 places). The hedged version adds a bet
on a rise of Bitcoin of the same dollars from the same hour, cut to half at TP1, closed with the bet. Cost of the hedge: 0.1% there and back, plus Bitcoin's funding.
**Pass, on 2025 to November 2026 and on 2020 to November 2026, both:** average per bet above 0 after all costs; t value (average / spread x root of the number) higher than unhedged;
deepest fall of the account (a tenth of it on each bet, 2 times leverage) smaller than unhedged.
