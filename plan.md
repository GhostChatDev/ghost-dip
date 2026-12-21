# Ghost Pump • private worker

Build: Node 22, no install. Test: `node --test tests/runner.test.mjs tests/desk.test.mjs`.

**Plain truth: a $5 stake cannot make $50 on one trade.** Going from a $10k to a $35k market cap is 3.5x at most, so $5 gains about $12.50 before fees, slippage and cost. The $50 trigger is a ceiling that this stake will almost never reach. We do not raise the stake to chase it.

**Price age is unknown.** DEX Screener gives no trade time. The time on a quote is when we fetched it, not when the price was true. Nothing here is a fresh or executable quote.

**Live unlock:** 200 paper closes AND a net profit after trade fees and paid AI cost. Status shows `paperCloses` and `paperNetAfterFeesAndAI`.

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

1. From the repository root run `node runner.mjs`. Use `start`, `status`, `stop` and `quit` in its terminal. Stop freezes execution; it does not sell. Watch open positions yourself. Keep the terminal open. Use `paper` while stopped to select simulation. Stop disarms live mode. A crash may leave ~/.ghost-pump/worker.lock: verify the process is gone and reconcile any orders before manually removing that lock only. Never delete state.json to bypass limits. State and the journal live in ~/.ghost-pump/state.json. Use only one server and one account. Set PAPER_USD before first run to change the $55 default.
2. Optional AI: set OPENROUTER_API_KEY in the server's secret settings. Use a dedicated key with a provider spending limit. Restart and type `ai on` to consent to paid reviews, `ai off` to return to rules only while stopped. No key is required for rules-only paper. Review costs are separate from trading P&L. Worker allowance: $0.10 total, with $0.01 headroom required before each call. Provider billing is authoritative; use its key cap for a hard ceiling. Unknown charges stop further AI calls pending review.
3. Every 15 seconds sample recent Solana profiles and refresh watched Pump.fun pairs via DEX Screener. This is a delayed subset, not every launch. Require SOL quote, $8k–15k reported market cap, positive five-minute momentum, volume and buy pressure plus a rising second observation. Rank qualifying candidates, let AI veto one, then recheck before buying. No token text or secrets sent to the model.
4. One position; paper stake at most $5 or 10% of cash. Simulate 2.25% fees, 1% slippage and $0.02 fixed cost per side. Exit at $35k cap OR $50 estimated net gain, 12% drawdown from entry price or ten minutes, whichever comes first with a quote. Skip the last mint. Pause entries at $2 realized daily loss or $200 realized daily gain (UTC); stop new paper buys at $10k cash. No guaranteed fills, income or exact exits. A $5 stake from $10k to $35k cap gains only $12.50 before costs at fixed supply. Never enlarge a stake to force $50–80.
5. Pass only if automated tests reject invalid orders, account for costs, stop repeat charges and survive pending orders. Then compare rules alone vs AI on identical forward samples; reject if net expectancy is negative, drawdown unacceptable or quotes stale. No profitability claim.
6. **Human gate before live:** independently review code and at least 200 paper closes, verify market freshness, key-to-wallet pairing, fees, failure recovery and local rules. Read RISKS.md. Only after review configure the dedicated PumpPortal Lightning wallet on a private server. Not a browser wallet connection. Server TRADING_MODE=live alone does not trade. Start in paper, stop, type `live`, then explicitly acknowledge the displayed risks and start. Re-arm each restart. Never fund a primary wallet for this experiment.

References: https://docs.dexscreener.com/api/reference • https://pumpportal.fun/trading-api/ • https://pumpportal.fun/fees/ • https://openrouter.ai/deepseek/deepseek-v4.1-flash-1214 • https://openrouter.ai/docs/cookbook/administration/usage-accounting
