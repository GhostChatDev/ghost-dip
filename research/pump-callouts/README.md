# Following callouts made on pump.fun (test 66, 1 January 2027)

Nothing here trades, and the bot does not load it. Data: the public Karma dataset (https://github.com/Kombucho/karma, commit 74525b2, CC BY 4.0, by Kombucho), kept outside this repository:
14,848 callouts by 800 callers on 9,860 coins, July to November 2026, with the price of every minute from 10 minutes before to 60 minutes after. The callers were found through leaderboards, so they are better
known than the usual caller. Its "price at the callout" can hold prices from after it: never use it to choose a trade.

| File | What it does |
|---|---|
| `score.py` | every first callout: delays, ways of selling, sizes |
| `callers.py` | do good callers stay good, three callers on one coin |
| `runup.py` | coins that had already run: the gain in `callers.py` comes only from prices of after the callout |
| `midsize.py` | mid-size coins by the caller's earlier calls |
| `twosteps.py` | the lead counted the way the live practice trades (weaker), and with TP1 and TP2 (worse) |

Each runs with `python3 FILE.py KARMADIR` (numpy).

## The one lead, frozen on 1 January 2027, 01:14 UTC, before any callout of after 30 November 2026 was read

- The first callout of a coin on Solana worth 400 to 16,000 SOL (price x 1 billion), by a caller with 5 or more earlier callouts that made money on average: bought at the end of the callout's minute, sold
  5 minutes later, after 5.3% costs, each between -100% and +100%.
- Bought within a minute of the callout at a price that could really be had, sold 15 minutes later. Costs 5.3% there and back below 1,000 SOL, 2.5% above.
- In the dataset: 423 trades, +10.1% (+-9.5), +4.1% without the best 1%; a minute later +6.8% (+-9.3), +0.2%. It was chosen after looking at many groups, so this proves nothing.

**Pass, only on callouts made after 30 November 2026:** 300 trades on 300 coins by 30 callers or more; average above 0 by more than twice its noise (counted by caller); above 0 without the best 1%;
above 0 when bought a minute later; better than the same coins bought at a random later minute of that hour in 95 of 100 draws. Every coin counts, the dead ones too.
