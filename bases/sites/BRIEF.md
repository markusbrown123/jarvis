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
- [ ] A reminder drafted the day before each booked call, for Markus to send
- [ ] Premium site playbook: the `website-standards` loop as a checklist, and one showcase rebuild of a real client site from `premium-client-redesigns` to that bar, rendered at phone, tablet and desktop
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
2026-11-30 — `STATE.md` written: the lead-to-delivery path, what works, what's half-built, and three changes (a Premium lane built to the A-1 standard, the bot/booking/follow-up inside every site, one price ladder and a path from yes to live). Kit still waiting on Markus to put it live (`kit/README.md`). Next: the playbook, the packages.

## From Markus
- 2026-10-26: Focus on real estate and premium client websites, with setting up bots, meetings and automation.
