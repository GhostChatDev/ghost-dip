# Run Ghost Dip Desk on Render

The desk is `node runner.mjs --desk`. Render keeps it running all the time.

1. In the Render dashboard choose **New > Blueprint** and pick this repository. Render reads `render.yaml`.
2. Set the secrets **only in the Render dashboard**, never in the repository. Start with `GHOST_ADMIN_KEY` (24 characters or more). The other names are listed in `render.yaml`.
3. Deploy. `/health` answers `ok`, and the desk is at `/`.

The AI in plain words:
- The AI is switched on by the server settings (`GHOST_AI=on` in `render.yaml`). It is paper money only: `TRADING_MODE=paper`.
- The AI answers only when its key is set in the Render dashboard (`OPENROUTER_API_KEY`). With no key, a failed call or a charge the provider did not report, the bot makes no buy and the desk card says why.
- The daily AI limit is `AI_DAILY_USD`, $0.50 by default. It is read at every start, so a change in Render works after a restart. The spend resets every day (UTC), and today's spend shows on the desk.

Good to know:
- The blueprint uses a paid instance, because the disk at `/data` needs one. The disk keeps the paper book and the value history after restarts.
- It is paper only unless you set the real-money settings yourself. See `RISKS.md`.
- The github.io home page is the simple page with one button to the Desk (`desk-link.html` in this repository). The old launch terminal is at `/launch.html` there, and the investor terminal and the pump bot are at `/terminal.html` and `/pumpbot.html`. `.github/workflows/pages.yml` publishes them; the repository's own `index.html` is not published.
