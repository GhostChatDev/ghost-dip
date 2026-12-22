# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
the live Vercel site is opened and what it shows is listed; the desk cleanup is committed on the branch and its checks pass; live trading stays off by default with the gate locked; paper and real balances are separate and labelled; the person is told what is left (merge, redeploy, live trading needs

## Done
- List what is broken on the live Vercel site and why
- deskpage.mjs: clean up the desk (visitor view, honest AI line, wallet first)
- Run the desk tests in the sandbox, commit, run the checks and look at the page

## Left
- Say plainly what live trading needs and what is left (in progress)

## Decisions
- the picture you attached is a GitHub pull request page, not a desk design, so the look follows DESIGN.md (wallet first)
- your Vercel deploy is built from the main branch, so anything on my branch stays off the live site until you merge it

## Files touched
- VERCEL.md
- api/index.mjs
- ghost-scratch/hostile-2.test.mjs
- ghost-scratch/hostile-3.test.mjs
- tests/deskviewer.test.mjs
- tests/vercel-review.test.mjs
- tests/vercel.test.mjs
- vercel.json
