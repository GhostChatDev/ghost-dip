# The money math checked in Blood

`ghostcheck` holds the formulas of `rust/ghostmath` (what a buy gets, what a sale brings) a second time, written in the Blood language (https://github.com/anomalyco/blood, v0.0.30, early pre-alpha)
from the rules and not from the Rust code. Its tests try five rules that may never break on 17,000 made-up pools. The bot does not load it and the server does not need it.

- `blood test` runs the rules. With an old mistake put back in (the better instead of the worse case is counted) the last one fails, as it should.
- `blood run main.blood -- FILE` works out cases again that the Rust program printed. On 2 January 2027: 356 cases, none different.
