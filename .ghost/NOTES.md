# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
the Vercel wrapper is committed and its tests and the repository checks pass; VERCEL.md gives the deploy steps and says what a function host cannot do; the deploy itself is the person's own Vercel login, and I give the exact steps

## Done
- hostile-2: fix deskPath so a question mark inside a query value reaches the desk whole
- Run hostile-1, hostile-3, hostile-4 and hostile-5 and fix whatever fails
- Commit the fix and run the repository checks
- Check the live GitHub Pages site and give the link

## Left
- (none)

## Decisions
- "Daily report" means a per-UTC-day summary printed from the saved paper journal, not an emailed or saved file
- First version is a command you run (node paper-report.mjs), not a new desk panel, so it does not collide with PR #35's desk rewrite
- I do not merge PR #35; you do that
- Paper only: the report never reads bot or real-money rows and never uses the network

## Files touched
- VERCEL.md
- api/index.mjs
- ghost-scratch/hostile-2.test.mjs
- ghost-scratch/hostile-3.test.mjs
- tests/vercel-review.test.mjs
- tests/vercel.test.mjs
- vercel.json
