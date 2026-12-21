# Penguin's website

Plain HTML, CSS and a little JavaScript. Nothing to build, nothing loaded from anyone else.

Open `index.html`, or serve the folder:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

| File | |
|--|--|
| `index.html`, `privacy.html` | written by hand |
| `brand.html`, `brand.css`, `brand.js`, `brand/` | written by `node brand/src/build.mjs --only 01-arch`; change them in `brand/src/` |
| `mask.js` | the detectors of `src/membrane/detect.ts`; change both together |
| `site.js` | the example, the penguins, the rings |
| `brand/screens/` | screens of the real app and terminal, 2880 by 1800, also used by `index.html` |

New screens of the app: `node brand/src/shots.mjs`, then the build above. Check the `alt` texts afterwards.

## Before release

- Replace "Not released yet" (twice in `index.html`) with the download.
- Compare the penguins in `index.html` with `src/app/web/species.js`.
- Add `og:url` and a share image once there is an address.
- Send the Content-Security-Policy as a header too, with `frame-ancestors 'none'`.
