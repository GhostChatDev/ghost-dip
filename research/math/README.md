# Math tests (31 December 2026)

Nothing here trades, and the bot does not load it. The pass marks were written before the first run: `PASS-MARKS.md`. Results: `JOURNAL.md`, tests 60 and 61.

Both read the hourly price tables that `../jump-test/futures/grid.py` makes (`g_*.npy`), which are kept outside the repository.

| File | What it does | How to run |
|---|---|---|
| `factors.py` | six textbook long and short portfolios and their mix (test 60) | `python3 factors.py DATADIR` |
| `fall_hedge.py` | the new-coin fall bet with and without a Bitcoin hedge (test 61) | `python3 fall_hedge.py DATADIR` |

Python with numpy.
