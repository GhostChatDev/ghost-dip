# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Paper/Bot switch works and stays off unless server TRADING_MODE=live + owner wallet sign-in + risk tick; bot limits (per trade, open positions, daily loss, kill switch) are enforced before every order and tested with a fake network; paper and bot balances/logs are separate and labelled; no animation

## Done
- usdcbot.mjs + botkey.mjs: bot engine, limits, kill switch, send once, settle (11 tests pass, committed)

## Left
- strategy.mjs/mode.mjs/audit.mjs: USDC option in step, nextBot rules, books check + tests (in progress)
- runner.mjs + desk.mjs: bot book, /bot and /kill routes (owner only), funds check
- deskpage.mjs: Paper/Bot switch, bot panel; remove all motion except graphs; update motion test
- RISKS.md, .env.example, render.yaml, README live-test steps
- Run related tests + check_app + check_ci; look at screenshots

## Decisions
- Bot = autonomous USDC trading from a separate server-side bot wallet (BOT_WALLET_SECRET in env, never in the repo). Today the server holds no key and the owner
- Motion: remove every animation and transition except the graphs (line draw/update), like design/reference.jpg. This forces edits to tests/motion.test.mjs, which
- Small default limits: 1 USDC a trade, 1 open position, 3 USDC daily loss stop, kill switch. Same one-strategy rules as paper, same paper gate before live.
- WalletConnect (or Phantom/Solflare) sign-in with OWNER_WALLET is the 'oauth': only that wallet can arm the bot. It stays off unless TRADING_MODE=live on the ser

## Files touched
- books.mjs
- botkey.mjs
- botmode.mjs
- strategy.mjs
- tests/botkey.test.mjs
- tests/botmode.test.mjs
- tests/usdcbot.test.mjs
- usdcbot.mjs
