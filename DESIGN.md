# Design: Ghost Pump paper desk

The look follows Ghost Chat, the owner's other app (asked on 2026-12-23: "clean and professional design just like ghost chat"): warm paper colours, one teal accent, the phone's own letters, round cards, pill buttons. Before that it followed `design/reference.jpg` (dark navy); that picture is kept for the record only.

## Name and logo
The app is **Ghost Dip**. Its logo is `assets/ghost-dip-fused.jpg`: one figure that fuses the whale and the ghost into a single character, with no words on it (the words were removed on 2026-12-23 at the owner's request; the name stands next to it as the page title). The first try (two pictures side by side, `assets/ghost-dip-logo.png`) was rejected by the owner and is removed. The logo is shown at the left of the desk header, served by the worker at `/logo`.

## Colours
Light or dark follows the setting of the phone or computer. There is no switch on the page.

| Token | Light | Dark | Used for |
|---|---|---|---|
| bg | #FCF9F2 | #212524 | page, fields |
| card | #FFFEFB | #2A2926 | every card |
| sunk | #F5F0E3 | #1A1D1C | status line, range buttons |
| on | #FFFEFB | #3D3C38 | the chosen range |
| line, line2 | ink at 13%, 22% | white at 10%, 18% | card borders, button and field borders |
| text | #1F1E1D | #F2F0EA | titles, numbers |
| muted | #56544E | #B0AEA6 | labels, detail lines |
| accent | #18747B | #4DB3BA | main button, run button, icons, bars, ring, links |
| ok | #2D7A4D | #5CB582 | running, passed, profit |
| bad | #B3382C | #EE8576 | stop, loss, real-money pill, kill switch |

One accent only; green and red are kept for "good" and "bad". Every word has a contrast of 4.5 to 1 or more in both. The script still names line colours by their old hex values (tests hold them); the CSS gives each one its light and dark shade.

## Type
The device's own letters (San Francisco on an iPhone or Mac, Inter or the system font elsewhere); nothing is downloaded. Sentence case, no monospace, no capitals for titles. Desk title 28px (22px on a phone), balance 40px (36px), card title 17px with a 13px line under it, body 14-15px, small print 13px. Numbers use tabular figures.

**Every text field has 16px letters.** Under that an iPhone zooms the page in when the field is tapped and stays zoomed in. Two-finger zoom always stays possible: never add `user-scalable=no` or `maximum-scale`.

## Spacing and shape
16px between cards and 20px inside them (12 and 16 on a phone). Card radius 20px, fields 12px, buttons and tags fully round. 1px borders and one very soft shadow. Every button and field is 44px tall.

## Alignment
In every card the title, the text, the table and the graph start on the same line, and the logo and the status line start there too. Numbers in a table end on the same line. Log lines have the kind of event in a column of its own. Only the score ring and the footer are centred.

Two browser checks hold all this: `tests/phonebrowser.check.mjs` (nothing sticks out, 44px, one right edge) and `tests/lookbrowser.check.mjs` (field size, alignment, contrast in light and dark, 320px and 200% zoom).

## Layout (changed on 2026-12-21 at the owner's request: wallet first, like a wallet app for a trading bot)
1. Top line: a short label on the left (not on a phone), the mode pill and the "Show paper desk details" button.
2. Header: logo, round run button, title "Ghost Dip Desk", running time, coin pill; on the right the balance with its line (in bot mode the bot wallet's USDC balance over time). On a phone the balance is under the title. The value graph comes next, then two cards side by side: **Bot status** (mode, proof, audit, books) and **Account** (wallet sign-in, AI key, trading mode and its risk tick). Under them **Paper books**: one row per book (trades, wins, profit after fees and AI cost, worst drop), for the owner only.
   **Sign in with wallet**: Safari and Chrome on a phone hold no wallet, so there the button shows two links, Open in Phantom and Open in Solflare. They open the desk inside the wallet app, where the same button signs in. The links hold the site's address only, never the key of the private link. With several wallets in one browser, a tap after a refusal asks the next one. `tests/signinbrowser.check.mjs` holds this.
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
