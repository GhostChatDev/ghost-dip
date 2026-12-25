# Three-day test of four rules (practice only)

Written on 2026-12-25, before the test window opened. Nothing in this folder trades, and the bot does not load it.

**Question:** do any of these four rules make money on days nobody had seen when they were picked?

- **Rules:** `rules.json`. They were picked from about 1.8 million settings on the week before 2026-12-25.
- **Coins:** `pools.json`, 298 small Solana coin pools that were trading on 2026-12-25. A coin that dies during the window stays in.
- **Window:** buys from 2026-12-25 18:38 UTC to 2026-12-28 18:38 UTC.

## Run it (after the window has ended)

    python3 fetch.py /a/folder/outside/the/repo    # slow: 1 to 3 hours; run it again if it was stopped
    python3 score.py /the/same/folder

It needs numpy, and `api.geckoterminal.com` must be reachable.

## A rule passes only if all of these hold, with careful fills

1. at least 30 trades on at least 15 coins;
2. the average trade makes money after costs;
3. it still does without its 3 best trades;
4. buying at random moments does as well less than 5 times in 100.

These lines were fixed before the window opened and do not change afterwards.
A pass is not proof: four rules get a chance, over only three days. It would earn a longer run with practice money, never real money.

## The same four rules on the older data

Average per trade on 67 coins that were not used to pick them, last two days before the window:

| Rule | Trades | Usual fill | Careful fill |
|---|---|---|---|
| A | 115 | -3.9% | -7.2% |
| B | 97 | -2.3% | -6.0% |
| C | 31 | +7.4% | +0.1% |
| D | 66 | +1.4% | -0.6% |

None of them would have passed.
