# Ray Brown Represents — new site

A new website for Ray Brown Represents, built from everything on the official
[raybrownpro.com](https://www.raybrownpro.com): all 56 artists, every gallery and featured project
(17,203 pictures, 1,088 films) and all 969 news posts back to 2010, with the company page and contacts.

It is a static site (no build step): `public/` is the whole thing.

## Run it

```
node tools/serve.mjs
```
then open http://localhost:4173. Old addresses work unchanged, e.g. `/film-photography/ben-morris/still-life`,
`/styling-beauty/hair/...`, `/news/isle-of-us`, `/company`.

## How it looks and moves

Dark stage, ivory type (Instrument Serif + Inter Tight), one warm light (#ffcc85). The motion is the
Aurelle tower's language, rebuilt for pictures (`public/js/motion.js`):

- **Home reel**: a pinned stage of seven stills from the agency's own front-page picks, scrubbed by scroll.
  Each is held with a slow 8% push-in (smoothstep); between stills a warm flash rises fast, the picture
  is swapped at its peak and the light falls away more slowly. No cross-dissolve (two sharp pictures at
  once read as ghosting) and no blur to hide the cut. Those are the two lessons from the tower film.
- **Discipline chapters**: scrolling down moves a row of artists sideways while the chapter is pinned.
- **Roster**: big names; a picture follows the cursor and cycles the artist's work.
- **Artist pages**: pinned hero that pushes in and darkens; every gallery laid out in justified rows that
  keep each picture's true shape; films play as silent loops in the grid and in full HD in the viewer.
- **Page changes**: hidden inside the same warm flash.
- Everything honours "reduce motion" (no pinning, no movement, all content still there).

## Where the pictures come from

The site loads pictures and films straight from the agency's Lookbooks library
(`assets.lookbookspro.com/ray-brown-productions/`), by asset id. To own a copy and stop depending on that
account:

```
python3 tools/mirror.py public/data public/media --small    # browse-size stills, about 2 GB
python3 tools/mirror.py public/data public/media            # plus full-size stills, about 15 GB more
python3 tools/mirror.py public/data public/media --films    # plus every film (tens of GB)
```
then add `<meta name="rb-media" content="/media/">` to `public/index.html`, or point it at wherever the
folder is uploaded (a storage bucket or CDN; Netlify isn't meant for tens of GB).

## Refresh from the official site

```
python3 tools/crawl.py /tmp/rb                       # saves every page to /tmp/rb/html (a few minutes)
python3 tools/extract.py /tmp/rb/html catalog.json   # one catalogue of artists, galleries, items, news
python3 tools/build_data.py catalog.json public/data # the small files the site loads
```

## Deploy

`netlify.toml` is ready (publish `public/`, every address answers with `index.html`). Nothing has been
deployed; that's your call.

## Not done yet

- No search, and no "lightbox" (saved-picture list) like the old site has.
- News text is only what the old site had (most posts are pictures with a title).
- Pages are drawn by JavaScript, so search engines see less than they did; pre-rendering each address
  would fix that before launch.
