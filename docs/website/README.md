# Public portfolio site: design mockups

Static HTML/CSS mockups. They are not published or deployed. Open `index.html` in a browser; it needs no server and loads nothing from the network.

| Page | File | Screenshots |
|---|---|---|
| Home | `index.html` | `shots/home-1440.png`, `shots/home-390.png` |
| Project index | `work.html` | `shots/work-1440.png`, `shots/work-390.png` |
| Case study (The Station) | `work/station.html` | `shots/case-study-1440.png`, `shots/case-study-390.png` |
| Contact / inquiry | `contact.html` | `shots/contact-1440.png`, `shots/contact-390.png` |

The path to an inquiry: Home → "See how I build" or the case-study card → The Station → "Start an inquiry" → Contact. Every page also has Contact in the header and a CTA band before the footer.

**Identity.** It uses the desk console's palette and type from `src/station/monitors.tsx` (commit f943a88): warm dark metal `#1b1916`→`#0f0e0c`, frame `#3a342c`, ink `#efe8dc`, amber `#d9a25b`, with Barlow Condensed, Barlow and IBM Plex Mono. Panels have the same bezel and mono title strip as the monitors. The fonts in `fonts/` are copies of the app's @fontsource files. Images come from `../station-art/*.jpg` and are not copied.

**Content.** Everything on the pages comes from the repo: the offers from `bases/sites/TIERS.md` and `PACKAGES.md`, the process ("payment only after they approve the preview", "Markus makes every contact himself"), and the Station from `docs/STATION.md` and f943a88. There are no invented clients, numbers or testimonials. Demos and samples carry the label "fictional".

## Placeholders (dashed amber boxes) for Markus to fill
- **Prices** for the three offers. There are two ladders on file: TIERS.md (Dec 6) says about $300, $500–1,500 and $1,000–5,000+, while TRACKER.md (Dec 7) says 1200, 3500 and 7500. Pick one before publishing.
- Public email, phone, Cal.com link, and a reply time you can promise.
- Screenshots: the Aurelle explorer demo and the Harbor Line sample site.
- The walkthrough entry: its listing name and a still, shown only with the agent's OK.
- A Tower render (`docs/tower/` does not exist yet).
- A desk-console render for the case study.
- The case study's "What it changed", in Markus's own words.
- Whether to show the private Station publicly at all, and how much of it.

Screenshots: Playwright with Chromium, full page, at 1440×900 and 390×844 (@2x). No horizontal overflow and no console or request errors on any page.
