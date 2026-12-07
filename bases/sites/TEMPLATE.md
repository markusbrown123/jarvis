# The premium client template (studio)

A five-page site for a design-led business: home, services, project index, case studies, contact. Everything a client changes is in one
`site.json`; the pages are static HTML built from it, with a small browser script for the menu, the reveal, the project filter, the gallery and
the inquiry form. Sample: **Hollis Ward, Architecture & Build** (fictional; every page says so and carries `noindex`).

Local preview (from `kit/`): `PORT=8888 KIT_FAKE_MODEL=1 node dev.mjs`, then `http://localhost:8888/studio/` · `/studio/services/` · `/studio/work/` ·
`/studio/work/<slug>/` · `/studio/contact/`.

## Files

| What | Where |
|---|---|
| The data (the only file a client's build edits) | `kit/studio/sample/site.json` |
| Renderer (pure, runs in Node) | `kit/studio/render.mjs` |
| Build and data checks | `node tools/studio-site.mjs check|build [--data site.json] [--out dir]` (default out `public/studio`) |
| Look and behaviour | `kit/public/studio/studio.css`, `studio.js`, self-hosted OFL fonts in `fonts/` (`LICENSES.txt`), images in `img/` |
| Shared with the tower site | `kit/public/shared/` (inquiry form, menu, gallery lightbox, `parts.css`) |
| Form backend | the kit's `POST /api/lead`; the sample posts as kit site `studio-sample` (`kit/sites/studio-sample.mjs`, registered in `kit/lib/sites.mjs`) |
| Checks | `test/studio.test.mjs` (8: data checks, pages, prerender in sync, every link and image resolves, form wiring, rebrand from data only, the before and after), `node tools/studio-journey-check.mjs` (45 steps in headless Chromium at 1440 and 390, scripts off) |

## What changes per client, and where in `site.json`

- **Brand:** `brand` (name, descriptor, location, tagline), `theme.palette` (paper, surface, ink, muted, line, accent, accentInk, night), `theme.fonts`
  (display, body, mono; the files go in `fonts/`, commercial-licence faces only), `theme.radius`.
- **Navigation and the main call to action:** `nav`, `cta`.
- **Copy:** `home` (hero, featured project, statement, studio, process, FAQ, band), `seo`, `services[]`, `contact` (email, phone, hours, area, reply promise).
- **Images:** `images` map (src, small, alt, size); pages refer to them by key, and `check` fails on a missing file or key.
- **Work:** `projects[]` (slug, title, category, service, place, scope, summary, brief, approach, outcome, facts, cover, gallery, compare). The case study's call to action opens the form
  with that project's service selected (`contact/?topic=<service>`).
- **The signature interaction:** `projects[].compare` `{before, after, title?, caption?, beforeLabel?, afterLabel?}` (image keys) turns that case study's
  proof into a before-and-after slider: the two photos one over the other, a line you drag, tap or move with the arrow keys, Home and End (a native
  range input, so it is keyboard and screen-reader operable). Without the script, and in print, the two photos sit side by side. Use it only where a
  real before photo exists, shot from the same place; otherwise leave `compare` out and the facts and gallery are the proof. A client whose signature
  is something else (a material sampler, a map of projects) gets it as one more optional block like this, not a fork of the pages.
- **Inquiry destination:** `inquiry.site` (the kit site id that receives the leads), `inquiry.endpoint` (default `/api/lead`), `inquiry.copy`.

**Case-study rhythm:** strong project image → what changed (facts beside the brief, approach and result) → one piece of proof (the before and after,
or the gallery) → the inquiry band with the project's service → next project.

**Rebrand without touching the core (checked 2026-12-07):** `out/studio-site/rebrand/` holds a second, made-up client (Okafor Lane, interiors, dark
palette, serif display face, other images and copy, no compare) built from a changed `site.json` alone with the unchanged `render.mjs`, `studio.css` and
`studio.js` (their hashes are compared before and after); screenshots `d-home.jpg`, `m-home.jpg`, `d-case.jpg` beside the sample's `ref-home.jpg`.

To make a client's site: copy `studio/sample/` to the client's folder, edit `site.json`, put their images and fonts in their output folder, set
`base`, `sample: false`, run `check` then `build --out <their folder>`, and give them a kit site record with their domain in `origins`.

## Patterns, adapted (not copied)

Structure was taken from the captured Lovable library in `references/lovable/` (portfolio, services and real-estate templates), rebuilt from scratch
with its own type, palette, copy and images: a full-bleed photo hero with a featured-project card; a numbered project index whose photo follows the
pointer on desktop (plain thumbnails elsewhere); a sticky heading beside the services list; a numbered process; an accordion FAQ; a dark
call-to-action band; filter chips on the work index; case studies with a facts column, story, a before-and-after, gallery lightbox and next project. No code, text or
images from the templates are used.

## Missing before a real client can use it

- **Proof:** the sample's before photo is AI-generated to match the after (labelled by the sample note); a real client's before and after must be their
  own photographs, and no results or figures are shown until the client can back them.
- **Client content:** real brand, copy, services, contact details and project photographs (the sample's are AI-generated, 1 to 3 per project; a case
  study reads best with 3 to 8, and `check` warns until then); testimonials (none shown until real ones exist); their fonts if they have a brand face.
- **Integrations:** a kit site record per client with their domain in `origins` (the sample's has none); the kit with `studio-sample` registered is
  not deployed, so the form only works against the local dev server; no booking link (the template offers the form only); no analytics; where leads
  go after the feed (owner email or Markus's Needs list) follows the kit's follow-up setup, which is still waiting on the Resend keys.
- **Publishing:** nothing is deployed; a live site and any change to the production form need Markus's yes.
