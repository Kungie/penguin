# Contributing

Small pull requests that do one thing are read first. For anything large, open an issue before you write it.

## Start

Needs Node 24 (22.19 is the oldest that works). The Mac app also needs the Xcode command line tools.

```bash
npm install --ignore-scripts
npm run app        # Waddle in a browser, without the Mac window
npm start          # in the terminal
npm test
npm run typecheck
```

Set `WADDLE_HOME` to an empty folder while you try things, so that your own sessions and accounts stay out of it.

## Pull requests

Work on a branch of your fork and open the pull request against `main`. These checks run on every one:

| Check | What it does | |
|---|---|---|
| Linux | types and all tests | must pass |
| Mac | types, all tests with the Mac-only ones, builds Waddle.app | must pass |
| Windows | types and all tests; what is not ported yet is shown as `todo` | must pass |

When GitHub has no Mac free, the Mac check is dropped after a quarter of an hour and starts again by itself, up to three times.

A change that fixes something brings a test that fails without it. Do not switch off, loosen or skip a test to get a pass. If a test is wrong, say why in the pull request.

## What has to stay true

- **Privacy fails closed.** Nothing reaches a model except through the guard in `src/membrane/`. If the guard cannot run, the request is blocked. A new way of calling a model needs a test that reads what arrives at the server, like those in `test/wire.test.ts`.
- **The ledger keeps types and counts, never values.**
- **Fake data only** in tests, pictures and examples. Never commit `auth.json`, keys or anything from `~/.waddle`.
- **It stays light.** A new runtime dependency needs a reason in the pull request.
- **One design.** Everything a person sees follows [`docs/design/ARCH.md`](docs/design/ARCH.md).
- **Eleven languages.** A new text in the window is written in English and added to every file in `src/app/web/lang/`. `test/lang.test.ts` finds what is missing.
- **pi is not forked.** Waddle runs inside it.

## The Windows port

The app is two parts. A Node server, `src/app/`, does the work and serves the window's pages from `src/app/web/`. A small native shell shows them: on the Mac that is `mac/Waddle.swift`. A port is a second shell in `win/`, next to `mac/`, on the same server and the same pages.

**The shell**

1. Starts `bin/waddle-app.mjs` with `WADDLE_APP=1` and reads the line `waddle <address>` from its output. The address carries the key of the window: open it, do not log it.
2. Ends the server by closing its input, and waits for it.
3. Answers what the page asks for. `native()` in `src/app/web/kit.js` sends it, `userContentController` in `mac/Waddle.swift` shows every message and its answer: `drag`, `zoom`, `theme`, `copy`, `log`, `restart`, `busy`, `sound`, `attention`, `folder`, `pick`, `dictate` and `web`, the browser panel.
4. Takes messages only from its own page, at the address of the server. Pages in the browser panel must never reach it.

**Parts of the server that only know the Mac or Unix**

| Where | What it needs on Windows |
|---|---|
| `src/app/terminal.ts` | a terminal; now `script`, `stty` and `/bin/sh` |
| `src/app/papers.ts` | `trash()`, the Recycle Bin |
| `src/app/server.ts` | folder dialog, show in folder, open an address |
| `src/app/editors.ts` | find and open editors |
| `src/app/update.ts` | unpack, check the signature, put in place. Until then updates stay off |
| `src/app/main.ts` | the `PATH` of a login shell |
| `src/features/gate.ts` | a rule for network paths, `\\server\share`: opening one signs in to that server |
| `src/loose.ts` | the folder for sessions without a project |
| `src/features/phones.ts`, `mac/hand.swift` | simulators and control of apps; may stay Mac only |

**So that nothing breaks on the way**

- Leave the Mac path as it is and add the Windows one beside it, chosen by `process.platform`.
- What Windows cannot do yet is hidden or says so. It never fails silently.
- Files that hold keys or sessions are written for their owner only (`mode: 0o600`). Windows ignores that, so the port needs its own way to do it.
- Go in steps: first the tests that fail on Windows, then the shell, then the installer. One pull request each.

A test that Windows does not pass yet has `todo: later` from `test/windows.ts`. It runs and says what is missing, without failing the check. Take the mark away when the test passes, and do not put it on one that passes today. The port is done when no mark is left.

## Security

Do not open an issue for a hole. Use [Report a vulnerability](https://github.com/Kungie/waddle/security/advisories/new).

## License

What you contribute is under the [Apache 2.0](LICENSE) license, like the rest.
