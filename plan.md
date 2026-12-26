# Ghost Pump • private worker

Build: Node 22, no install (Node 22 has a built-in WebSocket). Test: `node --test tests/*.test.mjs`. Start: `node runner.mjs --desk`, open the private link, press Start paper.

**Plain truth: a $5 stake cannot make $50 on one trade.** Going from a $10k to a $35k market cap is 3.5x at most, so $5 gains about $12.50 before fees, slippage and cost. The $50 trigger is a ceiling that this stake will almost never reach. We do not raise the stake to chase it.

**Price age is unknown.** DEX Screener gives no trade time. The time on a quote is when we fetched it, not when the price was true. Nothing here is a fresh or executable quote.

**Live unlock:** 200 paper closes AND a net profit after trade fees and paid AI cost. Status shows `paperCloses` and `paperNetAfterFeesAndAI`.

## Data sources: what is free, the limits, what needs a key (read 2026-12-21)

| Source | Free? | Limits | Needs a key? |
|---|---|---|---|
| PumpPortal `subscribeNewToken`, `subscribeMigration` ([docs](https://pumpportal.fun/data-api/real-time/)) | Free | One websocket connection at a time; many connections can get a one-hour ban | No |
| PumpPortal `subscribeTokenTrade`, `subscribeAccountTrade` (same page) | **Paid**: 0.01 SOL per 10,000 events, needs an API key and a wallet with 0.02 SOL | same | **Yes. NOT used.** |
| Solana public RPC `logsSubscribe` + `getTransaction` ([docs](https://solana.com/docs/references/clusters)) | Free | 100 requests per 10 s per IP, 40 per 10 s for one method (from the docs' search summary; I could not open the page itself, it returned 429) | No |
| DEX Screener ([docs](https://docs.dexscreener.com/api/reference)) | Free | 60 requests/min for profiles, 300/min for pairs and tokens | No |
| DEX Screener paid orders `GET /orders/v1/solana/{tokenAddress}` (same page) | Free | 60 requests/min. The desk checks one coin every 3 seconds (20 a minute) | No |

Plain words: the free PumpPortal stream tells us about **new coins** only. Their trade streams cost money, so I do not use them. The free way to get every trade of a coin is the public Solana RPC: we subscribe to the logs of each coin we watch, and read each trade from its transaction (wallet, side, size, time). That costs RPC requests, so the code limits itself to 30 lookups per 10 seconds and watches at most 12 coins (the coin we hold first). It is slower and sees fewer coins than a paid stream. The public RPC is shared and can drop us; the desk shows when it does. DEX Screener stays as the backup for prices of held coins; its prices have no trade time, so the bot never buys on them.
PumpPortal's trade messages are not tested live here: my sandbox could not reach the internet, so the websocket code is tested only with fake sockets. **Not checked against the live services.** The first real run is the first live test.
**DEX paid** in the desk's live coin list means DEX Screener has a paid order for the coin (token profile, ad, boost): status approved, processing or on-hold. It is **yes / no / unknown**. A failed or missing answer is shown as `unknown`, never as "no" and never as "safe". A coin with no paid order is not a good coin: paid is a promotion, not a safety check. Read-only: it never changes a buy. The orders page itself was not reachable from my sandbox, so this is **not checked against the live service**.
Not used: fomo.family (no scraping, no private API). Followed traders (PR 3) will use public wallet addresses you give me, read from the same free RPC.

## PR 1 behaviour (live feed)

- Every trade is stored with time, wallet, side and SOL size. Duplicates (same signature) are dropped. Memory is capped (5,000 signatures, 300 trades per coin, 200 coins, 12 subscriptions).
- The desk shows each price's real age. **A buy needs a price at most 5 seconds old.** An unknown age (DEX Screener) never buys.
- Reconnect waits grow 1, 2, 4 ... 30 seconds and reset after a good connection.
- If the feed is down: no new buys, exits keep running, and the desk says `FEED DOWN`.
- While we hold a coin, the exit rules run on every trade of that coin, not only every 15 seconds.
- Set `GHOST_FEED=off` to run without the feed: DEX Screener prices only, so **no new paper buys** (their age is unknown) but exits still run. `state.json` is not changed in format.
- If the feed's price for a held coin is older than 5 seconds, the 15 s loop uses the DEX Screener price for exits instead.
- Lookups: the held coin has its own budget (15 per 10 s); other coins share 20 per 10 s. Waiting or failed lookups are queued and retried (3 tries, 30 s at most). Slots: a quarter of the watch slots are kept for brand-new coins; coins that traded in the last 2 minutes keep theirs.
- Trade size: when the coin's curve account is known, SOL size is that account's balance change, so rent and tips are not counted. If not, it is the trader's own SOL change and is flagged `approx`.
- Numbers like 30 lookups per 10 s, 12 coins and the 600 s memory window are my guesses, not tested values.
- The desk's **Live coins** list shows every coin the feed has in memory (newest trade first, 60 rows at most) with its full address, market cap, buys and sells, different buyer wallets in the last 30 seconds, the top buyer's share of the buying, whether the creator has sold and DEX paid. This list is a view only: nothing in it changes a buy.

## When the desk says "Feed down" (read 2026-12-21)

- The Terminal now prints the cause once per change, for example `Feed link portal: DOWN (closed, retry 2)` or `Feed link rpc: DOWN (...)`. `portal` is the PumpPortal new-coin stream, `rpc` is the public Solana stream that gives the trades.
- A connection that sends nothing for 60 seconds is closed and reopened, because a silent socket looks open but delivers nothing.
- A real connection attempt from the build sandbox failed with `fetch failed`: the sandbox has no internet. So **the live feed is not verified**. The first run on your Mac is the first real test. Copy the Terminal line and the desk line if it stays down.
- Scan loop: paper every 5 seconds (`SCAN_MS`, was 15). **Live mode keeps 15 seconds** and is never made faster by this setting. A faster loop does not make the free Solana lookup answer faster.

## Buy zone and followed wallets (added 2026-12-21)

- **Buy zone list** on the desk: coins with market cap $7k-$15k, a trade in the last 60 seconds and at least 1 SOL traded in 5 minutes, biggest volume first. A zone coin keeps a watch slot ahead of coins outside the zone. This is a view and a watch priority only: **the bot still buys only inside its own $8k-$15k entry rule**, and the 12-watch limit and lookup limits are unchanged.
- **Followed wallets:** create `~/.ghost-pump/traders.json` on your Mac:

  ```json
  [{"name":"Alice","address":"PUBLIC_SOLANA_ADDRESS"},
   {"name":"Bob","address":"ANOTHER_PUBLIC_ADDRESS"}]
  ```

  Use public addresses only. Never put a private key or a seed phrase in this file. At most 20; an address that is not a valid Solana address, a duplicate, or an entry without a name is skipped, never corrected. The file is read when the bot starts: edit it, then stop and restart the desk.
- A followed wallet is named on a coin only when that wallet **bought** it in the last 5 minutes, however small or old that buy was. With no file the bot says `No followed wallets: no traders.json yet`. I never add a wallet myself and never guess an address.
- **Limit of wallet watching (not built yet):** followed wallets are named only on the coins the bot already watches (12 at most). The bot does not yet ask the free Solana stream to follow a wallet's own trades, so a buy on a coin outside the watched coins is not seen. The desk says so under the buy-zone list.
- What this does not do yet: it does not buy when a followed wallet buys, does not sell when one sells, and does not score wallets. No "smart wallet" or "KOL" list is built in, because such a list would have to come from a paid or private source.

## Upgrade 1: record and replay (added 2026-12-21)

**What it does, in plain words.** While the paper desk runs, it writes down everything it sees: new coins, trades, the SOL price, and each scan (the DEX Screener rows), each with the time we received it. Later `replay.mjs` plays that tape back through the same buy and sell code, in the order it arrived, and prints the result. Paper only. It never touches `state.json`, never uses the network, never sends an order.

- **Files:** `~/.ghost-pump/record/YYYY-MM-DD.jsonl` (one per UTC day). Finished days are compressed to `.jsonl.gz`. Today's file is never compressed or deleted.
- **Disk cap:** `GHOST_RECORD_CAP_BYTES` (default 450,000,000 = 450 MB). At the cap the recording is cleared and only its newest 20 MB stay. The desk shows `Recording: X of Y cap`. `GHOST_RECORD=off` turns recording off. A write error is counted and shown, and never stops the bot.
- **Replay:** `node replay.mjs --from 2026-12-19 --to 2026-12-21 --rules rules.json [--cash 55]`. Without `--rules` it runs today's rules as one set called `default`.
- **Rules file:** either one set, `{"exitCap":30000}`, or named sets, `{"today":{},"early":{"exitCap":20000}}`. Allowed names (all named settings in `strategy.mjs` `RULES`): `capMin` 8000, `capMax` 15000, `exitCap` 35000, `profitUsd` 50, `stopPct` 12, `timeMs` 600000, `stake` 5, `stakePct` 0.1. Any other name or a bad number is refused with a message; nothing is guessed. The running bot never reads this file and never changes its own settings.
- **One decision path:** the live paper loop and replay both call `decide()` and `exitFromTrade()` in `engine.mjs`. Test P1 records a pretend live session and shows the replay makes the same trades (same time, size, price, fee, reason). Test P2 shows a recording cut short gives a prefix of the full trades, so replay cannot see the future (the clock is set to each event's received time before it is handled).
- **Output:** per rule set: closed trades, wins, net after fees, fees, worst drawdown, cash (the same numbers as the desk, from the desk's own `report()`), plus how many days and coins it covered.
- **Limits, said plainly:** replay cannot show how our own trades would have moved the price (it uses recorded prices as they were). It only has the coins the bot was watching (12 at most) and the DEX Screener rows it saw, so it is a sample, not the whole market. Old days with no recording cannot be replayed. A result is a guess, never a promise of profit.
- **Live uses the same default rules as paper**, including the exits the owner chose on 2026-12-21 (stop at 8% under entry, take profit at 20% over entry, sell after 10 minutes). Live still calls `step()` itself with the default rules, and stakes, daily limits and the live gate are not touched by the AI work.
- **One small change for old data:** `strategy.mjs` now reads its entry and exit numbers from `RULES` (same values as before). `day()` uses `Date.now()` so replay can move the day.

## AI models and exit rules (added 2026-12-21)

- **Research and decision:** `x-ai/grok-4.7` (Grok 4.7) on OpenRouter's normal chat endpoint. Research searches the web and is the only step that sees the coin's name and address. The decision gets numbers only (cap, buys, sells, change, volume) and must answer BUY.
- **Final go:** `deepseek/deepseek-v4.1-flash-1214` must then answer OK, GO and ARMED for risk, execution and exit. Grok says no: DeepSeek is not called. Code, not a model, sizes and places every order.
- Both real costs (`usage.cost`) count in the same $0.10 AI allowance. When the allowance is used up no entry is made. A timeout or unknown charge turns AI off and rules-only carries on until `ai clear` and `ai on`.
- **Exits:** strict stop at 8% under entry; take profit when the price is 20% over the entry price (fees still come off that gain); sell after 10 minutes; the market cap and $50 rules stay. Replay names: `takeProfitPct`, `stopLossPct`.
- **Paper asks in another order since 2026-12-24** (the owner: "Tune the call mate.. not like this expensive call"): risk, exit, decision, execution, and the web research last, because the search is by far the dearest question. All five must still say yes. Paper uses one small search at a fixed price ($0.001 on OpenRouter's price list) instead of Grok's own open-ended search, and a coin the search cleared is not searched again for 30 minutes. Real mode keeps the old order and search.
- Model ids: both exist on OpenRouter's live model list (checked 2026-12-21, each returned 200). What is not checked: a real call with a key. Tests use mocked replies, so the real cost of one entry is not measured; the xAI endpoints list web search at $0.005 a search. Grok's X search is not used (web search only).

// Paper report: what the exit rules did, per exit reason and per UTC day. Run `node paper-report.mjs` (reads the saved
// paper journal in `~/.ghost-pump/state.json`, or `--file <path>`). Paper rows only; no network; nothing is written.

## Not built yet

- Bot, real USDC: a Start sent with the shared admin link on the hosted site still reaches the runner and gets a 200 answer. The runner refuses it while the bot is on (`canStart` in botmode.mjs), so the bot loop does not start; refusing it at the desk with 403 is not done. `txcheck.mjs` and `usdcbot.mjs` (the code that signs real swaps) are tested only against a fake Jupiter and a fake chain.

- Upgrades 2 to 8 of the list (random-buyer book, honest fills, rug checks, smarter exits, no-trade times, loss reasons). Each comes as its own pull request.

- Getting fresher prices: the paper loop is faster (5 s), but the limit is how fast the free Solana lookup delivers trades. Not measured yet, so real speed is not proven.
- PR 2 precise entries (buyer counts, creator sold, top holders, simulated buy and sell).
- PR 3 follow traders, whales and smart wallets. You add wallets to `~/.ghost-pump/traders.json`; no address is ever guessed.
- The four paper books A to D, once the rules behind them exist.

## First run: private paper dashboard

1. Run `node runner.mjs --desk` locally. Open the private link printed in the terminal on that computer. Do not share it. With redirected output the link is in `~/.ghost-pump/desk.url`. Each launch creates a new session. Do not expose the port publicly.
2. Select **Start paper**. Pass if the worker runs and the last scan updates with available data. A connection error is not a successful scan. Check cash, open P&L and the journal; only closed trades count toward realized results. No fresh price means unknown open P&L.
3. Select **Stop loop**. Pass if status changes to Stopped. Stop does not sell. Exit with Ctrl+C and restart to check that cash and fills persist. The desk shares the terminal worker's paper ledger; never run both at once.
4. First human gate: stay in rules-only mode until you approve paid reviews and configure a provider spending limit. The desk cannot switch on AI or real orders. Use the terminal instructions below for those separate controls. Never enter secrets into the web page.
5. Verification limits: automated tests use simulated quotes and requests. The public web check covers the static terminal, not this local dashboard. Verify the feed, costs, settlement and strategy on forward data before considering real funds. No proof of profitability.
Style: plain JavaScript; server modules use .mjs. Browser tests live in tests/.
Keep the existing pumpbot.html simulator independent. GitHub Pages cannot host the worker.
Rule: never put credentials or account state in a served folder, Git or chat.

## Run on your own private server

0. Get the project and start from the folder that holds `runner.mjs` (the repository root). First time: `cd ~ && git clone https://github.com/GhostChatDev/ghost-dip.git && cd ghost-dip` (a private repository asks you to sign in to GitHub). Later: `cd ~/ghost-dip && git pull`. Not sure where it is? Run `find ~ -name runner.mjs -not -path '*/node_modules/*' 2>/dev/null`: the folder it prints is the one to `cd` into. Running `node runner.mjs --desk` from any other folder (such as a GitHub `actions-runner` folder) fails with "Cannot find module". The worker uses only Node's built-in modules, so no `npm install` is needed. Then run `node runner.mjs --desk` and open the private link it prints. Stop with Ctrl+C or `quit`.
   **Hosted website, Mac off (paper by default; real only for the owner signed in with their wallet):** GitHub Pages cannot run the worker, so it runs on an always-on server. `Dockerfile` and `render.yaml` set it up on Render (paid: a server with a 1 GB disk, on your own account). `GHOST_HOSTED=on` puts the desk on a public address, but it is private: a visitor gets no numbers. The owner sees the desk and can stop it (and start it, while no usable `OWNER_WALLET` is set) by opening the site with `#<GHOST_ADMIN_KEY>` at the end (a secret of 24+ characters set in the host's dashboard, never in the repository). With no admin key and no `OWNER_WALLET`, nobody can open the desk. The terminal's `ai` and `quit` are not reachable from the web. Real SOL can be switched on from the web only by the owner signed in with the wallet in `OWNER_WALLET`, and only when the server is armed (`TRADING_MODE=live`, `PUMPPORTAL_API_KEY` and `WALLET_ADDRESS` set as secrets), the paper gate is open (200 closes, net above 0) and the risks are ticked. Leave those three unset and the hosted site stays paper only. `GHOST_DATA_DIR=/data` keeps state and closes on the disk; `GHOST_AUTOSTART=on` starts scanning again after a restart; `OWNER_WALLET` (your public Solana address, set in the dashboard) lets only that wallet sign in on the desk and send its own AI key; without it nobody can sign in. `GHOST_AI=on` (with `OPENROUTER_API_KEY` set as a secret) is the same consent as typing `ai on`, same $0.10 cap.
1. From the repository root run `node runner.mjs`. Use `start`, `status`, `stop` and `quit` in its terminal. Stop freezes execution; it does not sell. Watch open positions yourself. Keep the terminal open. Use `paper` while stopped to select simulation. Stop disarms live mode. A crash may leave ~/.ghost-pump/worker.lock: verify the process is gone and reconcile any orders before manually removing that lock only. Never delete state.json to bypass limits. State and the journal live in ~/.ghost-pump/state.json. Use only one server and one account. Set PAPER_USD before first run to change the $55 default.
2. Optional AI: set OPENROUTER_API_KEY in the server's secret settings. Use a dedicated key with a provider spending limit. Restart and type `ai on` to consent to paid reviews, `ai off` to return to rules only while stopped. No key is required for rules-only paper. Review costs are separate from trading P&L. Worker allowance: $0.10 total, with $0.01 headroom required before each call. Provider billing is authoritative; use its key cap for a hard ceiling. Unknown charges stop further AI calls pending review.
3. Every 15 seconds sample recent Solana profiles and refresh watched Pump.fun pairs via DEX Screener. This is a delayed subset, not every launch. Require SOL quote, $8k–15k reported market cap, positive five-minute momentum, volume and buy pressure plus a rising second observation. Rank qualifying candidates, let AI veto one, then recheck before buying. No token text or secrets sent to the model.
4. One position; paper stake at most $5 or 10% of cash. Simulate 2.25% fees, 1% slippage and $0.02 fixed cost per side. A buy at a Jupiter quote pays 1% and $0.02: the 1.25% pool fee is already in the quoted price (measured 2026-12-23: 0.001 SOL into a Pump.fun coin and back returned 97.31%, two pool fees and two 0.1% Jupiter fees; proof in `tests/quotefee.test.mjs`). Exit at $35k cap OR $50 estimated net gain, 12% drawdown from entry price or ten minutes, whichever comes first with a quote. Skip the last mint, and skip a coin for 60 minutes after it was sold at a loss after fees (each paper book on its own). Pause entries at $2 realized daily loss or $200 realized daily gain (UTC); stop new paper buys at $10k cash. No guaranteed fills, income or exact exits. A $5 stake from $10k to $35k cap gains only $12.50 before costs at fixed supply. Never enlarge a stake to force $50–80. **Test books** (`testbooks.mjs`, paper only): three more books, +30/-10, +40/-12 and +80/-20, next to the paper book's +20/-8. When the paper book buys, each free test book makes the same buy at the same price with its own cash, then sells by its own take profit and stop; the $35k cap and the ten minutes are the same. Each stops buying for the day when it is down $10. They make no AI call and no quote, so when the paper book does not buy (it holds a coin, the AI said no, or it is down $2 for the day), they do not buy either. They never count for the live gate, and nothing changes a setting by itself.
5. Pass only if automated tests reject invalid orders, account for costs, stop repeat charges and survive pending orders. Then compare rules alone vs AI on identical forward samples; reject if net expectancy is negative, drawdown unacceptable or quotes stale. No profitability claim.
6. **Human gate before live:** independently review code and at least 200 paper closes, verify market freshness, key-to-wallet pairing, fees, failure recovery and local rules. Read RISKS.md. Only after review configure the dedicated PumpPortal Lightning wallet on a private server. Not a browser wallet connection. Server TRADING_MODE=live alone does not trade. Start in paper, stop, type `live`, then explicitly acknowledge the displayed risks and start. Re-arm each restart. Never fund a primary wallet for this experiment.

References: https://docs.dexscreener.com/api/reference • https://pumpportal.fun/trading-api/ • https://pumpportal.fun/fees/ • https://openrouter.ai/deepseek/deepseek-v4.1-flash-1214 • https://openrouter.ai/docs/cookbook/administration/usage-accounting

## Feed fix: trades from the logs, FEED BLIND (2026-12-21)
- The feed no longer calls `getTransaction` (the free Solana RPC answered 429 almost every time). Each trade is read from the `logsNotification` itself: lines starting `Program data: ` are base64 Pump TradeEvents (`pumplogs.mjs`). Only events printed by the Pump program count, the mint is the one inside the event, and each trade is keyed by signature + position.
- "Feed live" needs a stored trade in the last 30 s. Otherwise the desk says `FEED BLIND: connected, but no trades` and the bot makes no buys. Exits keep running.
- `node feed-check.mjs` watches the real feed for 60 s (`--seconds N` to change). It trades nothing and saves nothing. It prints trades stored, refusals, price ages and coins in the $8k–15k range. Run it and read the verdict line before trusting the feed.

## AI team and Autopilot on paper (2026-12-25)
- `AI_PAPER=team`: paper buys by the rules at once; `team.mjs` (Grok: analysis and X, DeepSeek: watching and lessons) and `autopilot.mjs` (skills, a plan every 10 finished trades) work beside it. Why: five answers in a row took about a minute, and hardly any new coin was still a buy after 15 seconds.
- Advice only. The 200 paper trades therefore test the rules. Real SOL trading still waits for the strict AI answers and is off.
