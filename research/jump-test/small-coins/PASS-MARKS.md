# Written 26 Dec 2026, about 10:55 UTC, before any outcome of this data was looked at

Question (the owner's): which coin to jump to, so that a win like +$12.60 (coin up about 50% before it is down 20%) comes most of the time?

Data: coins found by name search on pump.fun, sorted by birth only, born 11 Nov - 26 Dec 2026, dead ones included, that finished the
curve and at some time reached $77k. 5-minute prices from birth on. Random order, so a part of the list is a fair sample too.

Moments: every 15 minutes for each coin, when it could be bought with 1 SOL: market cap $60k-600k, at least 1 hour old, $3k traded in the
last hour, $50k in the last 24 hours (or since birth).

Cost of a trade as the bot books it: the pool's fee and price push both ways (1 SOL), 1% on top each way, 2 x $0.02.

Picking part: moments before 17 Dec 00:00 UTC (a trade must have ended by then). Scoring part: moments from 17 Dec 00:00 on.
The scoring part is used once, for at most 3 frozen plans.

A plan passes only if ALL hold on the scoring part, with at most 2 trades open, 1 SOL each, a coin not bought again for 24 hours:
1. at least 40 trades, on at least 30 coins and 7 different days;
2. average per trade above 0 after costs, and still above 0 without its 3 best trades;
3. better than buying at random eligible moments with the same way of selling in at least 98% of 1,000 tries;
4. still above 0 with careful fills (looks only at the end of each 5 minutes, sells at the next price).
"Most of the time" is a separate mark: more than half of its trades make money.

Also to be measured, no pass mark: how often the live pool rule wins on this list; what a pool share makes against just holding the coin;
what the coin does after a sale at +50%.

# Frozen for the one score, written 26 Dec 11:35 UTC, before any moment from 17 Dec on was looked at
In so far: about 750 of the 1,753 coins, in random order, so a fair sample; the owner asked to finish now. Picked on moments before 17 Dec out of
about 37 million settings (94,395 sets of one or two signs and 173,600 of three, each with 138 ways of selling); only 18 of the first and 3,839
of the second were above 0 without their 3 best trades.
S1 (best with two signs): the coin did not rise more than 1.2% in the last 4 hours and rose 151% or more in 24 hours; sell at +15%, -50% or after 48 hours
S2 (best with three signs): $10,200 or less traded in the last hour, not more than 70.3% under its 24-hour top, its top 20.2 hours ago or less; +25%, -50%, 24 hours
S3 (most trades of the good ones): fell 11.8% or more in the last hour, before 12:30 UTC; +25%, -50%, 24 hours

# Added 26 Dec 2026, 11:57 UTC, after the score
At 11:37 UTC, after the score, one clock time in this file was corrected (11:36 became 11:35: it had been guessed too late). Nothing else was
changed. From here on this file is only added to.
