# Sites: how to run things

- `node proposal/proposal.mjs --data proposal/example.json` writes a one-page proposal to `out/proposals/` (Print > Save as PDF); `node --test proposal/proposal.test.mjs` checks it. See `PACKAGES.md`.
- Kit (assistant, booking, explorer): `kit/README.md`. Site generator: `sitegen/`. Explorer: `EXPLORER.md`. Render checks: `PLAYBOOK.md`.
- Ship a client site with its package (assistant, booking, follow-up): `node kit/tools/ship.mjs --business kit/tools/example-business.json --package bot --kit https://<kit> --client <id> --booking https://cal.com/<user>/<event>` writes the site and the kit record to `out/ship/<id>/`; tests: `node --test engine/test/*.test.mjs kit/test/*.test.mjs` (see `kit/README.md`).

- Take the live sample (Harbor Line) down: `cd kit && node tools/sample-teardown.mjs` shows what is there (read-only); add `--lead`, `--client` and/or `--site` with `--go` to delete the test lead, the client record, or the Netlify site `automaton-sample-hvac`. Dry run by default.
- Premium-look research and the cinematic proof page: `RESEARCH_PREMIUM.md`; open `proof-cinematic-hero.html` in a browser (no server, no network; add `#roof` or `#hvac` to the address for the other demo styles).
- Premium (cinematic) sites: `node sitegen/samples/build-samples.mjs` builds three labelled fictional samples to `out/premium-samples/`; `node playbook/fx-check.mjs <site-dir> <out-dir>` renders one at 1440, 768 and 390 and fails on blank reveals, overflow, faint text, orphan grid cells, placeholder circles and CSP errors. Pattern library and recipes: `TEMPLATE_TEARDOWN.md`. `build(business, { premium: false })` gives the classic site.
- Effects switch on the premium sites: open any page with `?fx=off` (Save-Data does the same unless `?fx=on`) to see it with the decorative layers hidden and motion still; `node --test sitegen/fx/fxoff.test.mjs` checks it in headless Chromium.
