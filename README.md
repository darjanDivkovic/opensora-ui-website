# cloudsforge.com

The CloudsForge studio website. Plain HTML, CSS and JavaScript, no build step: `site/` is served as it is.

- `node test/site.cjs` opens the site and uses everything on it. `node test/site.cjs https://www.cloudsforge.com/` does the same on the live one.
- `films/lines.json` holds what the narrator says and when. `node films/voice.mjs <app> <film.mp4> <out.mp4>` speaks it and mixes it into a film.
- A push to `master` puts the site online.
- `node pages.cjs` writes the pages under `site/tools/` and `site/for/` and the sitemap, with the top and bottom of the front page. Run it after changing those.
- `site/files/pdf/` holds pdf-lib and pdf.js for the two PDF tools, with their licences.
- `node films/loops.mjs <hero|edit|fire>` draws the silent moving backgrounds of the front page from the Firepad film.
