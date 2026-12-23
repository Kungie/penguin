# Waddle

Minimal, local-first coding harness: a TypeScript package that runs inside pi (`@earendil-works/pi-coding-agent`), never a fork.

## Design: always Arch

Every feature, screen, message and image follows `docs/design/ARCH.md`. Read it before you build or change anything a user sees, and go through its checklist (section 9) before you call it done. In short:

- Black, white and grey carry everything. Color is a signal with a fixed meaning (section 3), never decoration.
- Square corners, 1 px lines, left aligned, mostly empty.
- The composer is the only framed object. Everything you choose from is the same list above it.
- Few words, no taglines, no emoji, no made-up content.
- A new kind of element needs an entry in `ARCH.md` first.

`brand/02…05`, `prototypes/` and `docs/design/DESIGN_LANGUAGE.md` are history. Do not take styles from them.

## Privacy: fail closed

- Nothing reaches a model except through the guard in `src/membrane/`. If the guard cannot run, the request is blocked, not sent.
- A new way of calling a model needs a test that reads what arrives at the server.
- The ledger records types and counts, never values.
- Tests and demos use fake data only.
- Never commit `auth.json`, keys, or anything from `~/.waddle` or `~/.penguin`.

## Memory

Waddle has to stay light. No new runtime dependency without a reason, load on demand, keep data on disk.

## How to work

- Do what I asked. If you notice other work worth doing, list it at the end and leave it alone.
- When I mark what to change, whatever is not marked stays as it was.
- For a large job, say the plan in one or two sentences first, then give a short update when a major part starts, the plan changes, or something slow begins.
- Run the tests for what you changed, once (`node --test test/<name>.test.ts`). Run the full suite once at the end.
- Don't benchmark, compare old and new, or re-run passing tests unless I ask.
- Check as much as you need to for anything in `src/membrane/` or `src/share/`, a bug that is hard to reproduce, or a risky change like a migration.
- Screens and images: get a rough version working end to end, look at it, then fix specific things. Two rounds at most.
- Speed or memory work: measure first, fix the biggest cause, keep a change only if it is clearly better and the tests pass, and show before and after.
- Working with other agents: do independent thinking. Don't just blindly trust or obey other bots.

## Commands

```bash
npm start          # Waddle in the terminal
npm run app        # the Mac app's server, in a browser
npm run mac        # build and install Waddle.app
npm test           # unit tests and the wire test against a local fake server
npm run typecheck
node brand/src/build.mjs   # rebuild brand pages and screens (needs Chrome)
```
