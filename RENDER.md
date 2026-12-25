# Run Ghost Dip Desk on Render

The desk is `node runner.mjs --desk`. Render keeps it running all the time.

1. In the Render dashboard choose **New > Blueprint** and pick this repository. Render reads `render.yaml`.
2. Set the secrets **only in the Render dashboard**, never in the repository. Start with `GHOST_ADMIN_KEY` (24 characters or more; letters and digits are safest). The other names are listed in `render.yaml`.
3. Deploy. `/health` answers `ok`, and the desk is at `/`.

Who sees what:
- **A visitor** (while your switch "Show my trades to visitors" is off) sees "Private desk: open your private link" and empty cards: no trades, balances, picks or AI decisions. `/health` stays public.
- **Your private link** opens the paper desk: `https://ghost-dip-desk.onrender.com/#` followed by your `GHOST_ADMIN_KEY`, with no space. It works without `OWNER_WALLET`. Save it as a bookmark and do not share it: anyone who has it sees the paper desk and can press Stop. It can press Start only while no usable `OWNER_WALLET` is set. If it gets out, change `GHOST_ADMIN_KEY` in Render.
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

The AI team (`AI_PAPER=team` in `render.yaml`), paper trades only:
- Your rules decide. A buy waits a minute at most for the X check (below), and not at all when the AI key is missing or the day's money is used up. Take the setting out and the old way is back: every buy waits for five AI answers.
- Grok analyses each coin that was bought and looks up its exact address on X. X is paid for each post that is read, and OpenRouter offers no cap on that. So there is one X search a coin, none in the last fifth of the day's money, and none for an hour after one that cost more than $0.25. A cheap web search is used then.
- DeepSeek looks at each open trade every 15 seconds (HOLD or SELL) and writes one lesson when it is over.
- Autopilot: after every 10 finished trades, at most 6 times a day, Grok writes a short plan from the counted results. Both models use it in their next questions, and the desk shows how the trades went since.
- All of it is advice. It never buys, sells, changes a rule or touches real money. It shares the daily limit above.

Your own practice account (paper only) buys coins with a market cap of $11k to $500k, most of them from pump.fun. There is no limit on the liquidity. It needs 15 buys and 20 different traders in 5 minutes, 1.5 buys for each sell, a rising price, and at least 5 more buyers than sellers or a buy by a wallet you follow in the last 10 minutes. It never buys a coin that can be printed or frozen, that few wallets own, or that costs over 3% to buy and sell again. It sells at +15% or -8%, after 2 hours, or when the liquidity is suddenly gone. It holds 3 coins at most and stops for the day after losing $10 of practice money. A stop costs more than 8% in the end, because of the fees, the gap between buying and selling, and the seconds between two prices: in very small coins it can be 15% and more.

The X check: before your account buys, Grok looks the coin up on X. Posts that warn about it stop the buy for 30 minutes. It waits a minute at most; without an answer, without a key or when the money for questions is used up, the rules decide alone. The same answer is used for the AI account.

The Pump account (paper only, its own practice money): coins with under $20,000 of liquidity that went up 10% or more within 90 seconds. It sells at +15%, -8% or after 10 minutes and looks for the next one. It does not wait for the X check.

When the rules change, the count to 200 starts again. Your money and trades stay, and the accounts it replaces are saved.

Real money still uses its old rules ($8k to $15k). Practice trades by the new rules say nothing about those, so they do not open the lock on real money.

Followed wallets: add them on the "Smart wallets" card. The practice accounts look at them also when the switch is off. With the switch on, your account only buys what one of them bought.

The AI account (paper only): a second practice account with the same coins and limits, where the AI decides. Grok is asked before a buy, and only a LIKE lets it buy. DeepSeek's SELL sells at once. Its questions use at most 60% of `AI_DAILY_USD`, spread over the day. The "Rule test" card shows all these accounts. The all-time AI cost, which the lock on real money looks at, includes them.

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
