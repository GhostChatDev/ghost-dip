# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
Mobile and desktop layout aligns every card and text cleanly with zero clipping or overflow; all desk buttons work with clear feedback; Total Wallet Portfolio graph shows real value history with live motion; feed, runtime, and one paper cycle verified; all existing and new tests pass in sandbox and 

## Done
- Inspect deskpage.mjs CSS/HTML/JS and run existing desk tests
- 900px and below: body.details main one column, start button stays 60x60
- Card statuses from real state (stopped, feed down, no position) and FEED card with last message age
- Paper balance graph always shown with empty state
- Remove OWNER_WALLET and worker texts from the public page
- Keep one stop only (8%) and document it
- Run desk tests, commit, check_ci, show the diff (no merge)

## Left
- (none)

## Decisions
- Keep paper mode as the safe default and preserve all existing server-side safety gates (TRADING_MODE=live, owner wallet sign-in, daily loss limit, kill switch,
- Keep wallet-first layout while fixing the broken mobile grid so cards stack cleanly in 1 column on phones and align evenly on desktop/tablet
- Show the Total Wallet Portfolio graph right in the main wallet view using real paper equity history (and real bot wallet portfolio history when signed in as own
- Update DESIGN.md to document the new portfolio graph and live motion since you asked for both

## Files touched
- VERCEL.md
- api/index.mjs
- desk.mjs
- deskpage.mjs
- ghost-scratch/hostile-2.test.mjs
- ghost-scratch/hostile-3.test.mjs
- strategy.mjs
- tests/deskfix.test.mjs
- tests/deskviewer.test.mjs
- tests/vercel-review.test.mjs
- tests/vercel.test.mjs
- vercel.json
