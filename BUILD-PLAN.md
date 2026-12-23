# BUILD-PLAN.md — finish Ghost Dip as one working product

Written 2026-12-22 after checking the repo, running the desk, and running its tests.
Goal: one finished product — the Ghost Dip Desk (`runner.mjs --desk`, page `deskpage.mjs`, API `desk.mjs`) — always on, wallet-first, every button real, every number from the worker. Paper by default. Real USDC stays off until the owner turns it on.

## What was checked (real results, not guesses)

- Desk starts on Node 22 with no install: `GHOST_HOSTED=on node runner.mjs --desk`. `/health` answered `ok`, `/` served the page, `GET /portfolio?range=1h` returned real points (start $55).
- Tests run in the sandbox: `tests/desk`, `deskpage`, `deskpage2`, `portfolio`, `botprivacy`, `productpage` — 20 pass, 0 fail. `tests/botmode`, `mode` — 0 fail.
- All four GitHub checks on main are green (last run 2026-12-22).
- The live feed could NOT be checked here: the sandbox has no internet to PumpPortal/Solana. The desk correctly said "Feed down: no new buys. Exits keep running." First live proof must happen on the always-on server.

## What already works (keep, do not rebuild)

- Paper engine, one decision path (`engine.mjs` `decide()`/`exitFromTrade()`), record + replay backtester, paper report.
- Equity history recorded, capped, survives restarts (`portfolio.mjs`); `GET /portfolio` with ranges, thinning, stats, owner-only bot fields (`desk.mjs:216-221`, privacy test passes).
- Owner wallet sign-in, admin key, kill switch, risk tick, real-money limits in server code, bot receipts on chain.
- Wallet-first page per DESIGN.md, balance motion, no AI model names on the page, Render blueprint (`render.yaml`) + `RENDER.md`.

## The gaps between today and "finished" (found in the code)

1. **The portfolio graph is not wired.** The server records equity and serves `/portfolio`, but the page's graph (`deskpage.mjs:84,159-169`, `#pfchart`/`#pfline`) still draws closed-trade SOL receipts, not the equity history. No range buttons (1h/1d/1w/1m/all), no empty state in the default wallet view. This is the owner's main ask ("graph total portfolio of wallet") and it is half built: data yes, picture no.
2. **Two stops.** `strategy.mjs:10` keeps `stopPct:12` as a backstop next to the real `stopLossPct:8` (`strategy.mjs:132`). The owner asked for one stop. Keep 8%, drop the 12% fallback (replay rules keep accepting old tapes; old journals are never rewritten).
3. **FEED card has no age.** The page shows STREAM/DOWN text only; there is no `ageSec` from the worker (PR #39 review found the same). Freshness rule (5 s) exists in the engine but the person can't see the age.
4. **Mobile layout not proven fixed.** PR #39 (misaligned cards, one-column `body.details main` at ≤900px) is still open and unmerged. Its branch and main have diverged; the desk page changed since.
5. **Bot Start hole.** A Start sent with the shared admin link while the bot is on reaches the runner and gets 200 (runner refuses via `canStart`, `botmode.mjs`); the desk should refuse it with 403 (`plan.md` "Not built yet").
6. **Four experiment pages still at the root.** `index.html`, `terminal.html`, `pumpbot.html`, `ghost-speak-web.html` belong in `labs/`. Deferred from PR #41 because their links live in `.github/workflows/web.yml` and `pages.yml`, which are locked. Needs the owner's tap to edit those two workflows, or the move stays deferred.
7. **Never verified live.** Feed freshness, one full paper cycle (scan → buy → exit with fee/slippage), restart persistence on a real disk, and wallet sign-in on a phone: all tested only with fakes. Real USDC path tested only against a fake Jupiter and fake chain — it stays off.

## Steps, in order (each ends with a proof)

Riskiest first: the graph and the live feed, because everything else is polish on top.

**Step 1 — Wire the wallet graph (deskpage.mjs, tests/deskgraph.test.mjs new).**
Fetch `/portfolio?range=…` on load and every refresh; draw total value over time in the header balance area (paper equity for everyone; bot wallet line for the owner session, same privacy rule). Range buttons 1h/1d/1w/1m/all. Empty state: "No history yet — points appear each minute while running." Loading and error states; a failed fetch never blanks the last good line.
Proof: new test draws from a served `/portfolio` payload; check_app + see_app at 390px and 1280px show the line, buttons work, refresh keeps it.

**Step 2 — One stop + FEED age (strategy.mjs, feed.mjs/desk.mjs snapshot, deskpage.mjs, new tests).**
Remove the 12% fallback so 8% is the only stop; test that a trade 9% under entry exits. Add `feed.ageSec` (seconds since last stream message) to the status snapshot and print it on the FEED card; DOWN when disconnected or silent >5 s.
Proof: new tests pass; existing exits/gate/safety tests still pass untouched.

**Step 3 — Mobile layout + every button (deskpage.mjs, reuse PR #39's intent).**
At ≤900px `body.details main` is one column; cards align, nothing clips at 360–430px; run button stays 60×60. Press every button in check_app: details toggle, run, paper/real, sign-in, bot switch, kill, copy addresses, ranges. Fix or hide anything dead for a visitor.
Proof: check_app passes at phone/tablet/desktop; see_app screenshots compared with design/reference.jpg.

**Step 4 — Close the bot Start hole (desk.mjs, new test). — CLOSED, owner's decision 2026-12-23:**
`tests/startowner.test.mjs` is on main (locked) and asserts that a Start with the shared admin key while the bot is on gets 200 and is refused by the runner's `canStart`. The owner was asked and chose to keep the refusal in the runner: the bot loop never starts from the shared link while the bot is on, which is the protection that matters. No desk 403 will be added; the locked test stays as it is.

**Step 5 — Deploy always-on (owner step, money).**
Render blueprint from `render.yaml`, secrets set only in the dashboard (`GHOST_ADMIN_KEY`, `OWNER_WALLET`; AI key optional). Paid instance — a disk needs one; check the current price on render.com before committing to it (not checked here). Then, on the live server: watch one full paper cycle and report feed age at buy, coins scanned/passed, one close with fee and slippage. Restart once: cash, journal and equity history must survive.
Proof: `/health` ok on the public URL, one paper close visible on the desk, history survives a restart. This step needs the owner's account and money — stop and ask before it.

**Step 6 — labs/ move (needs owner approval for two workflow files).**
Move the four experiment pages to `labs/`, fix links in `web.yml` and `pages.yml`. Those files are locked, so the commit will pause for the owner's tap. Keep every existing test passing.
Proof: all tests pass, Pages serves the labs pages at their new paths, `/` on the desk unchanged.

**Step 7 — Final pass.**
Full `node --test tests/*.test.mjs` via CI, check_app, see_app phone+desktop, re-read the whole diff, update DESIGN.md (graph + ranges) and `.ghost/NOTES.md` lessons. README points at the desk as the product.
Proof: all checks green on the last commit; every "done means" line below answered yes.

## Not now (on purpose)

- No new strategy features (books A–D, smart-wallet following, PR 2/3 upgrades). The product is the desk as designed, finished — not a bigger bot.
- No real-money testing by Ghost Code. The USDC bot code stays as is, off; a first tiny live test is the owner's decision after the paper gate, with only money they can lose (RISKS.md).
- No redesign: DESIGN.md's wallet-first look stands.

## Needs the owner (stops here and asks)

- Step 5: Render account + paid instance (money).
- Step 6: approval to edit the two locked workflow files.
- Any live trading, funding a wallet, or paid AI key: owner only, never automatic.
- PR #39 and #19: superseded or separate — say plainly which to close after Step 3 lands (closing PRs is the owner's tap).

## Done means

1. Wallet view shows a total-value graph from `/portfolio` with working range buttons and an empty state.
2. One stop (8%) in code and tests; FEED card shows the real age of the last message.
3. Every button on the desk does something real at 390px and 1280px; check_app passes, no clipping.
4. A Start while the bot is on gets 403 at the desk. — DECIDED BY THE OWNER (2026-12-23): keep the refusal in the runner, not a desk 403. The bot loop never starts from the shared admin link while the bot is on (`canStart`, tested by `tests/startowner.test.mjs`); the owner chose not to change that locked test. This item is closed as "kept as is", not left undone.
5. The desk runs always-on with state surviving a restart (owner-approved deploy), and one real paper cycle was observed and reported.
6. All tests and GitHub checks pass on the final commit; nothing real-money was switched on.
