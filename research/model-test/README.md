# Can a model tell a good jump from a bad one? Written 26 Dec 2026, 21:04 UTC, before any model was asked

**Jumps:** from the 446 called coins of test 50 (1-minute prices, 25 to 26 December): minutes that closed 15% or more above the lowest price of the 2 minutes before, at $5k to $1M, with
$500 or more traded in 5 minutes. One jump a coin, drawn at random. Bought at the open of the next minute, sold as Ghost Dip sells, costs 5.3% up to $60k and 3% above.
**What a model sees:** numbers only, of that moment and before: size, jump, change, volume, age, how far under its highest price, the last 10 minutes, and how many people called
it. No name, no address, no time of day. Each model is asked once, BUY or SKIP.

**A model is useful** if it says BUY at least 50 times, and its BUYs did better than its SKIPs by more than 2.6 times the noise (six models are tried, so 2 is not enough).
**It is good enough to trade alone** if its BUYs also made money on average after costs.
If none is useful, that is the result, and the choice goes by speed and price only.
**Not in this test:** the counts of buyers and sellers and of holders, which the live bot has. One day, and only coins that somebody called.

Changed at 21:05 UTC, before any answer was read: the owner named the three models, so only those are asked: Kimi 3.2 Flash, GLM 5.3 Flash and Gemini Decision 2. The
last one is a decisions model: it picks BUY or SKIP and gives a probability, through OpenRouter's /decisions address. The mark of 2.6 times the noise stays.
Also looked at, only to describe: buying only where two or all three say BUY, and the tenth of the jumps with the highest probability.

First try (384 jumps): all three said SKIP every time, so nothing could be compared; the question said "most such jumps lose money". The tenth with the highest probability of the
decisions model did no better than the rest (-6.65% against -7.51%, 0.6 times the noise). Second and last try, written at 21:06 UTC before it ran: the wording of the live bot,
BUY unless a number gives a clear reason against it, and a chance of 0 to 100 from the chat models. Same mark.

**Result of the second try:** none is useful by the mark, and none makes money. All 384 jumps: -7.43% each after costs, 32% up.

| Model | BUY | Average of its BUYs | Average of its SKIPs | Gap | Median time |
|---|---|---|---|---|---|
| Kimi 3.2 Flash | 90 | -6.12% | -7.83% | 1.8 x noise | 1.0 s |
| Gemini Decision 2 | 205 | -7.04% | -7.87% | 1.1 x noise | 0.3 s |
| GLM 5.3 Flash | 14 | -5.31% | -7.51% | 1.1 x noise | 1.0 s |

Only to describe: where all three said BUY, 8 jumps, -0.75% (far too few). The tenth with the highest chance by Gemini Decision 2: 38 jumps, -4.08%, 2.8 times the noise better than
the rest, still a loss, and seen in only one of the two tries.
