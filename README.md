# penguin

Minimal, local-first coding harness built on [pi](https://github.com/earendil-works/pi).
Your data never leaves the ice: personal data in prompts is masked before it reaches a cloud model.

**Status:** design phase. No harness code yet.

## Look

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://localhost:4173. `01-session` is the harness; `02-brand` is the mark, wordmark and icon.

## Repo

| Path | |
|------|--|
| `prototypes/` | HTML prototypes; older ones in `archive/` |
| `design/` | tokens, dither textures, client shell, moodboard |
| `docs/design/DESIGN_LANGUAGE.md` | design language (Turkish) |
| `docs/PROPOSALS.md` | feature proposals (Turkish) |
| `docs/STORY.md` | the story behind the name (Turkish) |

## Notes

- Penguin will ship as a pi package, not a fork.
- Never commit pi's `auth.json`; it holds API keys and OAuth tokens.
- `design/moodboard/` holds third-party reference images. Clear their rights or remove them before this repo goes public.
