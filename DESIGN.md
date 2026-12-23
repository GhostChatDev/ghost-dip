# Design: Ghost Pump paper desk

The reference is `design/reference.jpg` (the "AI Trading Desk" screenshot the owner sent). The desk keeps its colours and type, but the layout is now wallet first (see Layout).

## Name and logo
The app is **Ghost Dip**. Its logo is `assets/ghost-dip-fused.jpg`: one figure that fuses the whale and the ghost into a single character, with no words on it (the words were removed on 2026-12-23 at the owner's request; the name stands next to it as the page title). The first try (two pictures side by side, `assets/ghost-dip-logo.png`) was rejected by the owner and is removed. The logo is shown at the left of the desk header, served by the worker at `/logo`.

## Colours
| Token | Hex | Used for |
|---|---|---|
| background | #050B1E | page |
| surface | #0A1430 | every card |
| border | #1C2850 | 1px card borders |
| text | #F4F7FF | balance, numbers |
| muted | #93A4D1 | labels, captions |
| accent | #4C8DFF, #9BB8FF | the name in the title, bars, captions |
| success | #2DE0A5 | running, passed, profit |
| danger | #FF4D73 | stop, loss, live pill |
| purple | #B49CFF | run button, bar fill, analyst name |
| amber | #FFC857 | risk card name |
| track | #1A2650 | bars and buttons |

## Type
system-ui for text; the device's own monospace for captions, tags and detail lines, as in the reference. Numbers use tabular figures. Caption 11px uppercase, body 13-14px, card title 15px, desk title 32px (23px on a phone), balance 40px (36px).

## Spacing and shape
12px between cards and 16px inside them (10 and 14 on a phone). Card radius 14px, buttons and fields 10px, tags 7px. 1px borders, no shadows, no gradients behind text. Every button and field is 44px tall. `tests/phonebrowser.check.mjs` measures this at 360, 390, 820 and 1280px: nothing sticks out of its card and the wide cards share one right edge.

## Layout (changed on 2026-12-21 at the owner's request: wallet first, like a wallet app for a trading bot)
1. Top line: caption on the left (not on a phone), the mode pill and the "Show paper desk details" button.
2. Header: logo, round run button, title "Ghost Dip Desk", running time, coin pill; on the right the balance with its line (in bot mode the bot wallet's USDC balance over time). On a phone the balance is under the title. The value graph comes next, then two cards side by side: **Bot status** (mode, proof, audit, books) and **Account** (wallet sign-in, AI key, trading mode and its risk tick). Under them **Paper books**: one row per book (trades, wins, profit after fees and AI cost, worst drop), for the owner only.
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
