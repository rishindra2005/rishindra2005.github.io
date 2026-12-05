# Risheendra's site

Plain static files: `index.html`, `css/site.css`, `js/site.js`, `media/`, `favicon.svg`, `404.html`.
No framework, no build step on the host. Every path is relative, so the folder works from any static host,
from a GitHub Pages project page, or opened through a local web server.

## Deploy to GitHub Pages (user site, https://rishindra2005.github.io/)

1. Create a public repository named exactly `rishindra2005.github.io`.
2. Copy the contents of this folder (not the folder itself) into the repository root and push:

   ```sh
   git init -b main
   git add .
   git commit -m "Personal site"
   git remote add origin git@github.com:rishindra2005/rishindra2005.github.io.git
   git push -u origin main
   ```
3. On GitHub: Settings, Pages, Source "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
4. After a minute the site is live at https://rishindra2005.github.io/. `404.html` is picked up automatically.

For a project page instead (https://rishindra2005.github.io/some-repo/), push the same files to any repo and enable Pages
the same way. Everything still works because paths are relative; only `404.html` links to `/`, and the Open Graph
`og:url` / `og:image` in `index.html` assume the user site, so edit those two lines if you use a different address.

## Preview locally

```sh
python3 -m http.server 8000
# then open http://127.0.0.1:8000/
```

## Editing content

The project record in `index.html` is baked from `../early.json` and `../stories.json` by `../render.py`
(`python3 render.py` from the folder above). That script is a convenience for the author; the host never runs it.
You can also edit `index.html` by hand.

## Media

`media/` holds the explainer and documentary videos for the prime project, the wa-desk demo (mock data only),
and the quantum-tunnelling render. Total stays under 60 MB, so it fits GitHub Pages limits comfortably.
