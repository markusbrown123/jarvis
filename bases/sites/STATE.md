# Where it stands (2026-11-30)

Read from the checkouts on this Mac, no live systems touched. Nothing here was checked against the live
Supabase, Netlify or Stripe accounts, so "works" means "the code and its own tests say it works".
automaton.llc itself answers (home page and /builder return 200; a made-up `/p/<id>` returns 404, as it should).

## Where the code is

| Repo | Where | State |
|---|---|---|
| `automaton-` | `~/automaton-premium` | On `builder-high-end-quality-pass`, **33 commits (2026-06-23 to 2026-11-10) ahead of `main`**, so the newest builder work (one-click build, high-end gate, honest LocalBusiness data, the "Serving X · Other" fix) is not on main. Untracked and uncommitted: `site-factory/`, `output/lead-drafts/`, `qa/out-de3-wire/`. 23 other branches are not merged into main. |
| `auto` | `~/Developer/auto` (not `~/auto`) | Checked out on a Hollow Reign game branch. The website skills are on `claude/git-implementation-pcuq00` and `claude/website-standards-practices-hdv8f1`: `website-standards`, `design-taste-frontend`, `awesome-design`, `image-to-code`, `playwright-cli`, `web-design-guidelines`, and on the first branch also `local-seo`, `local-service-copy`, `site-kit`, `site-audit`. The working tree only has the first six. |
| `premium-client-redesigns` | `~/premium-client-redesigns` | `main`, last commit 2026-05-23. Vite + React, four hand-built sites in `src/sites/` (Platinum, Steve Giralt, Deliverables, A-1 Sealcoating), with a Meta launch kit (`client-launch-kits/`) and visual-QA scripts. |

## What a client site goes through today, lead to delivery

1. **Find the lead.** Leads are rows in Supabase `leads` (older: `survey_submissions`), imported from CSVs. The
   engine in this folder (`engine/`, Google Places) finds and scores more. Two or three at a time go to a caller.
2. **Call.** `/caller` (Twilio browser calling, queue, callbacks, notes, leaderboard; Caller layout V10.8 is locked).
3. **Build a preview.** An operator opens `/builder`, loads the lead, and clicks generate. The whole builder is one
   2.6 MB page (`netlify-deploy/builder.html`, about 45,000 lines) running in the operator's browser. It resolves the
   business on Google Places (`builder-place-enrich`), pulls photos through `builder-place-photo` and web-image
   fallbacks, picks a design profile, calls Claude **directly from the browser with a key pasted into localStorage**
   (`BUILDER_AI_PROXY_TODO.md`, written 2026-05-06; no `ai-generate` function exists), then runs a stack of gates
   (hero geometry, media health, lead-identity, mobile QA) and saves as `review_needed` or blocks.
4. **Save and review.** `portfolio-save-site` writes a `portfolio_sites` row. Status lifecycle (`_lib/portfolio-status.js`):
   generated_draft, needs_review, needs_edits, approved, client_ready, deployed, with blocked_draft/archived/rejected.
   Connor reviews in `/portfolio`; quick edits in `/editor` are stored as patches (`portfolio-save-edit`).
5. **Share.** `/p/<lead_id>` serves the stored HTML (`preview-site`) with a "Preview site, not final" banner and noindex,
   so a caller can text the link mid-call. `dispatch-followup` logs every follow-up and sends SMS (Twilio); email only queues.
6. **Close.** `/closer` (script, objections, tier picker), `create-stripe-checkout` makes a Checkout link tagged with the lead,
   `stripe-webhook` verifies the signature and marks the lead paid, once per event.
7. **Publish.** `publish-netlify` creates one Netlify site per `portfolio_sites` row (never the main site) and deploys the HTML.
8. **Live site collects leads.** Generated sites POST to `automaton.llc/site/api/lead` (`site-lead`): saved to
   `site_lead_submissions` if the table exists, and an email through Resend to `LEAD_NOTIFY_EMAIL`.

Alongside that is a second, hand-built route for the premium work: a person plus Claude Code builds a client site in
`premium-client-redesigns` (real photos collected and optimised, QA screenshots at several sizes), as with A-1 Sealcoating.

## What works

- **The pipeline from lead to preview link is real and wired:** caller, builder, portfolio, `/p/` previews, closer, Stripe
  webhook, per-client Netlify publish. The migrations for each are in `supabase/migrations/`.
- **The honesty and safety gates are strong:** the builder blocks a hero taller than 900px on a phone, duplicate or logo hero
  images, a grey placeholder hero and a business name missing from the text. The save gate sends doubtful builds to review, not out.
  Secrets stay server-side in the functions (only the builder's Claude key is the exception, above).
- **The newest branch passes its own offline check.** `qa/high-end-check.mjs` builds five fixtures (law, dental, HVAC, plumber,
  pool), scans for placeholder leaks and checks overflow at 390, 820 and 1440 px; all five score 100 with no overflow.
- **The hand-built route produces the premium look.** A-1 Sealcoating (full-bleed photograph, a condensed display face, a real
  logo, a proof strip) is what "looks designed" means. The Meta launch kit there is a good delivery add-on.
- **The kit in this folder covers the selling layer** (assistant, Cal.com booking, leads, agreement and intake, JARVIS drafting
  replies) and has tests, but is not live.
- **Compliance has been thought about:** Twilio/Gmail/Stripe functions have consent, do-not-call and duplicate-event handling.

## What's half-built

- **The one-click builder output does not look premium.** The offline Maddox Plumbing build (`qa/out/high-end/plumber/desktop.png`)
  is a dark template: no photograph, a blank hero card, a four-card service grid with one orphan, a mostly empty service-area
  block. A score of 100 means "no leaks and no overflow", not "looks designed". The earlier draft report
  (`output/lead-drafts/REPORT.md`, 2026-10-24) found more: only home-trade types exist (law, dental, restaurant, pool fall back to
  "Other" with contractor boilerplate), an invented customer testimonial on the dentist draft, ratings entered but never shown.
  The branch fixed the "Other" leak and honest data; I did not re-check the rest.
- **Premium has no lane.** Nothing separates a $299 build from a premium one; the hand-built route is not connected to the
  lead, the portfolio, publish or Stripe.
- **No bot, no booking, no follow-up on any generated site.** `builder.html` only offers a booking *link* field and a contact form.
  A new lead gets an email to `LEAD_NOTIFY_EMAIL` and nothing else. Reply drafting, reminders and booking exist only in the kit.
- **Delivery stops at "paid".** `stripe-webhook` sets `lead_status`/`paid_status`. Nothing then collects photos or the domain,
  attaches the client's domain (`publish-netlify` has none: sites live on `*.netlify.app`) or starts the monthly plan.
  The kit's `/c/<token>` agreement and intake do this but are not connected to Automaton's closer or Stripe.
- **Three price lists that disagree:** the closer offers $299 + $19/mo, $499 + $39/mo and $799 + $59/mo (`closer.html`); the
  manager's pitch panel shows Tier 1 at $20/mo, Tier 2 at $499 + $30/mo and Tier 3 "pending"; the public page and kit say Launch is
  $299 with no monthly fee and Premium is "priced per project". Nothing is quoted above $799.
- **`PIPELINE.md` is out of date.** It describes a Supabase `mock-generator` edge function (survey, Places, Pexels, Claude, deploy).
  The function is not in the repo, only `twilio-*` edge functions are; the real pipeline is the browser builder.
- **The builder needs the operator's own Claude key,** so nobody can generate unattended, and the key can be seen in DevTools.
- **`site-factory/`** (a file-queue worker meant to build sites unattended, with a painting skill) is untracked and never merged.
- `AI_TASK_BOARD.md` is 7,022 lines: 49 task entries, 39 say "Ready to merge", many for branches that are not on main.
  It records what was done but not what is merged, so it can't be used to see current state.

## The three changes that would most help land premium clients

1. **Make Premium its own lane, built to the A-1 standard.** The one-click builder is right for the cheap preview; it cannot
   reach the bar premium buyers pay for, because that depends on real photographs and a point of view. Define the lane:
   survey and photo intake, written direction (`website-standards`), build from the `premium-client-redesigns` components with
   the photos the client supplies, render at phone, tablet and desktop, then publish through the same `portfolio_sites` /
   `publish-netlify` path so Stripe and the portfolio still work. First step (this folder, next milestone): the playbook plus
   one real rebuild shown at the three widths. *Needs from Markus:* real photos for each premium client.
2. **Ship the selling layer inside every site.** This is the thing the premium price is for, and it is finished in `kit/` but in
   no site. Merge the builder branch, add the widget script and booking link to the builder's output (on a `jarvis/…` branch in a
   worktree, for Markus to review), point `site-lead` at the kit's feed so a new lead gets a drafted reply, and add the day-before
   reminder. *Needs from Markus:* put the kit live (Netlify, Cal.com account, keys: `kit/README.md`).
3. **One price ladder and one path from "yes" to live.** Settle three tiers and replace the three lists above (including a
   premium tier at the price Markus wants, since nothing is currently quoted above $799), put them in the closer, manager and
   public page, and run every "yes" through the kit's agreement, intake and Stripe Checkout, then domain and handoff. Without
   this, a premium client who says yes gets a Stripe link that matches a $299 site. *Needs from Markus:* the prices.

## Before any of that

- Merge or retire the 33-commit branch and the 23 older unmerged ones, so there is one builder to improve.
- Check the live Netlify and Supabase accounts (builds, functions, env vars) before relying on this document's "works".
- Decide whether to move the builder's Claude call behind a function, which Markus's own `BUILDER_AI_PROXY_TODO.md` already describes.

## Update 2026-12-07: the explorer now does full-floor towers

The premium explorer (`kit/public/explorer/`, `EXPLORER.md`) has a full-floor mode for buildings where each floor is one residence:
`"fullFloor": true` in the data file, one JSON per client plus a floor plan and photos. A fictional demo, Aurelle Tower, shows it
(`?p=aurelle`): scroll the tower, hover a floor (card with price, size, view and floor number), click into that floor's cutaway
with room pins, room views, level switcher, ft/m, Private Tour, Book a Call, then Walk this residence. Checked in Chrome at 1440
and 390 wide and by unit tests; images are labelled placeholders, nothing is deployed or paid for. It still needs a first client's
real plans and photos (or Markus's go-ahead to spend on renders) before it is a sale, not a demo.

