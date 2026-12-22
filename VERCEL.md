# Run the desk on Vercel (free host)

Vercel runs `api/index.mjs` as a function. That function starts the real worker (`node runner.mjs --desk`) and passes every
request to its desk, so the site and the addresses are the same as the local desk.

## What Vercel cannot give

- **The bot does not run by itself.** A function runs only while a request keeps it awake. When nobody has opened the site for
  a few minutes, the worker stops. No paper closes are made in between. This is a live view, not a running bot.
- **Nothing is saved between cold starts.** The state file lives in the instance's own temp folder and is gone when the
  instance is recycled. Paper closes, the day counter and the journal start over.
- **Two instances never share state.** Each keeps its own lock and its own file, so two visitors can see two different books.

For a bot that must keep running and keep its record, use the always-on host: `render.yaml` (paid, with a disk).

## Deploy (in your own Vercel account)

1. Open https://vercel.com/new and import `GhostChatDev/ghost-dip`. Framework Preset: **Other**. No build command, no install.
2. Before the first deploy, add the environment variables (Settings → Environment Variables). Type the values yourself; never
   put them in the repository or in chat.

   | Name | Value |
   |---|---|
   | `GHOST_ADMIN_KEY` | a secret of 24+ characters (make one with `openssl rand -hex 32`). Needed to start and stop |
   | `PAPER_USD` | `55` (the paper balance a fresh start gets) |
   | `TRADING_MODE` | `paper` |
   | `OWNER_WALLET` | your PUBLIC Solana address; only that wallet can sign in and switch to real. Leave empty for paper only |
   | `OPENROUTER_API_KEY` | optional; leave empty for rules-only paper |
   | `GHOST_AI` | `off` |
   | `GHOST_AUTOSTART` | `off` (a function is not a long-running server) |

   Leave `PUMPPORTAL_API_KEY`, `WALLET_ADDRESS`, `BOT_WALLET_SECRET`, `JUPITER_API_KEY` and `BOT_MIN_CLOSES` unset: with them
   unset the site stays paper only.
3. Deploy. The site opens at the address Vercel shows. To start or stop the paper loop, open it with `#<GHOST_ADMIN_KEY>` at
   the end. A visitor without that secret sees the paper numbers only and cannot start or stop.
4. Open `/health` on the site: it must answer `ok`.

## Real money

Do not set `TRADING_MODE=live` or the wallet secrets on Vercel. The worker stops when the function sleeps, so a real position
could be left without its exit loop. Real trading belongs on the always-on host; read `RISKS.md` first.
