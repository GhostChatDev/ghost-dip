# Which coin to jump to, and when to sell (tests of 26 December 2026)

Nothing in this folder trades, and the bot does not load it. The pass marks were written before each result was looked at:
`small-coins/PASS-MARKS.md` and `futures/PASS-MARKS.md`. The results are in `JOURNAL.md`, tests 33 to 47.

## small-coins: new pump.fun coins, the dead ones too

Prices of 5 minutes from birth, coins born 11 November to 26 December that once reached $77k. Run in this order, inside a copy of the folder
that has a `data` folder:

| File | What it does |
|---|---|
| `lister.py` | finds the coins by name search on pump.fun, sorted by birth only; writes `data/all.json` |
| `fetch5.py` | 5-minute prices from GeckoTerminal in random order (about 18 coins a minute); can be stopped and started again |
| `lab.py`, `build.py` | what could be known at each moment, and what each way of selling would have made |
| `look.py` | the plain odds, and each single sign |
| `search.py 45 35` | the search over sets of signs, on moments before 17 December only |
| `score5.py` | the three frozen plans, once, on 17 to 26 December |
| `tp5.py` | one target against TP1 and TP2 |
| `rec.py`, `live1.py` | live counts of buyers and holders, and what became of the coins a day later |
| `w4.py`, `people.py` | real wallets picked blindly from trades, and what they made in 14 days |

## futures: every coin Binance ever listed as a future, September 2019 to November 2026

| File | What it does |
|---|---|
| `dl2.py`, `fund.py` | fetch hourly prices and funding (about 8 minutes, 520 MB) from Binance's public store on Amazon S3 |
| `grid.py` | one table of hours and coins |
| `b1.py`, `b1b.py` | the second fall bet as it runs live, on years it had never seen |
| `b2.py score` | jump to the strongest coin and move on |
| `b3.py fall`, `b3.py dip` | the search for a better fall bet, and for buying big falls |
| `b6.py`, `tp.py` | betting against new coins, with one target and with TP1 and TP2 |
| `score_all.py` | the six frozen rules, once, on 2025 and 2026 |
| `hl_new.py` | listing dates of the coins on Hyperliquid: only 8 new ones in 2026, too few for this bet |
| `check/` | the second, separate check of the new-coin bet (test 46), as the helper wrote it; paths inside point to a temporary folder |
| `dec.py` | the same bet on 1 to 25 December 2026, days that came after the test |
| `export.py`, `same.mjs` | the practice's own code (`newcoins.mjs`) over 2025 and 2026, bet by bet against the test (test 47) |
| `b8.py score` | the slow jump with a bet against the weakest coins beside it (test 48) |
| `dl_spot.py`, `b7.py score` | normal-market hourly prices, then collecting the funding without a price bet (test 49) |

Python with numpy, pandas and numba. Make the folders `k` and `f` first.
