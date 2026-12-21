# Penguin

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
- Never commit `auth.json`, keys, or anything from `~/.penguin`.

## Memory

Penguin has to stay light. No new runtime dependency without a reason, load on demand, keep data on disk.

## Commands

```bash
npm start          # Penguin in the terminal
npm run app        # the Mac app's server, in a browser
npm run mac        # build and install Penguin.app
npm test           # unit tests and the wire test against a local fake server
npm run typecheck
node brand/src/build.mjs   # rebuild brand pages and screens (needs Chrome)
```
