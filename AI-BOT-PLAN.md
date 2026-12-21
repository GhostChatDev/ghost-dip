# Ghost Pump AI bot: the plan (written 2026-12-21)

A plan only. No code changed. Paper first; real orders stay switched off.

```text
NAME: Ghost Pump AI            SIZE: medium (10 steps)
PROMISE: one person can run a Solana pump-coin bot where rules pick coins, Grok researches
         and judges them, DeepSeek does the last check, and code places the order,
         without trusting an AI with the wallet.
RUNS ON: your Mac or one private server (Node 22). Later: nothing else.
CAREFUL LANE: money, keys, a wallet. Every live step stops and asks first.
```

## 1. The honest part about "$10k in one month"

- It is a wish, not a plan. Nothing I read on the web or in this repo shows a bot that does this reliably.
- The maths: from the $55 paper balance to $10,000 is 182 times. Over 30 days that is about **19% every day, with no losing day**. From $1,000 it is still about 8% every day.
- Today the live code allows one buy of 0.005 SOL per day (`wallet.mjs` line 2 and 29). That cannot reach $10k. Raising it before the bot proves itself is how the money gets lost.
- The bot's own rule stays: **live unlocks after 200 paper closes AND a net profit after fees and AI cost** (`plan.md` line 9).
- What I recommend we aim for instead: **month 1 = a bot that is proven on paper and has made its first small real trades.** Then the stake grows on a ladder (section 7), only while the numbers stay positive.

## 2. What the repo has today (read, not guessed)

| Piece | File | State |
|---|---|---|
| Live trades of pump coins, free | `net.mjs`, `pumplogs.mjs` | Built. Not proven on the real feed yet (`plan.md` line 44) |
| Entry and exit rules | `strategy.mjs`, `engine.mjs` | Built: $8k-15k cap in, $35k / -12% / 10 min out |
| Paper book with fees and slippage | `strategy.mjs` | Built |
| Record and replay | `replay.mjs` | Built |
| One AI veto through OpenRouter | `strategy.mjs` line 46 | Built, $0.10 total allowance |
| Real orders (PumpPortal Lightning) | `wallet.mjs` | Built, off. Needs `TRADING_MODE=live` and typing `live` |
| Desk (private dashboard) | `desk.mjs` | Built |

So most of the machine exists. What is missing is the three AI roles, honest fills, rug checks and proof.

## 3. The models (checked 2026-12-21)

| Role | Model | What I found | Source |
|---|---|---|---|
| Research | Grok `grok-4.7` with the `x_search` tool | Searches X posts live. Costs **$5 per 1,000 posts fetched** plus tokens. The reply reports `x_posts_fetched`, so real cost can be recorded | https://docs.grok.com/developers/tools/x-search |
| Decision | Grok `grok-4.7` | Same key, no search tool, answers in JSON | same |
| Last check | DeepSeek `deepseek/deepseek-v4.1-flash-1214` on OpenRouter | $0.032 per 1M input, $0.35 per 1M output tokens | https://openrouter.ai/api/v1/models |

- **ASSUMED:** "DeepSeek V4 Pro Flash 1214" means **V4.1 Flash 1214**. I found no model with "Pro" and "Flash 1214" together. V4 Pro is a different, older model (0813). The repo already points at V4.1 Flash 1214 (`plan.md` line 105).
- Not checked: Grok's token price, and whether Grok's X search works through OpenRouter. The plan uses a Grok key directly (`XAI_API_KEY`), because the X search tool is documented there.

## 4. Who does what (my recommendation, a little different from what you asked)

You asked for DeepSeek to execute. I recommend **no model ever places, sizes or signs an order.** Code does. Reason: a model can be wrong, slow or tricked by text inside a coin's name or posts. The best public bot I read works the same way ("The LLM never trades").

```text
feed -> RULES pass? -> DeepSeek quick check (cheap, every candidate, 2 s limit)
     -> Grok research (X search, only the shortlist) -> Grok decision (buy / skip + reason)
     -> RULES re-check with a fresh price -> CODE places the order -> CODE runs the exits
```

- An AI can only say **skip** or **ok**. It never picks the size, the price or the wallet.
- No answer, a late answer or broken JSON = **skip**.
- Exits never wait for an AI. Stop loss, time stop and take profit stay pure code.
- Coin names and post text are untrusted. The prompt tells the model to treat them as data.

## 5. Code on GitHub: what to learn from, what to reuse

| Source | Use it for | Take the code? |
|---|---|---|
| https://github.com/hixam001/trading-bot | The design: staged rules, then LLM veto; live code in its own folder; kill switch; daily loss breaker; idempotency ledger | **Learn only.** Python, and I did not see a licence |
| https://github.com/affaan-m/stoictradingAI | The loop: ingest, filter, ask LLM, swap on Jupiter, publish reason | **Learn only.** Archived, its README says do not run with real funds |
| https://developers.jup.ag/docs/swap (Jupiter Swap API v2) | Honest quotes: `GET /swap/v2/order` gives a real quote with no key (0.5 requests a second). Later `/execute` for coins that left the pump curve. Fee 0 to 10 bps | **Use the API.** Quotes now, orders later |
| https://github.com/ARBProtocol/solana-jupiter-bot, https://github.com/nakul91/solana-trading-bot, https://github.com/eduardowandall/traderbot | Found in search only, **not read** | No |

We keep this repo's style: plain Node 22, no packages, `.mjs` files, `node --test`.

## 6. The steps (riskiest first, something runs after each)

| # | Step | Done when | Size | Risk | Lane |
|---|---|---|---|---|---|
| 1 | Prove the feed on your Mac | `node feed-check.mjs` prints a verdict line with trades stored above 0 | S | high | normal |
| 2 | `brains.mjs`: one place for all AI calls, with real cost and a cap | Tests with a fake API: broken JSON gives skip; a 2 s timeout gives skip; real cost from the reply is added; a call over the cap is refused | S | med | careful (spends money when on) |
| 3 | DeepSeek quick check wired in | Paper desk shows "AI check: ok / skip + reason" per candidate; with no key the bot runs rules only | S | low | careful |
| 4 | Grok research with X search | For one mint, a test with a fake API gets a JSON report (age of account, number of posts, scam words, links) and the cost counts `x_posts_fetched` | M | med | careful |
| 5 | Grok decision | A buy needs rules pass AND Grok "ok"; every trade in the journal shows the reason; test: Grok "ok" on a coin that fails the rules still does not buy | S | med | careful |
| 6 | Record AI answers on the tape | Replay uses the recorded answers and calls no AI; test P1 still shows replay equals live paper | S | med | normal |
| 7 | Honest fills and a sell check | Before a paper buy, a Jupiter or curve quote for the buy AND the sell back; no sell quote = no buy; paper fill uses the quoted price | M | high | normal |
| 8 | Two paper books on the same data: rules only vs rules + AI | Desk and replay print both books side by side: closes, wins, net after fees and AI cost | M | med | normal |
| 9 | Run paper until 200 closes | `paperCloses` at 200 or more and `paperNetAfterFeesAndAI` above 0, for the AI book | wait | high | normal |
| 10 | First real trades, tiny | You read `RISKS.md`, set the keys on the server, type `live`. One 0.005 SOL trade settles and matches the wallet | S | high | **careful: stop and ask** |

NOT IN VERSION 1: copy trading, many positions at once, Telegram alerts, Jupiter real orders, a phone app, any coin outside pump.fun.
CUT FIRST IF LATE: step 8 side-by-side view (replay can do it), then Grok image and video reading.

## 7. The stake ladder (after step 10, each rung needs your yes)

| Rung | Stake per trade | Move up when |
|---|---|---|
| 1 | 0.005 SOL | 30 real closes, net positive after fees and AI cost |
| 2 | 0.02 SOL | 50 more closes, net positive, worst day inside the daily loss limit |
| 3 | 0.05 SOL | the same again |

One losing rung = go back down one. The daily loss limit and the kill switch stay on at every rung.

## 8. Top risks

| Risk | How likely | How bad | Early sign | Plan |
|---|---|---|---|---|
| The rules have no edge, with or without AI | high | total | Paper net stays below 0 after 100 closes | Stop. Change rules in replay, not with real money |
| AI cost eats the profit (X search is $5 per 1,000 posts) | high | medium | AI cost per close above profit per close | Research only the shortlist, at most 20 posts a coin, cap per day |
| The AI is too slow for a coin that moves in seconds | high | medium | Price moved past the entry band before the answer | 2 s limit on the quick check; re-check the price before the order |
| Rug pull or honeypot | high | total on that trade | No sell quote, creator sold, one wallet holds most | Step 7 sell check; small stake |
| Free feed drops or is blind | medium | medium | Desk says FEED DOWN or FEED BLIND | Already handled: no buys, exits keep running |
| Server key stolen | low | total | Balance moves without a journal line | A separate small wallet, never the main one |

## 9. What I need from you

1. **Step 1:** on your Mac run `node feed-check.mjs` and paste the verdict line.
2. **A money choice:** how much may the AI spend per day in paper mode? Today the cap is $0.10 in total, which is about 20 X posts. ASSUMED until you say: **$1 a day**.
3. A Grok API key and an OpenRouter key, set on your own machine only. Never paste them in chat.
4. Your real starting amount for live, so the ladder is honest.

## 10. The first prompt (step 2, paste into Ghost Code on this repo)

```text
STEP 2 of 10: one place for all AI calls.
GOAL: add brains.mjs with one function, ask(role, input, deps), for the roles "check" (DeepSeek),
"research" and "decide" (Grok). It returns {ok, verdict, reason, costUsd} and never throws.
CONTEXT: Node 22, no packages, .mjs files, tests with node --test in tests/. strategy.mjs line 46
already calls OpenRouter and gate() in runner.mjs holds the AI allowance: read both and copy
their style. Models: check = deepseek/deepseek-v4.1-flash-1214 through OpenRouter
(OPENROUTER_API_KEY). research and decide = grok-4.7 with XAI_API_KEY; read
https://docs.grok.com/developers/tools/x-search for the address and the usage fields first.
DO: tests first, in a NEW file tests/brains.test.mjs, with a fake fetch. No real key, no network.
DONE WHEN: tests with a fake API show: broken JSON gives skip; a 2 s timeout gives skip; real cost
from the reply is added; a call over the cap is refused.
LIMITS: touch only brains.mjs, tests/brains.test.mjs, .env.example (add XAI_API_KEY= empty) and
plan.md (5 lines at most). Do not wire it into runner.mjs or strategy.mjs yet. Do not change
wallet.mjs, any limit, or any existing test. An AI answer can only be "ok" or "skip".
CAREFUL LANE: this code spends money when a key is set. Tell me your plan in 5 lines and wait for
my yes before changing anything. Never print a key.
IF STUCK: stop and say what blocked you. No stand-ins, no guessed prices.
REPORT: what changed, what passed with the real numbers, what was not checked.
```

The other prompts, by name: 3 DeepSeek quick check, 4 Grok research, 5 Grok decision, 6 AI answers on the tape, 7 honest fills and sell check, 8 two paper books, 10 first real trade.

This is not financial advice. You can lose all the money you put in.
