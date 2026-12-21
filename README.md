# gitagen.com

The Gita Gen website. `src/index.html` is the source; `python3 build.py` writes `index.html`.
The Cloudflare Worker `gitagen` serves these files from a pinned commit of this repo.
Paintings in `img/` were made for Gita Gen with AI image tools.

**Warning (21 Dec 2026):** `src/index.html` is an older design. The live homepage is edited in `index.html` directly. Do not run `build.py` until `src/index.html` is brought up to date, or it will overwrite the live page.
