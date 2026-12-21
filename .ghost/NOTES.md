# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Paper/Bot switch works and stays off unless server TRADING_MODE=live + owner wallet sign-in + risk tick; bot limits (per trade, open positions, daily loss, kill switch) are enforced before every order and tested with a fake network; paper and bot balances/logs are separate and labelled; no animation

## Done
- (none)

## Left
- usdcbot.mjs: server-only USDC bot engine (sign Jupiter swap with bot key via node crypto, limits, kill switch, send once, settle from chain receipt, trade log w
- runner.mjs + desk.mjs: separate bot book, Paper/Bot toggle rules (TRADING_MODE=live, owner wallet session, risk tick, paper gate), kill-switch endpoint, never m
- deskpage.mjs: Paper/Bot switch, bot panel (USDC balance, limits, kill switch, receipts, risk tick), PAPER/BOT label on every number; remove all motion except gr
- Books check: compare cash, open position and closed trades with the trade log, red on the desk if they differ (audit.mjs + new test)
- RISKS.md, .env.example, render.yaml updated for the bot wallet and USDC limits; README live-test steps
- Run related tests + check_app + check_ci; look at desktop and phone screenshots

## Decisions
- Bot = autonomous USDC trading from a separate server-side bot wallet (BOT_WALLET_SECRET in env, never in the repo). Today the server holds no key and the owner
- Motion: remove every animation and transition except the graphs (line draw/update), like design/reference.jpg. This forces edits to tests/motion.test.mjs, which
- Small default limits: 1 USDC a trade, 1 open position, 3 USDC daily loss stop, kill switch. Same one-strategy rules as paper, same paper gate before live.
- WalletConnect (or Phantom/Solflare) sign-in with OWNER_WALLET is the 'oauth': only that wallet can arm the bot. It stays off unless TRADING_MODE=live on the ser

## Files touched
- botkey.mjs
- tests/botkey.test.mjs
- tests/usdcbot.test.mjs
- usdcbot.mjs
