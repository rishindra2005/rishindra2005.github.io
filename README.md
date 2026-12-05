# Risheendra, portfolio v3

Plain static site: HTML, one CSS file, one JavaScript file. Nothing to build on the host.

## Deploy to GitHub Pages (user site)

1. Copy everything in this folder to the root of the `rishindra2005.github.io` repository (keep `css/`, `js/`, `work/`, `media/`).
2. Push to the default branch. In Settings > Pages, choose "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Open https://rishindra2005.github.io/. `404.html` is served for unknown paths; it uses root-absolute links, so it expects the site at the domain root.

Any static host (Netlify, Cloudflare Pages, `python3 -m http.server`) works the same way: all other links are relative.

## Files

- `index.html`: hook with the escape-velocity simulation, five main projects, also shipped, how I think, timeline, contact.
- `work/<slug>.html`: one page per main project, with who did what, a reproduce box, live demos and sourced numbers.
- `archive.html`: every project, filterable by kind and year; `archive.html#<slug>` opens that row.
- `js/site.js`: every demo and chart. Each one draws on a canvas sized to its box (ResizeObserver), takes its colours from CSS variables, and respects reduced motion.
- `media/og.png`: the Open Graph image.

## Editing

The pages are baked from `../copy.json` by `../render.py` (a local tool): edit the JSON, run `python3 render.py`, commit `site/`.
Fonts come from Google Fonts (Geologica). Everything else is served from this folder.
