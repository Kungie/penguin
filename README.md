# penguin

Minimal, local-first coding harness built on [pi](https://github.com/earendil-works/pi).
Personal data in prompts is replaced by stand-ins before it reaches a cloud model, and put back on your machine.

```bash
npm install --ignore-scripts
npm test
npm start
```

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

E-mail addresses, IBANs, Turkish ID numbers, cards, phone numbers, IP addresses, internal host names, keys, tokens, assigned passwords and your user name. It finds patterns, not meaning: names, street addresses and free text are sent as written. For those, use Local.

## Repo

| Path | |
|------|--|
| `src/membrane/` | detectors, and the guard every model call goes through |
| `src/features/` | one file per command |
| `src/ui/` | the terminal parts |
| `docs/design/ARCH.md` | the design language |
| `brand/01-arch/` | logo, assets and reference screens |
| `brand/02…05/`, `prototypes/`, `design/` | earlier directions |
| `docs/PROPOSALS.md`, `docs/STORY.md` | plans and the story behind the name (Turkish) |

## Notes

- Never commit pi's `auth.json`; it holds API keys and OAuth tokens.
- `brand/fonts/` holds a cleaned copy of a font whose source is not verified. Replace it with the official file before this repo goes public.
- `design/moodboard/` holds third-party reference images. Clear their rights or remove them before this repo goes public.
