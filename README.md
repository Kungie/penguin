# penguin

Minimal, local-first coding harness built on [pi](https://github.com/earendil-works/pi).
Personal data in prompts is replaced by stand-ins before it reaches a cloud model, and put back on your machine.

```bash
npm install --ignore-scripts
npm test
npm run mac      # builds Penguin.app into ~/Applications
npm start        # or in the terminal
```

The app needs Node 22.19 or newer on the machine and the Xcode command line tools to build.

## Mac app

Sessions on the left, the conversation in the middle, one utility on the right: an overview you put together, context, changes, browser, GitHub, notes, usage, people and agents, this machine, ledger.

- Five agents, named after penguin species: Emperor leads and reviews, Macaroni builds, Rockhopper tests, Gentoo finds, Little does small jobs. Each is a viewer or an editor, with a model of its own if you like.
- Shared sessions: one invite per person, encrypted from Mac to Mac, on the same network or VPN. Friends see stand-ins, and their messages run on their own account.
- When an account reaches its limit, or a share of it you choose, the next one takes over with the whole conversation, the notes and the steps. The order is yours, and one session can differ (`/limits`).
- Usage in tokens or price, and how full each account is where its provider says so. For the others you set a limit of your own.
- Scheduled tasks: a message, a folder and a time. Each run is a session with the usual guard and questions. Penguin has to be open.
- Comment on the lines of a diff. All comments go to the agent as one message.
- Hooks and MCP servers with presets, all off until you switch them on.
- Models that run here (Ollama, llama.cpp, LM Studio) are found on their own.

| | |
|--|--|
| `⌘N` `⌘K` `⌘,` | new session, search, settings |
| `⌘J` `⌘E` `⇧Tab` | model, effort, mode |
| `⌘1`…`⌘0` `⌘\` `⌘B` | the right side, the left side |
| `/` `@` `?` | commands, files, guide |

## Terminal

| | |
|--|--|
| `/plan` | Plan before editing |
| `/rewind` | Back to a checkpoint: files, chat or both |
| `/compact` | Fold old turns into notes, kept in `.penguin/rookery/` |
| `/model` | Claude, ChatGPT, Gemini or a model on this machine |
| `/mask` | Cloud, mask or local |
| `/tasks` | Background work |
| `/ledger` | What left this machine |
| `/login` | Sign in with a subscription |

`Shift+Tab` goes round the modes: ask, auto, plan. Everything Penguin keeps is in `~/.penguin`.

## What masking covers

E-mail addresses, IBANs, national ID numbers of 23 countries, cards, phone numbers, IP addresses, internal host names, keys, tokens, assigned passwords and your user name. It finds patterns, not meaning: names, street addresses and free text are sent as written. For those, use Local.

## Repo

| Path | |
|------|--|
| `src/membrane/` | detectors, and the guard every model call goes through |
| `src/features/` | one file per command or tool |
| `src/context/` | notes, and the context in rings |
| `src/share/` | shared sessions |
| `src/app/` | the Mac app's server, and its screens in `web/` |
| `src/ui/` | the terminal parts |
| `mac/` | the window, the helper for the screen, the build |
| `site/` | the website, not published |
| `docs/design/ARCH.md` | the design language |
| `brand/01-arch/` | logo, assets and reference screens |
| `brand/02…05/`, `prototypes/`, `design/` | earlier directions |
| `docs/PROPOSALS.md`, `docs/STORY.md` | plans and the story behind the name (Turkish) |

## Notes

- Never commit pi's `auth.json`; it holds API keys and OAuth tokens.
- `brand/fonts/` holds a cleaned copy of a font whose source is not verified. Replace it with the official file before this repo goes public.
- `design/moodboard/` holds third-party reference images. Clear their rights or remove them before this repo goes public.
