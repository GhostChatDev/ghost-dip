# Task notes

Written by Ghost Code from the task's records after each save.

## Goal
In hosted mode the server listens on 0.0.0.0 and anyone can load the desk and its status; start and stop work only with the admin key; the default local mode is unchanged (existing tests pass); a Dockerfile and render.yaml start `node runner.mjs --desk` on a server; checks pass

## Done
- desk.mjs + deskpage.mjs: hosted mode (public watch, admin key for start/stop)
- runner.mjs: GHOST_HOSTED, data folder, GHOST_AI=on
- Dockerfile + render.yaml + docs
- tests/hosted.test.mjs, commit, check_ci

## Left
- (none)

## Decisions
- AI on the server is switched on with GHOST_AI=on, with the same $0.10 cap and key checks as `ai on`.
- Host: Render (a Docker server with a disk, about $7+/month on your own account). I can't sign up or pay for you.
- Paper only. Real money stays off, same as now.
- Public visitors can watch but can't press Start/Stop. You control it with a secret admin key.

## Files touched
- Dockerfile
- desk.mjs
- deskpage.mjs
- engine.mjs
- plan.md
- render.yaml
- replay.mjs
- runner.mjs
- strategy.mjs
- tests/books.test.mjs
- tests/fills.test.mjs
- tests/hosted.test.mjs
- tests/hostedlock.test.mjs
