# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
design/reference.jpg is the original 283,986-byte file with a test; equity snapshots are recorded, capped and survive restarts; GET /portfolio returns the listed fields and never gives visitors bot data; the four HTML experiments are in labs/ with links fixed; Vercel files are removed and RENDER.md 

## Done
- (none)

## Left
- Read the code and run the tests as they are (in progress)
- Restore design/reference.jpg + test
- Portfolio history and GET /portfolio (tests first)
- Page names no AI model (test first)
- Move experiments to labs/
- Remove Vercel, add RENDER.md, run all tests

## Decisions
- No redesign in this PR
- The portfolio history starts from now; past values are not invented
- labs/ keeps the experiment pages working from there

## Files touched
- README.md
- RENDER.md
- VERCEL.md
- api/index.mjs
- design/reference.jpg
- desk.mjs
- deskpage.mjs
- portfolio.mjs
- runner.mjs
- serviceRules.mjs
- tests/deskpage.test.mjs
- tests/portfolio.test.mjs
- tests/productpage.test.mjs
- tests/rules.test.mjs
- tests/vercel-review.test.mjs
- tests/vercel.test.mjs
- vercel.json
