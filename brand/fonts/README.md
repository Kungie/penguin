# Geist Mono Highlight

A color font by Shu Ding that highlights code by itself, based on Geist Mono. SIL Open Font License 1.1, see `OFL.txt`.

**This is a modified, cleaned copy, and its source is not verified.** The official site (geist-mono-highlight.vercel.app) was unreachable, so the input came from a public mirror, `EvanBacon/geist-mono-highlight-expo`. Its SHA-256 did not match the one another repository published for the official file. The mirror's file may simply be a newer build; that is not confirmed. Replace it with the official file before this repo goes public.

| | SHA-256 |
|--|--|
| Input, 6,435,364 bytes | `b3c7be193f1f6a9411c58456e4083933157670a9a5a76a330fc2f74cee528336` |
| Published for the official file | `4c2c3160f36b814310eb8cbcedc7101cdba93599b560cbc9a7633f2a8e512c7f` |
| `GeistMonoHighlight.woff2`, 817,792 bytes | `13406f05de63fe772c0ad2221ff4bd6e134830eb804c37c828e49b5e8fff85fe` |

- `brand/src/font-clean.mjs` rebuilds the font from an allowlist of tables and removes all hinting programs. It rejects fonts with SVG, bitmap or unknown tables.
- `brand/src/font-check.mjs` renders real source files in the theme Penguin uses and compares every character with the official Geist Mono.

To replace it: run `font-clean.mjs` on the official TTF, then `font-check.mjs`, then `build.mjs`, and update this table.

Use: `font-variation-settings: "THME" 6; font-palette: dark; font-kerning: none`. Theme 6 is grey only. The font supports about 8,000 characters, 160 rows and 252 characters per line at a time.
