# High-end client websites (Automaton)

## What
Custom, high-end websites for clients — personal brands and small businesses — made by the Automaton pipeline and finished by Claude Code. Public site: automaton.llc.

## Where the work is
Repos on GitHub under `markusbrown123`: `automaton-` (the app and pipeline), `auto` (client work, with the `website-standards` skill), `premium-client-redesigns`, and `narrativa-site`. JARVIS's Automaton page shows the site's health, the pipeline by stage and the leads, from the live data.

## How a site gets made
Each client site follows the `website-standards` skill in `auto`: size the job, direct it, build it, render it at phone, tablet and desktop widths with `playwright-cli`, audit the changed files with `web-design-guidelines`. High end means it looks designed — a real point of view, real type, real photographs — not a template.

## Focus
Premium client websites that come with the selling built in: a bot that answers and qualifies visitors, meetings booked straight from the site, and the follow-up after it automated, so a lead turns into a call without Markus chasing it.

## First milestones
- [x] Where it stands — read `automaton-` (`PIPELINE.md`, `AI_TASK_BOARD.md`, the builder, the Netlify functions), `auto` and `premium-client-redesigns`, and write `STATE.md` here: what a client site goes through today from lead to delivery, what works, what's half-built, and the three changes that would most help land premium clients
- [x] Meetings: discovery calls booked straight from automaton.llc — Cal.com, for the reasons in `MEETINGS.md`; the kit's pages and widget carry the booking link and its webhook brings each booking in (`kit/`); live once Markus makes the Cal.com account
- [x] Lead bot: a chat assistant for automaton.llc that answers from a written FAQ (services, price ranges, timelines), qualifies the lead and offers a call — the site kit (`kit/`): assistant, widget and lead capture, the facts in `kit/sites/automaton.mjs`, the key only in the server function
- [x] Follow-up automation: when a lead comes in or books, a reply drafted onto Markus's Needs list — JARVIS reads the kit's feed (`bridge/hub/sitekit.mjs`) and drafts it; nothing sent
- [x] A reminder drafted the day before each booked call, for Markus to send
- [ ] Test the reminder with one real Cal.com booking: check the join link (`metadata.videoCallUrl`) and the attendee's time zone arrive as the kit expects (live once Markus makes the Cal.com account) — prepared: shape confirmed from Cal.com's source, `kit/tools/check-booking.mjs` and the steps in `MEETINGS.md` ready; only the booking itself is left (waiting on Markus)
- [ ] Premium site playbook: the `website-standards` loop as a checklist, and one showcase rebuild of a real client site from `premium-client-redesigns` to that bar, rendered at phone, tablet and desktop
- [x] Premium property explorer: a template (scroll hero, floor hover cards, isometric cutaway with hotspots, level switcher, ft/m, room views, booking and bot wired in, one JSON data file, per-client theme and voice, image-slot spec and a no-key placeholder pipeline) and a labelled concept demo (Calder Tower, fictional) — `kit/public/explorer/`, `EXPLORER.md`; the three-tier ladder is written up in `TIERS.md`
- [ ] Packages and proposal: three tiers (a site; a site with the bot and booking; a site with the bot, booking and follow-up), what's in each, and a one-page proposal template — the prices are Markus's call
- [ ] Bot, booking and follow-up added to the client site template, so each premium site can ship with them
- [ ] One price ladder: reconcile the closer ($299/$499/$799 + monthly), the manager panel and the public page into three tiers, with a premium tier (the prices are Markus's call; see `STATE.md`)
- [ ] Premium lane: lead to photo intake to direction to build to publish, on the `premium-client-redesigns` components, so a premium site and Stripe/portfolio share one path (`STATE.md`, change 1)

## Rules
- `automaton-`'s `CLAUDE.md` governs work there, including: no secrets in front-end code or docs; extra care with email, Stripe, Supabase, Twilio, SendGrid, Gmail and Netlify, with the risk explained first; and asking before anything that touches production or live customers.
- The Caller desktop layout (V10.8) is left alone.
- Nothing is emailed, texted, deployed or charged by JARVIS without Markus.
- JARVIS's runs work in this folder and only read the Automaton repos. A change meant for one of them is made in a separate worktree on a local branch (`jarvis/<what>`), never in Markus's own checkout and never pushed — a push can start paid Netlify builds — and goes on his Needs list to review and merge. The repo's `AI_TASK_BOARD.md` is read first: files another active task claims are left alone.
- Leads' and clients' details stay out of git.

## Status
2026-12-06 — Reminder test prepared: Cal.com's source confirms the join link (`payload.metadata.videoCallUrl`), the guest's zone (`attendees[].timeZone`) and the hex signature; `kit/tools/check-booking.mjs` checks a real booking in one command, and a join link on an unfamiliar host is now kept out of reminder drafts. The real booking waits on the Cal.com account. Next: the premium site playbook and a showcase rebuild.

## From Markus
- 2026-12-06: 2026-12-06 Markus's past sites and his verdict: a1sealcoating.llc, narrativaconsulting.com, raybrownpro.netlify.app. He thinks they are not that good and wants this quality and higher. My review from screenshots: Narrativa (serif display type, soft purple glass, real portrait, floating badges) is the strongest; Ray Brown (full-bleed fashion photo, spaced serif/italic, client ticker) has mood but a muted low-contrast hero, nav text is faint, and its page title is still 'Base44 APP'; A-1 (big condensed type, real driveway hero, red accents) is strong at the top but scroll-reveal sections render as dark or blank gaps, and the CEO avatar is an empty circle. Gap versus the lynam_up and arch_ai_lab references: the past sites are polished brochures; the references are interactive products (hover a floor, cutaway plans, room views). Bar for new builds: one signature interactive element per site, real photography, reveal animations that never leave blank space, no placeholder avatars or default
- 2026-12-06: 2026-12-06 Markus: focus only on the paying lines. Sell the mid tier (walkthrough video) and the high tier (premium interactive explorer) first; every tier, including the cheap base site, must be built premium-looking. Roblox, YouTube and influencer are set aside for now.
- 2026-12-06: 2026-12-06 Markus's price ladder (his call, replaces the old $299/$499/$799): Base site about $300 (cheap, replicable from a formula but every one made to look unique, sold in volume to trades); Walkthrough-video tier $500 to $1,500 (Higgsfield video from the agent's listing photos); Premium interactive building/property explorer $1,000 up to $5,000+ (scroll site, isometric cutaway plans, unit pins, room views, booking built in; the references in bases/sites/references). Markus says photos pulled from a client's own listings are fine because the finished work is given back to that client; he has decided this, so go ahead and use listing photos for practice and samples. Lead engine: wants a CSV of leads ranked by best prospect, and to improve how automaton.llc scanned leads before, with research into skills and Reddit for methods. He makes every contact himself.
- 2026-12-06: 2026-12-06 Markus's references (saved in bases/sites/references/IMG_3474-3477.PNG): (1-3) lynam_up reel, 'Client Paid $3,350': an interactive scroll site for a luxury tower (The Solenne, Brickell Bay Miami, AI-generated concept demo): scroll through a cinematic tower, hover a floor to see the residence card and price, click into an isometric cutaway floor plan with room hotspots, then into a room photo (Living & Kitchen, Primary Bedroom, Primary Bath) with back-to-floor-plan and Private Tour buttons. (4) arch_ai_lab reel: Claude + Revit model + Higgsfield in 30 minutes: aerial isometric cutaway of a whole building with numbered unit pins, unit panel with photos, Book a Call, level switcher (rooftop/street/L2-L5), ft/m toggle. Build target for real estate: tower or listing to floor to unit to room, with booking built in. Sample must be clearly labelled as concept/AI-generated.
- 2026-12-06: 2026-12-06 Markus: premium websites for blue-collar trades (HVAC etc.) in many states, sold by outreach; plus real estate: agents' listing photos run through Higgsfield into walkthroughs, maybe 3D walk-through pages, delivered as a website the agent sends to clients. Wants it full scale: MCP/API connected, rules for the UI to be smart and premium. References coming. Lead engine set to NJ, PA, FL, TX trades.
- 2026-12-06: 2026-12-06: Markus says clients are the most important part now: real clients, outreach, scanning leads. Real estate agent sites should let visitors look through whole buildings (walkthrough/tour). Reference images from him are coming.
- 2026-10-26: Focus on real estate and premium client websites, with setting up bots, meetings and automation.
