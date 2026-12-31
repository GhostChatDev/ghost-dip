# Math tests (31 December 2026)

Nothing here trades, and the bot does not load it. The pass marks were written before the first run: `PASS-MARKS.md`. Results: `JOURNAL.md`, tests 60, 61 and 63 to 65. For test 65: `CURVE-PASS-MARKS.md`.

Both read the hourly price tables that `../jump-test/futures/grid.py` makes (`g_*.npy`), which are kept outside the repository.

| File | What it does | How to run |
|---|---|---|
| `factors.py` | six textbook long and short portfolios and their mix (test 60) | `python3 factors.py DATADIR` |
| `fall_hedge.py` | the new-coin fall bet with and without a Bitcoin hedge (test 61) | `python3 fall_hedge.py DATADIR` |
| `jumps.py`, `combine.py` | a formula picking jumps, alone and with the AI (tests 63 and 64) | see the first lines of each |
| `curverec.mjs` | records every trade on the launch curve (test 65) | `NODE_USE_ENV_PROXY=1 node curverec.mjs OUT.jsonl MINUTES` |
| `curve.py`, `curve_search.py`, `curve_score.py`, `curve_late.py` | the simulator, the search, the one score, the last stretch (test 65) | see the first lines of each |

Python with numpy.
