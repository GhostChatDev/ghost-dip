# Design: Ghost Pump paper desk

The reference is `design/reference.jpg` (the "AI Trading Desk" screenshot the owner sent). The desk keeps its colours and type, but the layout is now wallet first (see Layout).

## Name and logo
The app is **Ghost Dip**. Its logo is `assets/ghost-dip-fused.jpg`: one figure that fuses the whale and the ghost into a single character, with the words GHOST DIP under it. The first try (two pictures side by side, `assets/ghost-dip-logo.png`) was rejected by the owner and is removed. The logo is shown at the left of the desk header, served by the worker at `/logo`.

## Colours
| Token | Hex | Used for |
|---|---|---|
| background | #050B1E | page |
| surface | #0B1530 | every card |
| border | #1E2A55 | 1px card borders |
| text | #FFFFFF | balance, numbers |
| muted | #8EA0D0 | labels, captions |
| accent | #4C8DFF to #9BB8FF | title gradient, bars |
| success | #2DE0A5 | running, passed, profit |
| danger | #FF3B6B | stop, loss, live pill |
| purple | #B49CFF | run button, bar fill, analyst name |
| amber | #FFC857 | risk card name |
| track | #22305E | bar and pill tracks |

## Type
One stack: system-ui. Numbers use tabular figures. Caption 11px uppercase with letter spacing, body 13-14px, card title 16-18px, desk title 34px, balance 40px.

## Spacing and shape
Spacing 4, 8, 12, 16, 24. Card radius 14px, pills and buttons 999px or 10px. 1px borders, no shadows.

## Layout (changed on 2026-12-21 at the owner's request: wallet first, like a wallet app for a trading bot)
1. Top line: caption in the middle, "Show paper desk details" button and the mode pill on the right.
2. Header: logo, round run button, title "Ghost Dip Desk", running time, coin pill; on the right the balance with its line (in bot mode the bot wallet's USDC balance over time).
3. Bot card (owners only): limits, wallet balance, the day's numbers, the switch, the kill switch, the risk tick, and a scrollable "Receipts on chain" card box, newest first, each row linking to the chain.
4. The live feed (LIVE FLOW, scanned coins, FEED service card) is not shown.
5. The paper panels (USDC buy, signals, score, position, stats, session log, service cards) are hidden until "Show paper desk details" is pressed.
6. Visitors get no data at all (changed on 2026-12-23 at the owner's request): the page keeps its layout and card titles, shows "-" and says "Private desk: open your private link". The private link or the owner wallet opens the paper desk. The server sends the bot and other real-money fields only to the owner's wallet session.

## Motion
Only the balance number moves: when a new balance read is higher it slides up in green, when lower it slides down in red. Nothing else animates; the graph lines are redrawn from data.

## Total portfolio graph (added 2026-12-22, owner asked to build the plan)
A wide card in the default wallet view (`#walletgraph`) draws the equity history from `GET /portfolio`: paper value for everyone, the bot wallet's line for the owner while the bot is on. Range buttons 1h / 1d / 1w / 1m / all refetch; the line redraws every 30 s. Empty state says a point is saved every minute while running; a failed fetch keeps the last good line and says it will try again. Line is green when the range change is up, red when down. One stop only: 8% under entry (the old 12% backstop never decides an exit; `stopPct` stays in RULES only so old replay files load). The FEED card shows the age of the last stream message from the worker's own stamp.

## Rules
- Only the coin the bot trades (open position, else the last trade) is shown by default.
- Every number is real data from the worker. Nothing is made up. A missing value shows "-".
- Icons are inline SVG. No emoji.
