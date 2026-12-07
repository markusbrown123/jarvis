# Front Desk: the premium service for HVAC and other trades

Written 2026-12-07. Evidence and sources: `research/hvac-software.md`. Cost lines come from `ADDONS_RESEARCH.md` and `PACKAGES.md`. Everything marked **estimate** is mine, not checked against a live client. **Prices below are a recommendation for Markus to approve; nothing is on a proposal, in the agreement or sent to anyone.**

## 1. The gap

The big field-service products (ServiceTitan, Housecall Pro, Simpro, Service Fusion) run the office after a customer is found, and small shops complain they are too heavy, priced by the seat or the add-on, or locked into long contracts (ServiceTitan: $245 to $500 per tech, $5,000 to $50,000 setup, 6 to 12 month onboarding in reviews); the cheap one (ServiceM8) has no phone support and no Android app. None of them builds the website, and the AI answering at the two that have it (Housecall Pro CSR AI, Simpro Pulse) is an unpriced extra.

Automaton's lane is the part in front of the office: the site that gets the call, the 24/7 answer to a no-heat or no-cool message, the priced options, the booking, the review and the maintenance reminder, at a flat monthly price with no seats and no lock-in, working next to whatever the shop already uses to invoice.

## 2. The tier: Front Desk

An add-on that stacks on **Launch** ($1,200 + $79/mo) or **Premium** ($3,500 + $149/mo). Two levels.

| | **Front Desk** | **Front Desk + Voice** |
|---|---|---|
| Monthly, added to the package | **$149/mo** | **$299/mo** ($149 + $150) |
| One-time setup | **$600** | **$900** |
| Launch + this | $228/mo; $1,800 up front | $378/mo; $2,100 up front |
| Premium + this | $298/mo; $4,100 up front | $448/mo; $4,400 up front |
| Terms | 3-month minimum, then month to month, 30 days' notice, no per-user fees | same, plus 300 call minutes included, extra minutes $0.60 |
| Status | Build now (order in section 6) | **Pilot first.** Not sold until one real client has run it for a month |

Setup covers the Twilio number, the carrier text registration (10DLC), the owner's price menu, the emergency rules, test calls and texts, and the owner's training call. The package prices stay as they are; Front Desk upgrades two things Launch already promises rather than repeating them: missed-call text-back becomes a two-way AI conversation, and the instant quote page gains the good / better / best options page.

### What is in it, what each needs, and what the kit already has

Status: **EXISTS** = built and tested in the kit; **STUB** = draft-only or partial; **BUILT TODAY** = finished and tested this session; **NEW** = not built.

| # | Feature | What it does for the owner | Needs | Kit status |
|---|---|---|---|---|
| 1 | **Options page** (good / better / best) | A page with three priced options per job (replace furnace, replace AC, tune-up and plans); the customer picks one and sends it. Prices come only from the owner's menu; nothing is guessed | Site kit; owner's price menu. Optional deposit button = a Payment Link from the **owner's own Stripe account** | **BUILT TODAY**: `sitegen/options.mjs`, 9 tests, 36 browser checks at 1440 and 390 |
| 2 | **Instant quote page** | Choose the job, timing, town; lands in the owner's feed | Site kit | EXISTS (`/quote/`) |
| 3 | **Online booking, deposit option** | Customer books a call or visit into the owner's calendar; optional deposit to hold the slot | Cal.com (free); owner's Stripe Payment Link (client pays Stripe 2.9% + 30 cents, no extra fee for Payment Links). Taking the deposit inside Cal.com itself: not checked | Booking EXISTS; deposit = link on the options page (built today) |
| 4 | **Missed-call text-back** | Caller gets a text within seconds: "Sorry we missed you, what do you need? Reply here or book a time" | Twilio number, 10DLC registration, Markus's yes to automatic sending, an agreement clause, STOP handling | **STUB**: webhook, signature check, draft on the owner's approve page; sends nothing. Auto-send is NEW |
| 5 | **AI front desk by text and chat, with emergency triage** | Answers 24/7 on the site chat and by text; asks what is wrong; sorts it: safety emergency / emergency (no heat, no cool) / same day / routine; texts the owner a short summary with the priority; books or takes name and number. Never quotes a price the owner has not written; says it is an AI | A model (Claude, the kit's assistant); Twilio inbound SMS; the owner's emergency rules (e.g. no heat below a set outdoor temperature, or any vulnerable person at home) | Web chat EXISTS (facts-only, capped). Triage rules, SMS channel and owner alert are **NEW** |
| 6 | **AI voice for no-heat / no-cool calls** (Voice level only) | Answers the owner's missed or after-hours calls, takes the details, offers the booking link by text, transfers an emergency to the owner's number if they allow it | Voice platform (ElevenLabs Agents, Vapi or Retell: not chosen, white-label terms not found); Twilio number; recording off by default; "this is an AI assistant" greeting on every call | **NEW, pilot-gated.** Reuses the same triage engine as #5 |
| 7 | **Review requests** | After each job the owner taps one button; the customer gets a text or email with the Google review link. Asked of every customer, never only the happy ones | Twilio (texts) or Resend (email); the owner's Google review link; consent | **NEW** |
| 8 | **Maintenance-plan reminders and seasonal tune-up campaigns** | Plan members get a reminder when a visit is due; a spring cooling and fall heating campaign goes to past customers who agreed to hear from the shop; the options page sells the plan | The owner's customer list with consent; Resend (email first); Twilio and a marketing-type 10DLC campaign only for customers who opted in to texts; a scheduled function like the existing follow-up sweep | **NEW** (sweep pattern EXISTS in `followup-sweep.mjs`) |
| 9 | **Lead follow-up** | A drafted reply for each new enquiry and booking, a reminder the day before a booked call, approved by the owner on a private page | Resend | EXISTS (`lib/drafts.mjs`, `/d/<token>`) |
| 10 | **Monthly report** | One email on the 1st: leads, bookings, missed calls texted back, emergencies caught, reviews asked, plan reminders sent, and one suggestion | Resend; the kit's stored leads, bookings, missed calls; a model for three sentences | **NEW** (data EXISTS in the feed) |

### What it does not do, on purpose

No dispatch, invoicing, payroll, inventory or technician app: it works alongside ServiceM8, Housecall Pro, QuickBooks or paper. No outbound AI calls ever. It never diagnoses; for a gas smell, a carbon-monoxide alarm, smoke or burning it gives a fixed safety message (leave the house and call 911 or the gas company) and alerts the owner. Everything customers say can be read by the owner.

## 3. Price check against what owners pay now

For a 3-technician residential shop. Public list prices as reported in 2026; they change often (`research/hvac-software.md`).

| What the owner could buy | Monthly | Notes |
|---|---|---|
| ServiceTitan | $735 to $1,500+ (3 techs at $245 to $500; a floor near $1,500 reported) | Plus $5,000 to $50,000 setup and a 12 to 24 month contract |
| Simpro | $750+ (3 users at $250+, reported) | Quote only; Pulse AI receptionist extra, no public price |
| Service Fusion | $208 to $533 | Flat, unlimited users; no website, no AI answering found |
| Housecall Pro | $149 (Essentials, 5 users) to $299 (MAX, 8 users) | Its AI receptionist (CSR AI) is an add-on with no listed price; reviewers report $149 growing to $300 to $400 |
| ServiceM8 | $29 to $149 | Jobs and invoices only; no website |
| AI answering alone | Rosie $49 (messages only) or $149 (with booking); Smith.ai $3 a call after 25 free; Ruby (human) $250 to $1,725 | None builds the site or sells options |
| **Automaton Launch + Front Desk** | **$228** | Site, quotes, options, booking, text-back, AI triage by text and chat, reviews, reminders, report |
| **Automaton Launch + Front Desk + Voice** | **$378** | Adds the AI answering the phone after hours |

Reading: the $149 add-on matches Housecall Pro's own Essentials price and is under any Service Fusion plan; the $228 stack is less than a three-tech ServiceTitan bill at its lowest quoted rate ($735) and costs less than human answering (Ruby from $250) while also being the website. Voice at +$150 is the same price band as Rosie's booking plan but ties to the owner's own site and calendar.

**Why this and not cheaper:** the price must cover our time for a monthly review and support, and the number-registration and carrier risk. **Why not dearer:** a one-truck shop compares it to ServiceM8 at $79 plus the missed jobs. Test with the first two owners; $99 for Front Desk is the fallback if the first five conversations stall on price (Markus's call).

## 4. Margin (monthly, per client)

Typical month for a small shop (estimate: about 40 missed calls, 60 text conversations, 100 review requests, 200 plan reminders, 1,000 text segments, 500 model replies). Costs are public list prices; SMS from Twilio ($0.0083 a segment plus carrier fees of about $0.0035 to $0.0045, so about $0.013), the registered-campaign monthly fee from $1.50 to $10 (use $10), number $1.15 (`ADDONS_RESEARCH.md`, getkanal.com Twilio guide), model about 1 to 2 cents a reply (`kit/README.md`).

| Line | Typical | Worst month (caps hit) |
|---|---|---|
| Twilio number | $1.15 | $1.15 |
| 10DLC campaign (monthly) | $10 | $10 |
| Text segments | $13 (1,000) | $32 (2,500 cap) |
| Model replies and report | $8 (500) | $22 (1,500 cap) |
| Email (Resend free plan), Cal.com, Netlify | $0 | $0 |
| **Our cost** | **about $32** | **about $65** |
| **Margin on $149** | **about $117 (79%)** | **about $84 (56%)** |

One-time: Twilio brand fee $4.50 to $46 and campaign vetting $15, against the $600 setup fee (6 to 8 hours the first time, 2 to 3 after, estimate).

**Voice level**, per `ADDONS_RESEARCH.md` section G: about $0.09 to $0.14 a minute all-in, so 300 included minutes cost about $27 to $43 plus Twilio. Cost about $30 to $50 on the extra $150: margin about $100 to $120 at the included minutes; overage at $0.60 a minute is about 4 to 6 times cost. Voice-platform white-label and reseller terms were **not found**; confirm before pricing is final.

Caps that make a flat fee safe: 1,500 model replies and 2,500 text segments a client a month (the existing daily chat caps stay). At a cap the kit stops auto-replying, falls back to drafts on the owner's page, and alerts the owner and Markus.

## 5. One-page pitch for an HVAC owner

> **Stop losing the no-heat calls you can't pick up.**
>
> When your phone rings while you're under a furnace, most people don't leave a voicemail. They call the next company. Trade surveys say about one call in four goes unanswered, and most of those callers never ring back (those are vendor figures, so let's check your own phone records together instead of trusting mine).
>
> **Front Desk is the part of your business that answers when you can't.** It sits on the new website we build for you and on your phone number:
>
> - **A missed call becomes a text in seconds**: "Sorry we missed you, what's going on?" The customer answers and it talks with them, 24/7, and tells them it's an automated assistant.
> - **Emergencies get sorted.** No heat in January with a baby at home goes to you right away as a priority text. A gas smell or a carbon-monoxide alarm gets a fixed safety message (get out, call 911 or the gas company) and an alert to you. It never diagnoses and never makes up a price.
> - **Priced options, written down.** Your customers pick Good, Better or Best on your site, with your prices next to each one, and send it to you. You decide whether to take a deposit.
> - **Booking, reviews, reminders.** They book a time on your calendar. After each job, one tap sends a review request to every customer. When a tune-up is due, your maintenance-plan members get a reminder before the cold or the heat arrives.
> - **One email a month** shows what came in, what was caught after hours, and what it was worth.
>
> **What it isn't.** It isn't another office system. Keep ServiceM8, Housecall Pro, QuickBooks or your paper: we sit in front of them. It doesn't dispatch your trucks.
>
> **What it costs.** On our Launch site: $228 a month ($149 Front Desk + $79 site care), and $1,800 to start. No per-technician fees, no contract past three months, and you keep your number, your site and your customer list. ServiceTitan charges $245 to $500 per technician; Housecall Pro's own plans start at $149 and its AI answering is extra.
>
> **How it starts.** We register your business with the phone carriers for texting first (it takes a few days to a few weeks), build the site and your price options meanwhile, and switch the texting on the day the carriers approve it. Until then missed calls go to you as a ready-written text you send yourself.
>
> **The math for you:** if one extra job a month is worth more than $228 to you, it has paid for itself. Bring last month's call log and we'll count the missed ones.
>
> Book 15 minutes: https://cal.com/markus-brown-tg4mc0/discovery-call

Drafted for a conversation, not for sending. The $228 and $1,800 follow the recommended price in section 2; change them with it.

## 6. Build order (one sample that demos it: Harbor Line)

The sample is **Harbor Line Heating & Air, a fictional company**, every page labelled a sample. It already has a live site, quote page and chat (`kit/tools/sample-business.json`, `automaton-sample-hvac.netlify.app`). All steps 1 to 5 are free: stand-in model, no Twilio, no sends.

1. **Options page** (good / better / best, with optional deposit link): **done and tested today.** `node --test sitegen/options.test.mjs`; `node kit/tools/options-browser-check.mjs`. Menu for the sample: `kit/tools/hvac-options-sample.json` (made-up prices, labelled).
2. **Wire it into the build**: `ship.mjs` runs `addOptionsPage` when a client record has an options menu; add the nav link and `/options/*` to the page lists in `sitegen.mjs`. Waits until the other jobs' uncommitted `sitegen.mjs` changes are committed; no new design work.
3. **Triage engine** (`kit/lib/triage.mjs`): the safety pre-filter, the priority classes, the owner-alert text, tests with a stand-in model; exposed as `/api/triage` and as the web chat's mode. This is what the sample shows when you type "no heat and the baby is cold". Design in `kit/HVAC_DESIGN.md`.
4. **Monthly report** for the sample from fixture data (labelled sample): one HTML email, from the stored leads, bookings and missed calls.
5. **Review request page and maintenance-plan reminders**, draft-only email first (the owner taps send), reusing the follow-up approve-page pattern.
6. **Text channel live**: Twilio number, 10DLC registration, auto-send behind the per-client switch and caps. Blocked on the Twilio login (held by Connor), the registration paperwork, Markus's yes to automatic sending, and a lawyer's read of the consent wording.
7. **Voice pilot**: one friendly client, one vendor, a month. Only then is Voice put on a proposal.

Demo for the first call: the sample site, the options page, a "no heat" message into the chat, a sample monthly report.

## 7. Decisions that are Markus's

1. **Approve the tier and the prices** (Front Desk $149 + $600; Voice +$150 + $300). Nothing in `proposal/tiers.mjs` or the agreement has been changed.
2. **Automatic texting**: reverses the kit's "never sends anything" rule, needs an agreement clause (`ADDONS_RESEARCH.md` section 5).
3. **Whether to fold a lighter Front Desk into Premium** instead of selling it as an add-on there. Premium already includes lead follow-up, so the add-on overlaps there a little.
4. **A lawyer reading** the AI disclosure, text consent, and review-request wording once before the first paying client.
5. **Voice vendor and reseller terms**: unverified; do not promise Voice before the pilot.

## 8. What was not verified

The GetApp pages could not be opened (the `chrome_*` tools were unavailable in this background session and WebFetch gets 403), so ratings are Markus's pasted figures and reviewer themes come from search summaries; see `research/hvac-software.md`. Competitor prices are list prices from comparison sites. The missed-call statistics are vendor-blog figures. All margin inputs for volume are estimates until a real client runs it. Cal.com's own deposit option and white-label voice terms were not checked.
