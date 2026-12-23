# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
the terminal loads with no uncaught error inside the check's frame; Web dashboard checks passes on the new commit

## Done
- (none)

## Left
- Find where the terminal changes the URL and why it throws in a frame (in progress)
- Guard the URL change so it never throws in a frame
- Run the browser check locally, commit, check_ci green

## Decisions
- Only this bug is fixed now; the sign-in change and Step 5 extras wait until the check is green

## Files touched
- .github/workflows/ghost-screenshots.yml
- .github/workflows/pages.yml
- .github/workflows/web.yml
- RENDER.md
- desk-link.html
- desk.mjs
- deskpage.mjs
- ghost-checks.json
- ghost-speak-web.html
- index.html
- launch.html
- package.json
- portfolio.mjs
- render.yaml
- roles.mjs
- runner.mjs
- strategy.mjs
- tests/aidaily.test.mjs
- tests/aifix.test.mjs
- tests/aireview.test.mjs
- tests/aistartup.test.mjs
- tests/deskai.test.mjs
- tests/deskphone.test.mjs
- tests/phonebrowser.check.mjs
- tests/phonebrowser.test.mjs
