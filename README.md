# cloudsforge.com

The CloudsForge studio website. Plain HTML, CSS and JavaScript, no build step: `site/` is served as it is.

- `node test/site.cjs` opens the site and uses everything on it. `node test/site.cjs https://www.cloudsforge.com/` does the same on the live one.
- `films/lines.json` holds what the narrator says and when. `node films/voice.mjs <app> <film.mp4> <out.mp4>` speaks it and mixes it into a film.
- A push to `master` puts the site online.

The first CloudsForge app's website is in this repository's history, up to commit `ceafa5e`.
