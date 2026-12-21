# penguin

Minimal, local-first coding harness built on [pi](https://github.com/earendil-works/pi).
Your data never leaves the ice: personal data in prompts is masked before it reaches a cloud model.

**Status:** design phase. No harness code yet.

## Look

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

Open http://localhost:4173. Five black-and-white brand directions, each with its logo, wordmark, colors, rules, badges and screenshots of the empty harness.

Rebuild with `node brand/src/build.mjs` (needs Chrome, no packages).

## Repo

| Path | |
|------|--|
| `brand/01…05/` | the five directions: page, `assets/`, `screens/`, zip |
| `brand/src/` | geometry, page and screen templates, build script |
| `prototypes/archive/` | earlier prototypes |
| `design/` | tokens, dither textures, client shell, moodboard |
| `docs/design/DESIGN_LANGUAGE.md` | design language (Turkish) |
| `docs/PROPOSALS.md` | feature proposals (Turkish) |
| `docs/STORY.md` | the story behind the name (Turkish) |

## Notes

- Penguin will ship as a pi package, not a fork.
- Never commit pi's `auth.json`; it holds API keys and OAuth tokens.
- `brand/fonts/` holds a cleaned copy of a font whose source is not verified. Replace it with the official file before this repo goes public.
- `design/moodboard/` holds third-party reference images. Clear their rights or remove them before this repo goes public.
