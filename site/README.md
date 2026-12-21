# Penguin's website

Plain HTML, CSS and a little JavaScript. Nothing to build, nothing loaded from anyone else.

Open `index.html`, or serve the folder:

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

| File | |
|--|--|
| `index.html`, `privacy.html` | the two pages |
| `mask.js` | the detectors of `src/membrane/detect.ts`; change both together |
| `site.js` | the example, the penguins, the rings |
| `assets/app.png`, `assets/terminal.png` | product screens, 2880 by 1800 |

## Before release

- `assets/app.png` is a real screenshot. Replace `assets/terminal.png` with one too, and check the `alt` texts.
- Replace "Not released yet" (twice in `index.html`) with the download.
- Compare the penguins in `index.html` with `src/app/web/species.js`.
- Add `og:url` and a share image once there is an address.
- Send the Content-Security-Policy as a header too, with `frame-ancestors 'none'`.
