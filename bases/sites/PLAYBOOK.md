# Premium site playbook

The `website-standards` loop (`~/Developer/auto/.claude/skills/website-standards/SKILL.md`) as a checklist, plus the bar Markus set on 2026-12-06. Every tier gets this, including the ~$300 base site; the higher tiers add on top.

## The bar (Markus's verdict on past sites)
- [ ] **One signature interactive element**, specific to the trade, built from the client's own facts (A-1: the cure-window clock, from their FAQ). Not a slider for its own sake.
- [ ] **Real photography** of the client's work. No stock, no archival pictures presented as theirs. Listing/job photos from the client are fine (Markus's decision).
- [ ] **Reveals never leave blank space.** The hidden state only applies once JS has run (`html.a1-js`-style flag), reduced-motion and print show everything, and `render.mjs` fails the page if anything is still hidden after a full scroll.
- [ ] **No placeholder avatars, empty circles, grey boxes** or `Base44 APP`-style leftover titles. Real title, description, favicon, theme colour.
- [ ] **No holes in grids** at any filter or width (odd tile counts get a full-width closer).
- [ ] **Legible over photos**: text over a hero sits on a scrim or a chip, never faint red on a bright roof.
- [ ] **Truthful copy**: no invented reviews, awards, prices, certifications, team names. Anything not given by the client is left out or marked.
- [ ] **Looks different from the last site**: vary layout, type, palette, imagery and voice (`sitegen/` does this for the base tier).

## The loop
1. **Size the job.** New site / redesign: all steps. Section change: tells + steps 4–5. Copy fix: 4–5 only.
2. **Direction** (`design-taste-frontend`): write down audience, the one action, direction, type, palette roles.
3. **References** (`awesome-design`): borrow structure, never branding; name what you borrowed.
4. **Reference to code** (`image-to-code`) when there is a current site or mockup: tokens first, compare, max 3 rounds.
5. **Look at it.** For premium (cinematic) builds run `node playbook/fx-check.mjs <site-dir> <out-dir>` (also catches faint text from pixels, orphan grid cells, blank reveals after an instant jump, pinned stages that go blank). For other sites run `node playbook/render.mjs <url> <out-dir>`: 390 / 768 / 1440, fold + full-page shots, then `node playbook/slice.mjs <full.png> <prefix>` and open the slices. It fails on horizontal overflow, reveals still hidden, broken or empty images, console errors, and not exactly one `<h1>`. Then exercise the interactive element (`playbook/a1-interact.mjs` is the pattern).
6. **Audit** (`web-design-guidelines`, `command.md`) on every changed file: labels, focus-visible, `aria-pressed`/live regions, `text-wrap: balance`, tabular numbers, animate transform/opacity/clip-path only, reduced motion.
7. **Done** = rendered at three widths with no overflow, guidelines audit run, copy truthful, report lists files, checks and open findings.

## Running it
```
# premium-client-redesigns worktree, built site
npm run build:a1 && npx vite preview --outDir dist/a1-sealcoating --port 4176 --strictPort &
node bases/sites/playbook/render.mjs http://localhost:4176/ bases/sites/out/showcase/a1-after
node bases/sites/playbook/a1-interact.mjs http://localhost:4176/
```
Playwright resolves from `~/premium-client-redesigns/node_modules`; Chromium from `~/Library/Caches/ms-playwright`.

## Showcase: A-1 Sealcoating rebuild
Branch `jarvis/a1-showcase` in `~/jarvis-worktrees/premium-client-redesigns-a1-showcase` (one local commit, not pushed). Starting point: the existing A-1 site, which already had the real photos, condensed type and logo, but failed parts of the bar. Changes:
- **Signature element**: "When can I walk on it?" cure-window clock (`A1CureClock.tsx`). Pick the start time and warm/dry vs cool/humid; it shows when to keep off, when it is safe on foot and when vehicles can use it, on a caution-tape timeline. Numbers are the client's own FAQ ranges (4–6 h foot, 24–48 h vehicles) and the page says "we tell you the exact time on site". No invented figures.
- **Reveals** hidden only when JS is on (`.a1-js`), plus print and reduced-motion fallbacks.
- **Hero** eyebrow was faint red over a bright roof; now a dark chip.
- **Gallery**: orphan last tile fixed at desktop, tablet and phone for every filter (verified: 15/15 checks); the one photo with a car dashboard across the bottom was dropped from the gallery and reel (file untouched).
- Section numbers renumbered 01–11.

Checks run (render.mjs, 390 / 768 / 1440): no overflow, nothing hidden, no broken images, no console errors, one h1. Shots: `out/showcase/a1-before/` and `out/showcase/a1-after/` (not in git).

Open, not done: the contact form is still a Netlify static form (not tested without a deploy); `eslint` reports a pre-existing react-refresh error in `A1Icons.tsx`; no client testimonials or address exist, so none are shown; the booking and bot from `kit/` are not yet wired into this site (next milestone).
