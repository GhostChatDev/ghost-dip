# Run Ghost Dip Desk on Render

The desk is `node runner.mjs --desk`. Render keeps it running all the time.

1. In the Render dashboard choose **New > Blueprint** and pick this repository. Render reads `render.yaml`.
2. Set the secrets **only in the Render dashboard**, never in the repository. Start with `GHOST_ADMIN_KEY` (24 characters or more). The other names are listed in `render.yaml`.
3. Deploy. `/health` answers `ok`, and the desk is at `/`.

## The GitHub Pages home page

`.github/workflows/pages.yml` publishes these files:

| On the site | Comes from |
|---|---|
| `index.html` (the home page: one button to the Desk) | `desk-link.html` |
| `launch.html` (the old launch terminal) | `index.html` |
| `terminal.html`, `pumpbot.html` | `terminal.html`, `pumpbot.html` |
| `assets/ghost-dip-fused.jpg` | the same file |

- The home page is the simple page `desk-link.html`, with one button to the hosted Desk: https://ghost-dip-desk.onrender.com
- The launch terminal stays `index.html` in the repository. On the site it is `launch.html`, so links to the old launch terminal on the published `terminal.html` and `pumpbot.html` open `launch.html`.

Good to know:
- The blueprint uses a paid instance, because the disk at `/data` needs one. The disk keeps the paper book and the value history after restarts.
- It is paper only unless you set the real-money settings yourself. See `RISKS.md`.
