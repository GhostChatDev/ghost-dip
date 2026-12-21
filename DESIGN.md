# Design: Ghost Pump paper desk

The reference is `design/reference.jpg` (the "AI Trading Desk" screenshot the owner sent). The desk is built to match it.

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

## Layout (same order as the reference)
1. Top line: caption in the middle, "PAPER MODE · SIMULATION" pill on the right.
2. Header: round run button, title, running time, red pill with the traded coin, subtitle; on the right the balance, a small line, "N trades · W W · L L".
3. Left column: six service cards (FEED, SCANNER, ANALYST, RISK, EXECUTION, LEDGER), each with an icon, name, status pill and three lines.
4. Right: LIVE FLOW panel with the coin tab and six step circles; QUANT SIGNALS bars; AI ANALYST ring; EXECUTION + RISK position card with the price line; STATS bars; session log.
5. Scanned coins are hidden behind a "Show scanned coins" button.

## Rules
- Only the coin the bot trades (open position, else the last trade) is shown by default.
- Every number is real data from the worker. Nothing is made up. A missing value shows "-".
- Icons are inline SVG. No emoji.
