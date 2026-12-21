# REAL SOL and REAL USDC • experimental trading, not financial advice

## The USDC bot (REAL USDC, its own server wallet)

The bot trades real USDC by itself from a separate wallet whose key is on the server (`BOT_WALLET_SECRET`). You can lose all of it. Paper results and past results do not predict real ones. Bugs, fees, slippage, outages, scams (rug pulls, honeypot coins) lose money. A key kept on a server can be stolen. This is an experiment, not financial advice, and trading may be taxed or restricted where you live.

- It is off by default. It turns on only when ALL of these hold: the server has `TRADING_MODE=live`, `BOT_WALLET_SECRET`, `JUPITER_API_KEY` and `OWNER_WALLET`; you are signed in on the desk with the owner wallet; the paper gate is open (200 paper closes with a profit after fees; the owner may lower it on the server with `BOT_MIN_CLOSES`, 0 to 199, for a small live test, and that lowers a safety check); and you ticked "I read the risks and accept REAL USDC".
- Limits, checked in code on the server before every real order: 1 USDC a buy, 1 open position, 5 USDC spent a day, buying stops for the day at -0.5 USDC, 1% slippage, one order at a time. Kill switch: stops all new buys at once (a sell of the open position is still allowed).
- A swap is signed only when Jupiter's answer is the swap that was asked for (same coin pair, same wallet, same amount, slippage within the limit), and the transaction's own instructions are read before it is signed: a direct transfer of USDC or SOL, an approval, a change of authority or an unknown program is refused. What Jupiter's router program does inside the swap cannot be read here; the small limits and the chain receipt are the second line of defence. An order is saved with its signature before it is sent and is never sent twice; the chain's receipt decides the result.
- Fund the bot wallet with only what you can afford to lose. Do a first live test with a tiny amount. Never use your main wallet or share a seed phrase.
- Nothing here was tested with real USDC. The tests use a fake Jupiter and a fake chain.

## The older REAL SOL mode

You can lose all the money you put in. Paper and past results do not predict real returns. Bugs, fees, slippage, outages, scams, rug pulls and honeypot tokens can prevent exits or cause total loss. Market data may be cached, manipulated or disappear after migration. Trading may be taxed or restricted where you live.

Server keys can be stolen. The PumpPortal Lightning key controls a separate wallet. Confirm it belongs to the configured public address yourself before arming. Never use a primary wallet or share a seed phrase. A wrong key can trade a different wallet before settlement detects it. Never run another trader on that wallet.

One 0.005 SOL buy per UTC day, one position. Fees and account rent are extra. A 0.006 SOL realized daily loss blocks buys, not exits. The live journal uses wallet SOL changes including fees and rent; its fee field is network fee only. The $10k and $200 stops are paper targets, not promised live returns. AI review costs real money even in paper mode when enabled.

Stop prevents new requests. It cannot undo a submitted order or sell a position for you. If an order is uncertain, stop and reconcile the wallet and journal before restarting. Do not clear a pending record to retry blindly. Check the wallet directly if the market feed fails. Live is for independently reviewed deployments only.
