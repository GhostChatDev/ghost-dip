# Run Ghost Dip Desk on Render

The desk is `node runner.mjs --desk`. Render keeps it running all the time.

1. In the Render dashboard choose **New > Blueprint** and pick this repository. Render reads `render.yaml`. The service is called **ghost-dip-desk**; if that address is taken, Render adds some letters to it. Render asks for the secrets only this once; later ones are added under **Environment**.
2. Set the secrets **only in the Render dashboard**, never in the repository. Enough to begin: `OWNER_WALLET` (your public address) and `DESK_PASSWORD`. `GHOST_ADMIN_KEY` (24 characters or more; letters and digits are safest) makes a private link besides. The other names are listed in `render.yaml`.
3. Deploy. `/health` answers `ok`, and the desk is at `/`.

Who sees what:
- **A visitor** (while your switch "Show my trades to visitors" is off) sees "Private desk: open your private link" and empty cards: no trades, balances, picks or AI decisions. `/health` stays public.
- **Your private link** opens the paper desk: the address Render shows at the top of the service, then `/#` followed by your `GHOST_ADMIN_KEY`, with no space. It works without `OWNER_WALLET`. Save it as a bookmark and do not share it: anyone who has it sees the paper desk and can press Stop. It can press Start only while no usable `OWNER_WALLET` is set. If it gets out, change `GHOST_ADMIN_KEY` in Render.
- **The owner wallet** (`OWNER_WALLET`, optional) also opens the desk, and is the only way to see real-money details. Once it is set, only this wallet can press Start, on paper too.
- **Your password** (`DESK_PASSWORD`, a secret in Render): with it, signing in needs the owner wallet and the password, both. Take 8 or more letters and numbers that you use nowhere else. Never write it in a chat or in this repository. After 5 wrong tries it waits 15 minutes. A new password signs out every device. If you forget it, set a new one in Render.
- **The private link does not ask for the password.** To make your wallet with the password the only way in, delete `GHOST_ADMIN_KEY` in Render.
- **Show my trades to visitors**: a switch on the desk that only the owner wallet can use. It starts off. On, everybody who opens the page can watch the paper trades and sees your public wallet address. While real money is on, they see the real trades instead, each with its receipt on the blockchain, and the address of the wallet the bot trades with. They cannot press anything, and they never get a key, the password, the wallets you follow or the settings. With an address anyone can look up what is in that wallet and what it did before.
- If `GHOST_ADMIN_KEY` is missing or shorter than 24 characters and `OWNER_WALLET` is not set, nobody can open the desk. The bot keeps running.

The AI in plain words:
- The AI is switched on by the server settings (`GHOST_AI=on` in `render.yaml`). It is paper money only: `TRADING_MODE=paper`.
- The AI answers only when its key is set in the Render dashboard (`OPENROUTER_API_KEY`). With no key, a failed call or a charge the provider did not report, a bot that must ask the AI makes no buy and the desk card says why (the paper bot does not have to ask it, see the AI team below).
- What the AI costs: the paper bot asks the cheap questions first and pays for one small web search last, only for a coin that passed them. A coin that the search cleared is not searched again for 30 minutes. The Bot status card says what today's web searches and quick checks cost.
- The daily AI limit is `AI_DAILY_USD`: $10 in `render.yaml` since 2026-12-25 (the owner's choice), $0.50 when it is not set or cannot be read. It is the most the AI may spend, not what it will spend. It is read at every start, so a change in Render works after a restart. The spend resets every day (UTC), and today's spend shows on the desk.

Leaving the page, and restarts:
- The bot runs on the server. It goes on trading on paper when you close the page or lock your phone.
- Everything is on the disk at `/data`: the paper trades, the coins it holds, the followed wallets, the AI spending, and also **Stop**. What you stopped stays stopped after a restart, until you press Start.
- Real money is different: after a restart nothing real is bought or sold until you press Start yourself, also when a real coin is still held.
- Only an AI key typed on the desk is not saved: it works, but a restart of the server forgets it. Put it in Render as `OPENROUTER_API_KEY` once and it stays. Quotes or spaces around it do no harm.

**The AI is off for practice trades** since 31 December 2026 (`AI_PAPER` is `off` in `render.yaml`): the rules decide alone and no AI is asked, so it costs nothing. Real money, which is off, would still ask it (`GHOST_AI`). To switch the AI team back on: Render, **ghost-dip-desk**, **Environment**, `AI_PAPER`, type `team`, save.

The AI team (with `AI_PAPER=team`), paper trades only:
- A buy waits 15 seconds at most for the Trader (below), and not at all when the AI key is missing or the day's money is used up. Take the setting out and the old way is back: every buy waits for five AI answers.
- Nobody searches the web or X.
- Autopilot: after every 10 finished trades, at most 6 times a day, the Reviewer writes a short plan from the counted results. The Trader and the Advisor get it with their next questions, and the desk shows how the trades went since.
- None of it changes a rule or a limit, or touches real money. It shares the daily limit above.

Ghost Dip is one agent with one practice account (paper only). It buys coins with a market cap of $5k to $1M, most of them from pump.fun, that jump: up 15% or more in 2 minutes. It finds them in Jupiter's lists and, for new and small ones, among the busy coins its live link sees. A coin that costs too much to buy and sell back is not bought (the limits are below). There is no limit on the liquidity. It needs 15 buys and 20 different traders in 5 minutes, 1.5 buys for each sell, and at least 5 more buyers than sellers or a buy by a wallet you follow in the last 10 minutes. It never buys a coin that can be printed or frozen or that few wallets own. A coin worth up to $60,000 is left out if buying and selling it straight back loses over 7%, a bigger one over 3%. A coin worth $60,000 or less when bought is sold all at once at +8%. A bigger one is sold in two steps: half at +8% (TP1), the rest at +16% (TP2) or back at the buy price. Before that it sells all at -8%. It also sells after 5 minutes, or when the liquidity is suddenly gone. It has 10 SOL ($610) of practice money and puts 1 SOL ($61) a trade, at what SOL was worth on 2026-12-25. Once 50 finished trades with these rules have made money in total, a coin over $60,000 gets 2 SOL and one over $250,000 3 SOL, until the total is no longer above zero. It holds 2 coins at most and stops for the day after losing 1 SOL ($61). After 3 stops within an hour it waits an hour before the next buy. A stop costs more than 8% in the end, because of the fees, the gap between buying and selling, and the seconds between two prices: in very small coins it can be 15% and more. These rules are a test and may lose.

The callout practice stands apart from it: practice accounts that buy coins people call out on GMGN, and one that buys uncalled coins to compare. It starts when `GMGN_API_KEY` is set in the Render dashboard. Make that key on GMGN with trading switched off. Practice money only.

**New small-coin buys are on** (`SMALL_BUYS` is `on` in `render.yaml`) since 2 January 2027, the owner's choice, with practice money only. Every small-coin rule tested on past prices lost money, so look at the card **Who is winning?** before believing a run of wins. To stop the buying: Render, **ghost-dip-desk**, **Environment**, `SMALL_BUYS`, type `off`, save. Coins it still holds are then sold by the rules.

Two practices bet on falls on futures markets, each with its own practice money. **New coins** bets 30 days after a listing, since 27 December with 2 times leverage and a tenth of its account in each bet; the exchange would close such a bet at 49% up, and that tenth is lost. **Volume crash** bets within seconds after an hour in which a coin fell 3% or more with 20 times its usual trading. Neither is proven, and neither can be done with real money by this bot. A third, **Follow the buyers** (`flow.mjs`, since 31 December), is on trial: each day it bets that the fifth of the 100 most traded futures with the most buying rises and the fifth with the least falls. It failed the luck check on past prices and is judged after 180 days (journal test 62). It reads Binance's public daily files, so it runs a day behind; after the first start it needs about two hours to catch up, and keeps its past prices in `flow.json` on the disk. A fourth, **Follow the callers** (`callers.mjs`), is on trial too: it watches the wallets of 133 people who call out coins on pump.fun and buys 1 SOL of a mid-size coin as soon as the first of them does, for 15 minutes. Its math is written in Rust (`rust/ghostmath`) and ships ready to run as `ghostmath.wasm`, so Render needs no Rust and no new setting. It is judged after 300 bets (journal test 67). Beside it, **Pile-in** watches 108 more callers and buys when a second of them buys the same mid-size coin within 30 minutes; it has a practice wallet of its own and is judged after 200 bets (journal test 68). To stop both: Render, **ghost-dip-desk**, **Environment**, add `CALLER_BUYS` with the value `off`, save; open bets are still sold after their 15 minutes. It is on purpose not in `render.yaml`: a value written there is put back at the next merge, over what was typed in Render. The card **Who is winning?** lists every practice and says if its result is more than luck.

Three parts work together in it, each a quick AI with one job. They see numbers only:
- The Trader alone decides if a coin is bought. Its no is a no. It looks at every open trade each 5 seconds, and its SELL sells.
- The Advisor is asked at the same moment as the Trader, so nothing waits for it. It decides only when the Trader does not answer.
- The Reviewer writes one lesson after each trade, and the plan. It cannot buy or sell.
- Without a key, without money for questions or without answers the rules trade alone.
- The "Ghost Dip" card shows every decision and, after enough trades, if it was right.

When the rules change, the count to 200 starts again. Your money and trades stay, and the accounts it replaces are saved.

Real money still uses its old rules ($8k to $15k). Practice trades by the new rules say nothing about those, so they do not open the lock on real money.

Followed wallets: add them on the "Smart wallets" card. Ghost Dip looks at them also when the switch is off. With the switch on, it only buys what one of them bought.

The Jupiter key (`JUPITER_API_KEY`):
1. Open <https://developers.jup.ag/portal>, sign in and make a key. The free plan is enough. Copy the key at once: Jupiter does not show it again.
2. In Render open the service, tap **Environment**, add `JUPITER_API_KEY` with the key as its value, and save. Render restarts the desk.
3. The **Set-up** card on the desk then says that the key works, or that Jupiter refused it. Never paste a key in a chat or in this repository.

The paper bot works without this key. With it, Jupiter counts your own calls and not those of everybody on the same server address. Real money needs it.

Practice data: each coin that comes near the buy rules is followed for 15 minutes, or until it goes quiet, and saved as one line in `/data/lessons`, with a second line when it fits all the buy rules (at most 100 MB, the oldest days go first), bought or not. It never trades.

Good to know:
- The blueprint uses a paid instance, because the disk at `/data` needs one. The disk keeps the paper book and the value history after restarts.
- It is paper only unless you set the real-money settings yourself. See `RISKS.md`.
- The github.io home page is the simple page with one button to the Desk (`desk-link.html` in this repository). The old launch terminal is at `/launch.html` there, and the investor terminal and the pump bot are at `/terminal.html` and `/pumpbot.html`. `.github/workflows/pages.yml` publishes them; the repository's own `index.html` is not published.
