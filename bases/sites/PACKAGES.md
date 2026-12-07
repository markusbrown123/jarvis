# Packages and proposal

Three packages, each a layer on the one before. The **prices are Markus's call** and are not set here; the
numbers below are what each layer costs us, what is real today, and a clearly labelled suggestion he can overrule.
`proposal/tiers.mjs` holds the wording of each package; the proposal and, later, the closer read it, so this file
and what clients are shown cannot drift. Nothing here is sent or charged.

## How this sits with the price ladder in `TIERS.md`

`TIERS.md` is about *what is made*: base site (about $300), walkthrough video ($500 to $1,500), property explorer
($1,000 to $5,000+). The packages here are about *what is switched on around it*, and apply to the first two:

| | Site | Site + Assistant & Booking | Site + Assistant, Booking & Follow-up |
|---|---|---|---|
| Base site (trades) | the $300 site | add-on layer | add-on layer |
| Walkthrough page (agents) | the video and its page | add-on layer | add-on layer |
| Explorer | not sold on its own | not sold on its own | always this package: the explorer ships with all three |

So a trade's choice is among three; an agent's choice is the same three on a walkthrough; an explorer is always the
third (the proposal tool enforces it).

## What is in each

**Site.** Custom design for the trade and town, phone first; tap-to-call and a contact form that sends enquiries
to the owner; copy from what the business's own listing shows, nothing it cannot back up; local-search basics, privacy
and terms; hosting with HTTPS on their domain; unlimited changes before launch and payment only after they approve the
preview. *Not:* assistant, booking, follow-up, running their Google profile or writing their reviews.

**Site + Assistant & Booking.** Everything in Site, plus the kit's assistant (answers only from facts the owner
approves, says it is an AI, takes a name and number when it cannot answer, never states an unwritten price or promise,
always offers a person) and booking into the owner's own calendar through Cal.com, with every enquiry and booking kept in
one place. *Not:* drafted replies, reminders, and it never replaces the phone (the research says many customers dislike an
AI in front of it, and half prefer to phone: `RESEARCH.md`).

**Site + Assistant, Booking & Follow-up.** Everything above, plus a reply drafted for each new enquiry and booking and
a reminder drafted the day before each booked call (join link, time in the customer's zone). Drafts are for the owner to
approve; nothing is sent automatically. *Not:* anything sent without approval, texting or calling for them, review requests
(not built).

The same text, as shown on a proposal, comes from `proposal/tiers.mjs`.

## What each layer costs us

| | Site | + Assistant & Booking | + Follow-up |
|---|---|---|---|
| Generation / build | free (`sitegen/`) | kit config per client: `kit/sites/<id>.mjs` | same |
| Assistant | none | about 1 to 2 cents a reply (Claude Opus 5.5, low effort, `kit/README.md`); capped at 400 replies a day per site, so the worst case is about **$240 a month** (400 × 30 × 2 cents), and a small trade's real use is cents to a few dollars (*estimate*, no live site yet) | same |
| Booking | none | **Cal.com free plan**: $0, unlimited event types and meetings, webhooks included (checked on cal.com/pricing, 2026-12-07). One account per client so bookings land in their own calendar. | same |
| Follow-up drafts | none | none | the same assistant model on the drafting side; cents per draft (*estimate*) |
| Hosting | Netlify free tier at small-business traffic (check the plan first, `kit/README.md`) | same | same |
| Payment | Stripe about 2.9% plus 30 cents (check the account) | same | same |

The caps are why a flat monthly fee on the upper two layers is safe: the worst month is bounded, and the typical month
is a rounding error. What the monthly fee really pays for is hosting, edits, and Markus's and JARVIS's time on the
drafts.

## Prices: Markus's call

Three numbers and one yes/no decide this. Nothing below is final.

1. **One-time price of each package.** His own anchors: base site about $300; walkthrough $500 to $1,500.
2. **Whether the upper two carry a monthly fee.** `RESEARCH.md`: a cheap one-off site "only works with something
   recurring behind it"; the existing kit agreement already supports `monthlyCents` per client and says "no monthly fee" when
   it is 0.
3. **Names.** Working names are the plain descriptions above. The agreement today calls the packages "Launch" and "Premium"; if
   he wants names, they are changed in one place (`proposal/tiers.mjs`) plus the agreement.

*My suggestion, to overrule freely:* Site $300 once with no monthly fee (the cheap, volume offer, as he set it); the
assistant-and-booking layer a modest one-time add on top plus a small monthly, because it carries running cost and
support; follow-up a step above that. I have not put numbers on it: there is no sale yet to measure what trades will pay, and
`TIERS.md` already notes the unknown that decides it (how many calls it takes to close one $300 sale).

## What is real today, and what is not

- **The packages are wired into the site template (2026-12-07):** `sitegen` builds a live site with the layers a package switches on, `kit/tools/ship.mjs` produces the site and the kit record for a client, the kit answers only for what the package includes, and JARVIS drafts follow-up only for the third package (`kit/README.md`, "Shipping a client site"). Tested: `kit/test/clientsite.test.mjs`, `engine/test/ship.test.mjs`, `bridge/test/sitekit-reminders.test.mjs`.
- The assistant, booking webhook, lead capture, reminder drafting and agreement are built and tested in `kit/`; the
  Cal.com test booking passed live (2026-12-06). The kit itself is **not yet deployed** on Netlify.
- `kit/lib/agreement.mjs` has three plans: `launch` (site), `assist` (assistant and booking) and `premium` (those plus follow-up). `PACKAGE_PLAN` in `sitegen/kitconfig.mjs` maps each package to its plan and `ship.mjs` writes it into `admin.json`; the price is per client record.
- **Where follow-up drafts go: decided and built (2026-12-07), see the next section.**
- The closer, manager and public page in `automaton-` still show the old $299/$499/$799 plus monthly; that is the
  "one price ladder" milestone, in another repo, through a worktree branch.

## Where follow-up drafts go (decided 2026-12-07, built, not deployed)

**Decision: each client's drafts go to the client's own owner, by email, on an approve page. Markus's Needs list is the fallback, not the default.** Of the three options:

| Option | Verdict |
|---|---|
| Emailed to the owner, who approves and sends | **Default.** It scales with no step for Markus per lead (he has said too many steps land on him); the owner is the right sender, so the reply is in their voice from their address; the kit never writes to a customer, so nothing is sent in anyone's name. |
| Markus's Needs list | **Fallback**, per client (`followupTo: 'markus'`) or automatic when the owner cannot be emailed yet (no `notifyEmail`, or no Resend key). Fine for a handful of hand-held clients; one P1 item per lead would not survive twenty. His own sites (automaton, walkthroughs) stay on it. |
| A separate approve-and-send page | **Built as the landing place for the email's link**, not a login system: `/d/<token>`, no account, no password. The 32-character token is the key (the same pattern as the agreement page `/c/<token>`), and the page is private, kept out of search. |

How it runs, for a client whose package has follow-up:

1. A visitor leaves details, or books through the client's Cal.com. The kit writes a reply from the business's own written facts (their booking link if they have one, otherwise a question; never a price, a time or a promise that the site has not said) and keeps it under a private link.
2. One email to the owner (not the visitor): who it is, what they wrote, and **Review and send**. It is blind-copied to `KIT_COPY_TO` (Markus's business Gmail) if set, so he sees everything without being in the loop.
3. The page shows the reply, editable, with **Open in my email**, **Text it instead** (when there is a phone) and **Call them**, built from whatever they edited, and **Copy message**. Nothing has been sent until the owner sends it from their own email or phone; then **I sent it** (or **Don't send this**) records it and keeps their final wording. Opening the page changes nothing, so mail scanners that preview links do no harm.
4. A confirmation is drafted when a call is booked (and again, for the new time, when it is moved; none when cancelled), and the reminder is drafted at 09:00 the day before (an hourly scheduled function, `netlify/functions/followup-sweep.mjs`), each once. A page opened after the call was cancelled or moved says so.
5. If the owner's email does not go through, the hourly pass retries (three tries in all); then it goes on Markus's Needs list as a P1 with the reply and the customer's number, so no enquiry is lost.

JARVIS reads each site's route from the feed and drafts only for `markus`-route sites; for owner-route sites it only logs that the reply went to the owner (`kit/bridge-patch/followup-route.patch`, applied to `bridge/hub/sitekit.mjs` in the working tree and tested).

**What it costs:** Resend's free plan is 3,000 emails a month and 100 a day, $0 (resend.com/pricing, checked 2026-12-07); the paid Pro plan is $20 a month for 50,000. One email per enquiry plus one per booking confirmation and one per reminder is about three per booked lead, so the free plan covers dozens of clients. No model call is involved: the wording is a template, so a draft costs nothing.

**What is not decided or built:**
- The client-facing Telegram Markus asked for (Dec 6) is a second channel for the same drafts and needs a bot token only he can make; the email route does not depend on it.
- The email is sent from a domain Markus verifies in Resend (e.g. `leads@automaton.llc`); his business Gmail cannot be the sender, but it can be `KIT_COPY_TO`.
- The templates are deliberately plain. A model-written reply, in the owner's voice from their past emails, is a later upgrade once a real client shows what they edit.
- Reminders use the kit's one owner time zone (`KIT_OWNER_TZ`); a client in another zone needs a per-client zone on the record.
- Tested: `kit/test/drafts.test.mjs` (route, email, page, escaping, bookings, reminders, retries, feed), `bridge/test/sitekit-reminders.test.mjs`, and `kit/tools/draft-browser-check.mjs` (real Chrome at 1440 and 390: link in the email, edits flow into the mail and text links and the clipboard, CSP allows only the page's own script, "I sent it" sticks; 21 checks pass). Nothing deployed, no email sent.

## The proposal

One page, made from a small JSON file (`proposal/example.json`, fictional business): who it is for, what we noticed (only
facts we are given, never invented), what they get and do not get, price, four steps, what we need from them, valid for 14 days.
It refuses to run without prices, a valid package and a contact, and an explorer proposal without the full package.

```
node proposal/proposal.mjs --data proposal/example.json     # writes out/proposals/<id>.html; Print > Save as PDF
node --test proposal/proposal.test.mjs
```

Checked: each package prints on exactly one US Letter page (PDF page count 1), reviewed from screenshots. Samples for the
three packages with the $300 base price filled in as a stand-in are in `out/proposals/` (not in git). The $300 on the
samples is only Markus's stated base price, not a decision about the upper packages. The proposal is a summary; the
agreement the client accepts online (`kit/lib/agreement.mjs`) is the contract, and a lawyer should read it once
(`kit/README.md`) before the first real client.
