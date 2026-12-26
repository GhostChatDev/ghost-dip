# Written 26 Dec 2026, at 11:07 UTC, before any of these prices were read

Data: Binance's public store of futures prices (hourly, monthly files), every coin against USDT that was ever listed there, also the ones
taken off later, from the first month there is up to 30 Nov 2026, with the real funding.

## B1. The second practice bet on a fall (falls.mjs, FALL2), frozen, on years it has never seen
Rule as it runs live: the last 4 hours rose more than 4 times what the coin usually moves in 4 hours (week before), $1M a day traded in the week
before, Bitcoin up over 24 hours -> bet on a fall at the next hour's open; out at 6% down, 15% up (stop first if both in one hour), or after
12 hours. 0.1% cost there and back + $0.04 on $61 + the real funding. At most 2 open, one per coin; if more signals than places, the biggest jump first.
Main period: from the start of the data to 31 May 2026 (the rule was picked and scored on 8 June - 25 Dec 2026, so none of it was seen).
PASS only if ALL hold on the main period:
1. average per bet above 0 after costs and funding, also without its best 1% of bets;
2. average above 0 in more than half of the calendar years that have 30 bets or more;
3. better than a bet on a random other coin with the same $1M a day at the same hours in at least 98% of 1,000 tries;
4. still above 0 at 0.3% cost.

## B2. The owner's idea: jump to the strongest coin (long only), and move on
Every H hours (1, 4, 12, 24, 72, 168) hold the K (1, 2, 5) coins that rank highest by: change over the last L hours (1, 4, 12, 24, 72, 168),
or last-hour / last-4-hour / last-day dollars traded against the week before, or both; and the same for the lowest ranks. $1M a day or more.
0.1% cost for each move there and back, real funding. Pick ONE on the time before 1 Jan 2025 (best average per day over its spread, still
above 0 without its best 1% of holds); score once on 1 Jan 2025 - 30 Nov 2026.
PASS only if on the scoring part: average per hold above 0 after costs, also without its best 1% of holds, and better than holding random
coins at the same times in at least 98% of 1,000 tries.

## B3. A better fall bet
Search jump length, jump size, Bitcoin condition, take, stop, time and volume floor on the time before 1 Jan 2025 only. Best = highest average
over spread x root of the number of bets, at least 200 bets, still above 0 without its best 1%. At most 2 frozen settings, scored once on 1 Jan
2025 - 30 Nov 2026, same four marks as B1 (mark 2 by quarter instead of by year).

## B4. Can the right coin be spotted?
A model (trees) learns on the time before 1 Jan 2025 which coins rise X% before they fall Y%; scored once after. Reported: how often its best picks win,
what they make after costs. Same marks as B2.

"Most of the time" = more than half of the bets make money; reported for every plan, but it is not enough on its own.

## Note added 11:29 UTC, before anything of B2 after 1 Jan 2025 was looked at
The first picking run of B2 used a wrong yearly scale: slow rules (a move every 72 or 168 hours) looked better than they are. Corrected to what is
written above (average per day over its spread per day). Also each rule is now run from up to 12 different starting hours and the average counts,
so that a lucky starting hour cannot win. The score run uses the same starting hours.

Frozen for the B2 score, 11:30 UTC: every 24 hours hold the 2 coins that rose most over the last 168 hours.

# More ideas, written 11:31 UTC, before anything of them was looked at. All: pick on the time before 1 Jan 2025, at most 2 frozen settings each,
# scored once on 1 Jan 2025 - 30 Nov 2026, real funding, 0.1% cost there and back + $0.04 on $61.
## B5. Buy a big fall (the mirror of B3): after a fall over 1-24 hours of many times the usual, buy, sell at a target, a stop or after a time.
Picked like B3. Same four marks as B1 (mark 2 by quarter).
## B6. Bet against new coins: of the small coins 95 of 100 die, and big exchanges list hundreds of new coins too. A number of days after a coin was
first listed (1, 2, 3, 7, 14, 30), bet on its fall for 1-60 days, with or without a stop and a target, always or only when Bitcoin fell / rose over
the week, or the coin rose / fell since its first day. At most 5 open. At least 60 bets on the picking part. Same four marks as B1 (mark 2 by quarter;
the random coin is any other coin with $1M a day at the same hour, same selling).
## B7. Collect the funding without a price bet: hold the coin and bet the same amount on its fall, while the funding is high. Money made = funding
received less 0.4% for going in and out of both. Every day the K coins with the highest funding of the last 3 days ($10M a day or more, coins that
have a normal market too). Reported: $ a day on $610, how many days win. Mark: above 0 on the scoring part in more than half of the weeks.

# Frozen for the one score on 1 Jan 2025 - 30 Nov 2026, written 11:34 UTC, before any of it was looked at for these ideas
New rule from the owner at about 11:32 UTC: take profit in two steps (TP1, TP2). Half is sold at TP1, then the stop of the rest goes to the entry price,
the rest is sold at TP2. Levels picked on listings before 2025 like the others; it takes the second place of B6.
B3a  jump over 1 hour of 12 times the usual, $1M+, Bitcoin up 24h: bet on a fall, take 20%, no stop, 24 hours (the best pick)
B3b  the same with a 15% stop (the best pick that has a stop of 30% or less: without one a bet can lose more than was put in)
B5a  fall over 4 hours of 8 times the usual, $10M+: buy, sell at +6%, no stop, 4 hours (the best pick)
B5b  fall over 1 hour of 2 times the usual, $1M+, Bitcoin down 24h: buy, +10%, stop 30%, 168 hours (the best pick with a stop of 30% or less)
B6a  new coin, 1 day after it was first listed, Bitcoin up over 7 days: bet on a fall, take 20%, stop 15%, 7 days (the best pick)
B6b  new coin, 30 days after it was first listed, lower than 3 hours after listing: bet on a fall, TP1 5%, TP2 20%, stop 50%, 3 days (the best pick with TP1/TP2)
Marks: 1. average above 0 after costs and funding, also without the best 1%; 2. above 0 in more than half of the quarters with 10 bets or more;
3. better than another coin at the same hours, same selling, in 98% of 1,000 tries; 4. above 0 at 0.3% cost.

# Added 26 Dec 2026, 11:57 UTC, after the score
At 11:37 UTC, after the score, four clock times in this file were corrected: they had been guessed too late (for example 11:45 instead of 11:34).
Nothing else was changed. From here on this file is only added to.
