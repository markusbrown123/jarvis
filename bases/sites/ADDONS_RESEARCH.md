# Add-ons and premium-UI research (written 2026-12-07)

## Summary

- **Research is incomplete, and the report says so.** The web tools (WebSearch, WebFetch, and the 21st.dev MCP search) died with `Stream closed` partway through this job, for me and for all three research agents. About 40 fetches succeeded before that: vendor pricing pages for 21st.dev, Spline, v0, Lovable, Bolt, Framer, ElevenLabs, Vapi, Retell, Twilio, Stripe, Zapier, n8n and part of Make. **No Reddit thread, no YouTube result, no compliance primary source (FCC, state statutes, Twilio 10DLC page, n8n licence) and no competitor price list was retrieved.** Anything on those topics below is tagged `[M]` (my general knowledge, not checked this session). Verify each `[M]` item before it goes into a contract, a price or a client promise.
- **Part 1 answer:** keep `sitegen` plus Claude Code (frontend-design skill) as the engine, add free GSAP for scroll motion, Spline embeds for the one 3D hero when a client is worth it, and use 21st.dev only as a layout reference. The no-code builders (v0, Lovable, Bolt, Framer, Figma Make, Stitch) are for inspiration only: their free credits are small and several cannot export clean code.
- **Part 2 answer:** the cheapest, safest money is in text and reports, not voice. Missed-call text-back, a weekly owner report, an instant-quote page with a deposit link, and Cal.com call-back scheduling each cost us under about $15 a month per client. The AI receptionist is the biggest revenue line but costs about $34 to $58 a month per client at 375 minutes, and carries the most legal risk, so pilot it with one client before it goes in any package.
- **Ranked top 8 and Markus's decisions are at the bottom.** The biggest decision: missed-call text-back sends texts automatically, which breaks the kit's "never sends anything" rule. That needs Markus's yes and a lawyer-read clause in the client agreement.

Tags: `[L]` local file in this repo, `[V]` figure read from the vendor page this session (a small model summarised the page, so spot-check before quoting), `[S]` third-party search summary, weaker, `[M]` from memory, unverified, `[vendor]` the seller's own claim, `[est]` my estimate.

---

## 0. What is already built, and what is missing

Read from `BRIEF.md`, `PACKAGES.md`, `STATE.md`, `kit/README.md` and the kit tree [L].

**Built and tested (kit/, not yet deployed to Netlify):**

| Piece | Where | Notes |
|---|---|---|
| Chat assistant (answers only from approved facts, says it is AI, takes name and number) | `netlify/functions/chat.mjs`, `lib/bot.mjs` | Claude, about 1 to 2 cents a reply, 400 replies/day/site cap |
| Lead capture with bot trap, owner email notify via Resend | `lead.mjs` | Needs `RESEND_API_KEY`, `KIT_NOTIFY_FROM` |
| Cal.com booking webhook, per-client signing secret | `booking.mjs`, `lib/sites.mjs` | Cal.com free plan, one account per client |
| Feed for JARVIS, day-before reminder drafts, follow-up drafts | `feed.mjs`, `lib/reminders.mjs` | Drafts only; nothing is sent |
| Agreement, Stripe Checkout, Stripe webhook, intake form | `close.mjs`, `stripe.mjs`, `lib/agreement.mjs` | Plans `launch` and `premium` only |
| Per-package site shipping (`site`, `bot`, `followup`) | `tools/ship.mjs` | |
| Site generator: palette, type, hero, services layout, theme, voice seeded per business, 16 trade looks, system fonts only | `sitegen/look.mjs`, `colour.mjs`, `copy.mjs` | |
| Interactive explorer, walk mode, Aurelle and Calder demos, walkthrough page | `public/explorer/`, `public/walkthroughs/` | 93 kit tests, placeholders only |
| Twilio caller (browser calling, inbound message, status, transcription, SMS follow-up) | in the `automaton-` repo: `netlify-deploy/netlify/functions/twilio-*.js`, `dispatch-followup.js`, `supabase/functions/twilio-*` | Built for Markus's own outreach, not for clients. Not copied into the kit |

**Missing for the add-ons below:**

- No SMS or voice code in the kit at all (the only Resend mention is the owner email in `lead.mjs`). Missed-call text-back, call tracking, AI answering, call notes: none exist for clients.
- No quote or estimate page, no payment or deposit link on client sites. The Dec 7 packages in `BRIEF.md` already promise "instant quote page" and "missed-call text-back" in Launch, so those two are **promised but not built**.
- No owner report. No review-request or review-reply feature. No Google Business Profile tooling. No CRM or sheet sync.
- Plans: only two in `agreement.mjs`; the new three names and prices are not in the agreement or the admin function.
- Where follow-up drafts go for client sites is undecided (`PACKAGES.md`).
- Kit not deployed; no sample client shipped end to end in a browser.
- Sitegen does not check that two live sites in one trade and state differ (`TIERS.md` rule 3: "the generator does not check it yet").

---

## Part 1. Premium site UI, fast, and different per client

### 1.1 The tools, with facts

| Tool | Best at | Free tier | Paid tier a solo agency would use | Code out / hosting on Netlify | Source |
|---|---|---|---|---|---|
| **Claude Code + frontend-design skill** (already paid) | Hero, full pages, copy, per-client direction; the formula engine | Included in what Markus already pays | none | Plain code you own | Skill description: `[S]` skills.sh/anthropics/claude-code/frontend-design, wmedia.es/en/tips/claude-code-frontend-design-skill. It tells the model to pick a bold direction first and to avoid Inter/Roboto/Arial, purple gradients and predictable layouts |
| **21st.dev** | Section and component references, themes, templates; MCP search for layout ideas | Browsing free; "2 free copies daily", 5 Design Bug Bot reviews `[V]` https://21st.dev/pricing | Builder $6/mo annual ($8 quarterly): unlimited installs and MCP retrievals, no AI credits. Builder+AI $15 to $60/mo with 500 to 2,000 credits `[V]` same page | React/shadcn code, you own the install. Commercial-use terms not on the pricing page: unverified | The MCP was renamed from "Magic" to 21st MCP in July 2026 `[S]` toolfolio.com. The MCP `search` tool is described as free; `get_component` uses the daily fetch quota on the free tier (first-hand, tool descriptions in this session) |
| **Spline** (3D) | One 3D hero object or scene on the page | Free: no AI credits, limited files, unlimited viewers, **watermarked web exports**, 20 MCP calls/day `[V]` https://spline.design/pricing | Hobby $12/seat/mo annual ($15 monthly): 2,000 AI credits, 100 MCP calls/day, removes watermark. Pro $25 annual ($30): 3,000 credits, 200 MCP/day `[V]` same page | Embed the hosted scene. Official page says code and self-hosted export are Enterprise; one review says Pro has code export `[S]` academy.techpresso.co. Trust the official page | First-hand: the Spline MCP is connected to this Claude Code and exposes 3D tools (build scenes by DSL, screenshot, publish export) and 2D tools |
| **Hana** (Spline's 2D design canvas, V2 announced 2026-08-28) | HTML+CSS frames for site and app screens, converted to a live design; agent builds frames from a prompt | Own pricing not found: unverified | unverified | The MCP has `2d_export_html` and `2d_write_html` (first-hand tool list); how clean the export is: not tested | `[S]` blog.spline.design/hana-v2. First-hand: the Hana tools in this session |
| **v0 (Vercel)** | Single sections and components as React/Tailwind/shadcn | 7 messages/day, $5 one-time credits, GitHub sync `[V]` https://v0.app/pricing (a blog says $5 monthly; the official page says one-time) | Plus $30/mo with $30 credits | GitHub sync gives real code | |
| **Lovable** | Whole apps with a backend; overkill for brochure sites | 5 build credits/day (about 30/mo), 20 Cloud credits `[V]` https://lovable.dev/pricing | Pro $25/mo (100 credits, custom domain) | "You own your code" `[V]` same page | |
| **Bolt.new** | Fast prototypes | 1M tokens/mo, 300k/day cap `[V]` https://bolt.new/pricing | Pro $25/mo (10M tokens) | Export not stated: unverified | |
| **Framer** | Visual marketing sites with strong built-in animation | Free is not for commercial use `[V]` https://www.framer.com/pricing | Basic $10 and Pro $30 per mo yearly ($15 and $45 monthly) `[V]` same page | **No official export to static HTML**; only third-party crawlers `[S]` pull.page, framerexporter.com. Bad fit with the Netlify model | |
| **Figma Make** | Prompt to prototype from Figma designs | 500 credits/mo, runs out fast (about 100 per app) `[S]` uichemy.com, mantlr.com | Professional $20/mo ($16 annual), 3,000 credits | ZIP download on Full or Dev seats `[S]`; commercial use unverified | |
| **Google Stitch** | Free UI mockups, exports HTML/Tailwind | 350 standard + 200 experimental generations/mo (April 2026), sources differ `[S]` nxcode.io, justinmckelvey.com | n/a | HTML/Tailwind | |
| **GSAP** (ScrollTrigger, SplitText, MorphSVG and others) | Scroll sequences, text reveals; the motion layer | Free including commercial and client use since 30 April 2025, not open source, no redistribution `[S]` css-tricks.com/gsap-is-now-completely-free-even-for-commercial-use. I did not fetch the licence itself | n/a | Self-host the file | |
| **Higgsfield website builder** | Unknown quality | Higgsfield MCP lists `create_website`, `deploy_website`, `website_repo_access` (first-hand tool list) | not looked at; **do not call `deploy_website` without Markus's yes** | | |
| Magic UI, Aceternity UI, shadcn MCP, Motion, Unicorn Studio, Rive, Lottie, Subframe, Relume, Locofy, Webflow AI, Durable, Hostinger Horizons, Base44, Replit, Magic Patterns, Anima | not retrieved | | | | `[M]` Magic UI and shadcn are free open source, Motion and Lottie are free libraries, Aceternity has a free and a paid tier. Unverified |

**Reading of the free credits:** v0 ($5 once), Lovable (about 30 credits a month), Bolt (1M tokens a month), Figma Make (500 credits), Stitch (350 generations) are enough for exploring looks, not for running a pipeline of dozens of client sites. None of them gives a repeatable per-client formula. Treat them as sketchpads.

### 1.2 Which tool for which part

| Part | Use | Why |
|---|---|---|
| **Hero** | Claude Code + frontend-design skill, driven by sitegen's per-business look; client's real photo first | Plain output, no seat limits; matches Markus's rule "real photography, no blank reveals" (`BRIEF.md`) |
| **Scroll motion** | GSAP (free) | Free for client work `[S]`; self-hostable, so no CDN call (the kit's CSP allows one script from the kit only) |
| **3D** | Spline scene embedded for the top clients; the existing three.js explorer for real estate | Free export is watermarked, so a paying client needs Hobby $12/mo `[V]`. One scene can be re-skinned per client |
| **Components and sections** | 21st.dev search for structure, then adapt in Claude Code; Builder $6/mo only if the 2 free copies a day cap bites | Take structure, keep the project's tokens |
| **Copy** | Claude Code with a per-client voice brief (sitegen already has three voices: `sitegen/voice.mjs`) | Already in workflow, no extra cost |
| **Imagery** | Client's own photos; drawn illustrations in the client's palette as a labelled fallback (already done by `sitegen/art.mjs`) | |
| **Design exploration / pitch decks** | Hana (via MCP) or Stitch | Fast screens; export fidelity untested |

### 1.3 A low-cost formula that still looks different

Sitegen already varies five axes (colour family, type pairing, hero layout, services layout, light or dusk) plus one of three voices, seeded by the business [L] `look.mjs`, `TIERS.md`. What is missing, in order of value:

1. **A signature interactive element per site** (Markus's own bar in `BRIEF.md`): a scroll-driven GSAP sequence for trades (for example a job-process or before/after reveal), a Spline piece for top clients, the explorer for real estate. Pick from a small library by trade seed.
2. **Real fonts instead of system fonts only.** The five type stacks in `look.mjs` are system fonts, so every site on a Mac looks like SF and every site on Windows like Segoe, which narrows the look [est]. The explorer already self-hosts Inter with its licence (`public/explorer/fonts/Inter-LICENSE.txt` [L]), so the pattern exists. Add a shortlist of 8 to 12 open-licence display and body pairs, subset and self-hosted, picked by seed. Check each licence before shipping `[M: OFL fonts permit this]`.
3. **Art direction of photos per seed** (crop, duotone or none, grain) so the same stock of photos does not look alike.
4. **A uniqueness gate:** no two live sites in one trade and state share colour family, type pair and hero (`TIERS.md` rule 3, not enforced yet). A 20-line check in sitegen.
5. **Section-order variation per trade pack** (the builder repo already did this for its own engine: `plan.sectionVariants`, per the project memory).

**Avoiding the "AI look":** I could not retrieve any Reddit or agency write-up (tool failure). The only evidence is the frontend-design skill's own guidance `[S]`: commit to a direction before coding, no Inter, no purple gradients, no card-grid sameness, use asymmetry and real motion. Agency practice beyond that is unverified.

---

## Part 2. Add-ons

### 2.1 Costs I could verify

| Item | Number | Source |
|---|---|---|
| Twilio SMS, US | $0.0083 per segment, in and out; carrier fees on top: AT&T $0.0035 out, $0.0035 in; T-Mobile $0.0045 out, $0.0025 in; Verizon $0.005 out, $0.007 in; US Cellular $0.005 out, $0.0025 in | `[V]` https://www.twilio.com/en-us/sms/pricing/us |
| Twilio numbers | local $1.15/mo, toll-free $2.15/mo | `[V]` same |
| Twilio voice, US | inbound local $0.0085/min, toll-free $0.0220/min; recording $0.0025/min + $0.0005/min/mo storage; batch transcription $0.024/min, streaming $0.027/min | `[V]` https://www.twilio.com/en-us/voice/pricing/us |
| ElevenLabs Agents | $0.08/min after included minutes; burst above concurrency $0.16/min; included minutes and concurrency: Free 15 min/4, Starter 75/6, Creator 275/10, Pro 1,238/20, Scale 3,738/30, Business 12,375/40; LLM cost is deducted from credits and varies | `[V]` https://elevenlabs.io/pricing/agents. Plan dollar prices not read. A third party says Business is $990/mo and the rate fell from $0.10 to $0.08 in May 2026 `[S]` getmacha.com/blog/elevenlabs-agents-complete-guide |
| Vapi | $0.05/min hosting; $5 free credit; free tier 4 concurrent calls, 1 number; Core $29/mo (10 concurrent, 5 numbers); Pro $999/mo; extra lines $10/mo; pass-through STT $0.0095 to 0.0099, LLM $0.0077 to 0.0452, TTS $0.0146 to 0.0238, transport $0 to 0.014 per min; Vapi's own all-in estimate $82 to $129 per 1,000 min `[vendor]` | `[V]` https://vapi.ai/pricing |
| Retell AI | voice infra $0.055/min, TTS $0.015 to 0.10, telephony $0.015, LLM varies; headline $0.07 to $0.31/min `[vendor]`; numbers $2/mo; 20 concurrent calls free then $8 each per mo; $10 free credit | `[V]` https://www.retellai.com/pricing. Model names it listed could not be confirmed, so per-model LLM prices are unverified |
| Stripe | cards 2.9% + 30¢; Invoicing 0.4% of the paid total capped at $2.00; Payment Links add no fee beyond standard; custom domain on Payment Links $10/mo; Billing from $620/mo contract or 0.7% pay-as-you-go; ACH 0.8% capped $5. Quotes pricing not on the page: unverified | `[V]` https://stripe.com/pricing |
| Zapier | Free 100 tasks (two-step Zaps, 15-min polling); Pro 750 tasks $19.99/mo annual, $29.99 monthly; 1,500 tasks $39 or $58.50; 2,000 tasks $49 or $73.50 | `[V]` https://zapier.com/pricing |
| n8n cloud | Starter €20/mo for 2,500 executions, Pro €50 for 10,000 (annual billing), billed per workflow run; free self-hosted community edition | `[V]` https://n8n.io/pricing/ |
| Make | Free 1,000 credits/mo; paid prices unreadable | `[V]` https://www.make.com/en/pricing |
| Cal.com | free plan, unlimited event types and meetings, webhooks included (checked 2026-12-07) | `[L]` `PACKAGES.md` |
| Assistant | about 1 to 2 cents a reply; worst case about $240 a month at the 400/day cap | `[L]` `PACKAGES.md`, `kit/README.md` |

Not collected: A2P 10DLC fees, Resend/Postmark/SendGrid prices, HubSpot/Jobber/Housecall Pro/ServiceTitan API terms, Google Business Profile API rules, CallRail and WhatConverts prices, Bland/Synthflow/Goodcall/Rosie/Smith.ai/Ruby prices, GoHighLevel and other competitor bundle prices, and every Reddit thread.

### 2.2 The add-ons, one by one

"Charge" is my suggestion; I have no verified market price points this session (`[est]`). Setup hours are `[est]`.

**A. Missed-call text-back (and instant owner alert)**
- *Does for the client:* when the owner misses a call, the caller gets a text within seconds ("Sorry we missed you, what do you need? Reply here or book a time: link") and the owner gets the lead as a text or email. Fits the finding that most web leads are not answered within five minutes (ProRemodeler, via `RESEARCH.md` [L], figures vary).
- *Build tool:* a Netlify function with a Twilio number: the client's phone forwards unanswered calls to it, or the Twilio number is the number on the site and dials the owner first and texts if no answer `[M: standard Twilio pattern]`. Reuse ideas from `twilio-inbound-message.js` and `dispatch-followup.js` in `automaton-` [L]. The reply goes through the existing chat assistant and the Cal.com link.
- *Cost to us per client per month:* about 20 missed calls; per lead 3 outbound segments (1 auto text + 2 replies) at $0.0083 + about $0.005 carrier = $0.040, plus 2 inbound segments at about $0.0133 = $0.027, so about $0.067 a lead, $1.33 for 20. Number $1.15. Forwarded call minutes 20 × 0.5 min × $0.0085 = $0.09. Total about $2.60, **plus the A2P 10DLC campaign fee** (`[M]`, roughly $1.50 to $10 a month and a one-time vetting fee; not verified). Call it under $15.
- *Charge:* $39 to $49 a month standalone `[est]`. It is already named in Launch ($79/mo), so the bundled cost is within that fee.
- *Setup:* 4 to 6 hours to build once, then about 1 hour per client plus **registration wait** (days to weeks `[M]`).
- *Risk:* highest of the text items. See the compliance table: A2P 10DLC registration, TCPA consent, and Markus's own rule that nothing is sent automatically.

**B. Weekly owner report**
- *Does:* a Monday email: new leads, bookings, calls missed, assistant chats, one suggestion. Makes the monthly fee visible, which is the usual reason a $79 plan survives (`RESEARCH.md`: a cheap site "only works with something recurring behind it" [L]).
- *Build:* a scheduled Netlify function reading the kit's existing leads and bookings, Claude writes three sentences, Resend sends it (`lead.mjs` already uses Resend [L]).
- *Cost:* about $0.20 a month for the model (4 reports × a few cents, from the kit's 1 to 2 cents a reply [L]); email within Resend's free tier `[M: 3,000 a month]`, so about $0.
- *Charge:* included in Premium; $19 a month alone `[est]`.
- *Setup:* about 5 hours once, 15 minutes per client.
- *Risk:* low. CAN-SPAM applies to marketing mail, not a report to the owner of their own data `[M]`. Do not email the owner's customers.

**C. Instant quote page and deposit or payment link**
- *Does:* a visitor picks a service and size, gets a range or a "request exact quote", and the owner can send a deposit or invoice link. Promised in Launch already (`BRIEF.md` Dec 7 packages [L]).
- *Build:* static form plus a Netlify function; Stripe Payment Links on **the client's own Stripe account** so we never hold their money. Fees paid by the client: 2.9% + 30¢; Payment Links no extra fee; Invoicing 0.4% capped at $2 `[V]` stripe.com/pricing.
- *Cost to us:* $0 a month. The price table must come from the owner; the kit rule "never states an unwritten price" [L] stays.
- *Charge:* in Launch; extra price pages $100 each `[est]`.
- *Setup:* 5 to 8 hours to build the template once; 1 hour a client.
- *Risk:* never publish prices the owner did not give. Taking deposits makes the client the merchant; we should not process funds ourselves `[M]`.

**D. Call-back scheduling**
- *Does:* "Request a call back" on the site and in the text-back; the visitor picks a window; the owner gets it with the number.
- *Build:* a second Cal.com event type per client (free plan) plus the webhook already in `booking.mjs` [L]. Almost no new code.
- *Cost:* $0. *Charge:* included. *Setup:* 1 hour a client.
- *Risk:* low; the booker gives their number voluntarily.

**E. Review requests and AI reply drafts**
- *Does:* after a job the owner taps a button and the customer gets a text or email with the Google review link; the AI drafts a reply to each new review for the owner to approve. `RESEARCH.md` says the Google profile and reviews outweigh the website for map rankings (Whitespark 2026 survey, via `RESEARCH.md` [L]) and 74% want reviews from the last three months (BrightLocal 2026, same file).
- *Build:* a Netlify page for the owner to enter a customer's name and number or email; template text; reply drafts in the same approve-first style as the kit. The Google Business Profile API rules for posting replies by API: not checked `[M: access needs an application]`.
- *Cost:* under $3 a month in SMS and model use `[est]`. *Charge:* $49 a month `[est]`.
- *Risk:* Google's policy against selectively asking happy customers for reviews (review gating), and the FTC's 2024 rule on fake and suppressed reviews `[M]`; ask every customer, never offer rewards. Review request texts need consent and the same 10DLC registration as A.

**F. Google Business Profile care (posts, Q&A, photos)**
- *Does:* keeps the profile fresh. Owners want this and do not want to do it (`RESEARCH.md` [L]).
- *Build:* mostly a service Markus or a draft pipeline does by hand; API automation unverified.
- *Cost:* time. *Charge:* $99 to $199 a month `[est]`. *Risk:* low if truthful; access rules unverified.

**G. AI answering and receptionist (after hours and overflow)**
- *Does:* answers when the owner cannot, asks what is wrong, books a slot, texts the owner a summary.
- *Build tool options:* ElevenLabs Agents, Vapi, Retell, or Twilio + a realtime model. The ElevenLabs connector in this session lists tools for agents, phone numbers, knowledge base, conversation summaries and batch calls (first-hand tool names; not authenticated here, so untested). Reselling or white-label terms were not found on any of the three pricing pages.
- *Cost per client for 375 min/month (150 calls × 2.5 min), arithmetic:*
  - ElevenLabs: 375 × $0.08 = $30.00, plus LLM cost (not shown, deducted from credits), plus Twilio number $1.15 + 375 × $0.0085 = $4.34 → at least **$34**.
  - Vapi: per minute $0.05 + STT $0.0095 + LLM $0.0077 + TTS $0.0146 = $0.082 at the low end; $0.05 + $0.0099 + $0.0452 + $0.0238 + $0.014 = $0.143 at the high end. × 375 = $30.70 to $53.60; plus Twilio $4.34 → **$35 to $58**. Vapi's own estimate is $82 to $129 per 1,000 min `[vendor]`.
  - Retell: $0.055 + $0.015 TTS + $0.015 telephony = $0.085 + LLM (assume $0.005 to $0.05, unverified) = $0.09 to $0.135; × 375 = $33.80 to $50.60; plus number $2 → **$36 to $53**.
  - Band: **about $34 to $58 a month** at 375 minutes; it scales with minutes, so a busy roofer in storm season costs more. Include a minute cap.
- *Charge:* $149 to $249 a month with 400 minutes included and overage per minute `[est]`. Priced separately, not bundled, because cost scales with usage.
- *Setup:* 6 to 10 hours per client (facts, voice, hours, transfer number, test calls) `[est]`.
- *Risk:* highest of all. See compliance. The local research also says many customers dislike an AI answering and half prefer the phone, so offer it as after-hours and overflow only, never in front of the owner's phone (`RESEARCH.md` [L]).

**H. Call notes and summaries**
- *Does:* each call becomes a three-line summary with name, number, problem, urgency, texted to the owner.
- *Build:* comes from the AI platform (G). Without G, Twilio recording $0.0025/min + batch transcription $0.024/min `[V]`: for 375 min that is $0.94 + $9.00 = about $10 a month before storage and the model. Recording a live call to the owner's phone brings the recording-consent rules in.
- *Charge:* included in G; $29 a month alone if recording is on `[est]`. *Risk:* recording consent (below).

**I. CRM and calendar sync**
- *Does:* leads and bookings land in the client's Google Sheet, HubSpot free CRM, Jobber or Housecall Pro; bookings sync to Google Calendar.
- *Build:* a webhook from the kit to a Sheet or an API, written once. Per-client cost $0 if we write it ourselves. If we use Zapier instead: Pro $19.99 to $29.99 a month for 750 tasks, per client `[V]` zapier.com/pricing, which eats the margin. n8n cloud €20 a month for 2,500 executions `[V]`. **n8n self-hosting for client work: the Sustainable Use Licence question was not answered** (the licence fetch failed); I recall it limits use to internal business purposes `[M]`, so do not host n8n for clients until the text is read at https://github.com/n8n-io/n8n/blob/master/LICENSE.md.
- *Charge:* $29 a month + $200 setup `[est]`. Jobber, Housecall Pro and ServiceTitan API access for outside developers: not checked.

**J. Call tracking numbers and monthly call report**
- *Does:* separate tracking numbers on the site and on the Google profile show which source rings the phone.
- *Build:* Twilio numbers forwarding to the owner (same plumbing as A): $1.15 a month per number + $0.0085/min inbound `[V]`. Cheaper than SaaS call tracking; those prices were not collected.
- *Charge:* $19 to $29 a month `[est]`. *Risk:* the same recording and 10DLC rules if text or recording is on; plain forwarding without recording is low.

### 2.3 Compliance (all `[M]` unless noted: none of it was verified this session)

Have a lawyer read the agreement clause and the consent wording once before the first paying client, as `kit/README.md` already says for the agreement [L].

| Topic | What I recall | Do |
|---|---|---|
| **Call recording consent** | Federal law and most states are one-party consent; several states need all parties to agree. I recall NJ and TX one-party, FL and PA all-party, CA all-party | Treat every client as all-party: the greeting always says "This call is answered by an AI assistant and may be recorded." Keep recording off unless the client wants it. Check NJ, PA, FL, TX statutes at the source |
| **TCPA and AI voice** | The FCC ruled in February 2024 that AI-generated voices count as "artificial or prerecorded voice" under the TCPA, so outbound calls or texts with them need prior consent | Our inbound AI answering is a different case from outbound AI calling. **No outbound AI calls** in any package. Check the current text of the ruling and any 2025 to 2026 changes (I recall the one-to-one consent rule for lead generators was struck down in 2025 and revocation rules changed; unverified) |
| **Texting consent** | A reply to someone who just called or texted the business is generally treated as responding to their inquiry; marketing texts need written consent | Missed-call text is a one-time reply to that caller, with STOP wording and no marketing. Review-request and follow-up texts need prior consent from that customer. A lawyer should confirm |
| **A2P 10DLC** | US carriers require brand and campaign registration for business texting from local numbers; Twilio charges one-time brand and campaign vetting fees plus a monthly campaign fee; approval takes days to weeks. Toll-free numbers have a separate verification | Each client is its own brand; register under the **client's** legal business, in a Twilio subaccount per client, separate from the outreach account. Get the exact fees and times from Twilio's page |
| **AI disclosure** | Several states and the California BOT Act require telling people when they talk to a bot in some settings; the kit already says it is an AI [L] | Keep the disclosure on chat, text and voice |
| **Reviews** | Google bans review gating; the FTC's 2024 rule bans fake and suppressed reviews | Ask everyone; never write reviews for clients |
| **Email** | CAN-SPAM: honest sender, unsubscribe in marketing mail | Reports go to the owner only |
| **Payments** | Taking customers' money for a client can make us a payment facilitator | Use the client's own Stripe account; we never hold funds |
| **Liability** | If our AI promises a price or an appointment the owner cannot keep, or we text someone who opted out, who pays | The agreement should say the client owns their number, consent and customer data, we run the tool as their processor, the AI never quotes unwritten prices (already in the kit), and there is a cap on our liability. Lawyer to write |

### 2.4 Market evidence I could not gather

No competitor price points (GoHighLevel agencies, Scorpion, Thryv, Podium, Housecall Pro, Jobber, Workiz, Rosie, Smith.ai and others) and no Reddit threads (r/HVAC, r/smallbusiness, r/agency, r/gohighlevel, r/n8n) were retrieved. The local `RESEARCH.md` is the only market evidence, and it notes that Reddit blocked the research tools in October too. Treat all "Charge" numbers above as unvalidated.

---

## 3. How the add-ons slot into the three packages

| | **Launch** $1,200 + $79/mo | **Premium** $3,500 + $149/mo | **Signature** $7,500 + $299/mo |
|---|---|---|---|
| Already promised in the packages | booking bot, missed-call text-back, instant quote page | walkthrough videos, lead follow-up, extra pages | explorer and walkthroughs per listing |
| Add as included | A missed-call text-back + owner alert; C quote page; D call-back via Cal.com | B weekly owner report; E review requests and reply drafts; I Sheet sync | B report per listing; D showing scheduling; A text-back; lead follow-up for listing enquiries |
| Sold separately | G AI answering | G AI answering; F profile care | G AI answering; F profile care |
| Our running cost at typical use | about $5 to $20 plus the assistant (cents to a few dollars; worst case $240) | about $10 to $30 | about $10 to $35 |

Notes:
- **Launch margin:** $79 minus text-back (under $15) minus assistant (cents to a few dollars) leaves most of it, but the assistant's worst case at the cap is $240 a month `[L]`. Keep the cap, and cap text-back per month too.
- **Real estate** agents want listing-inquiry capture, showing booking and a per-listing report more than trade-style text-back; their calls are mostly on mobile and personal numbers, so text-back needs the agent's own forwarding.
- G is outside the packages on purpose: its cost scales with minutes and it carries the most risk.

---

## 4. Ranked top 8 to productize first

Ranking weighs: money and retention for us, cost to serve, setup effort, legal risk, and how much of it the kit already does.

| # | Add-on | Why this rank | Charge `[est]` | Cost to us | Blocker |
|---|---|---|---|---|---|
| 1 | **Missed-call text-back + instant owner alert** (A) | Already promised in Launch; the clearest "phone rings less, jobs come" story; costs under $15 | in Launch; $39 to $49 alone | about $3 + 10DLC | 10DLC registration; Markus's yes to auto-sending; agreement clause |
| 2 | **Weekly owner report** (B) | Cheap, no legal risk, makes the $79 to $299 visible and cuts churn; data already exists in the kit | in Premium; $19 alone | about $0.20 | deploying the kit and a Resend key |
| 3 | **Instant quote page + deposit/payment link** (C) | Already promised in Launch; direct revenue for the client; no running cost | in Launch | $0 | owners' price tables; client's own Stripe |
| 4 | **Call-back scheduling** (D) | An afternoon of work on the existing Cal.com and webhook | included | $0 | none |
| 5 | **Review requests + AI reply drafts** (E), with Google profile care (F) as the paid service | What owners say they pay for (`RESEARCH.md`); drafts-only fits the approve-first rule | $49; F $99 to $199 | under $3 | consent text; Google API access unverified |
| 6 | **AI after-hours answering + call summaries** (G, H) | Biggest line per client but $34 to $58 a month cost, minutes scale, highest legal risk; pilot with one friendly client first | $149 to $249 + overage | $34 to $58 | recording and AI disclosure wording, vendor choice, lawyer |
| 7 | **CRM / Sheet / calendar sync** (I) | Clients ask; our own webhook costs nothing; Zapier per client would not | $29 + $200 setup | $0 | which CRMs; n8n licence only if used |
| 8 | **Call tracking numbers + monthly call report** (J) | Cheap on the same Twilio plumbing as #1; shows owners where calls come from | $19 to $29 | about $2 | do after #1 |

---

## 5. Decisions that are Markus's

1. **Automatic texting.** Allow the kit to send the missed-call text on its own once a client has agreed in writing? That reverses the kit's "never sends anything" rule and needs an agreement clause. Without it, #1 and part of #5 cannot work.
2. **Twilio setup.** One Twilio account with a subaccount per client for client numbers, kept separate from the outreach caller account. Each client registers its own 10DLC brand. He sets up the account and puts keys in the Keychain himself; no key is requested here.
3. **AI answering.** Pilot with one client, which vendor (ElevenLabs, Vapi or Retell), and the recording rule (disclose on every call; recording off by default). Outbound AI calls stay out.
4. **Prices and bundling.** Which of A to J are included in each tier versus sold alone, and the figures above (all my estimates).
5. **Lawyer.** One read of the agreement, the AI and recording disclosure, and the text consent wording before the first paying client.
6. **Small spends.** 21st.dev Builder $6/mo, Spline Hobby $12/mo. Not needed for the first sites; he says yes if a client earns it.
7. **Second research pass.** The web tools must be working to finish: 10DLC fees, the TCPA and state recording texts, the n8n licence, Google Business Profile API rules, competitor prices and Reddit evidence. Approve a re-run when they are back.
8. **Build order.** Whether #1 to #4 go into the kit next, and whether the three-plan change to `agreement.mjs` goes first.

## 6. Checks to do before relying on this

- Twilio A2P 10DLC fees and approval times.
- FCC February 2024 AI-voice ruling and any 2025 to 2026 TCPA rule changes.
- NJ, PA, FL, TX recording statutes.
- n8n Sustainable Use Licence: https://github.com/n8n-io/n8n/blob/master/LICENSE.md.
- Whether ElevenLabs, Vapi or Retell allow an agency to resell (none of the three pricing pages said).
- Google Business Profile API access and review-solicitation policy.
- Spline commercial-use terms and Hana pricing; 21st.dev commercial-use terms.
- Resend free-tier limits.
- Spot-check every `[V]` figure against the live page (a small model summarised each).
