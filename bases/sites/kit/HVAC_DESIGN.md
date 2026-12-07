# Kit design note: the Front Desk modules

Companion to `../SERVICES_HVAC.md` (what is sold and at what price). This note is what to build in the kit, in what order, and the rules each module keeps. Written 2026-12-07. Nothing here is built except the options page; the rest is a plan.

## Principles (carried from the kit)

- Answers only from the owner's written facts; never states an unwritten price or promise.
- Says it is an AI on every channel (chat, text, call).
- Nothing reaches a customer unless the client's record says it may: `features.autosend` on **and** the client's texting registration `approved`. Otherwise the same content is a draft on the owner's `/d/<token>` page, as today.
- One client = one record, one Twilio subaccount, one Cal.com account, one Stripe account (the client's, so we never hold funds). No code change or deploy per client.
- Keys live in the environment or Keychain, never in a file or in page code; the page calls a function.
- Every send and every model call is metered per client, so Markus sees cost against the fee.

## Modules

| Module | New files | Depends on | Notes |
|---|---|---|---|
| **Options page** | `sitegen/options.mjs`, `sitegen/options.test.mjs`, `tools/options-browser-check.mjs`, `tools/hvac-options-sample.json` | the built `/quote/` page | **Done.** Post-build step (reads the site's own quote page for head, header, footer; writes `options/index.html` and two assets; refuses a menu with a missing price; sample flag shows a label; no inline script or style so the strict CSP holds; posts an `OPTION REQUEST` to `/api/lead`). Wiring into `ship.mjs` is a follow-up in files other jobs are editing. |
| **Triage** | `lib/triage.mjs`, `netlify/functions/triage.mjs`, `test/triage.test.mjs` | `lib/bot.mjs` model wrapper | Channel-neutral: web chat, text and voice all call it. See below. |
| **SMS channel** | `netlify/functions/sms.mjs`, `lib/consent.mjs`, `test/sms.test.mjs` | `lib/textback.mjs` (`twilioSignature`, `signatureOk`, `callerPhone`), triage | Twilio inbound message webhook `/api/sms?site=<client>`. Signature checked; conversation state keyed by a salted hash of the number; STOP/HELP/START handled before anything else; consent ledger in `lib/consent.mjs`. |
| **Auto-send text-back** | extends `lib/textback.mjs`, `netlify/functions/missed-call.mjs` | SMS channel | Today it drafts. With `autosend` and approved registration it sends one text, once per caller per 24 hours, plus the owner alert. |
| **Review requests** | `lib/reviews.mjs`, `netlify/functions/review.mjs`, `test/reviews.test.mjs` | consent, mail | Owner page `/r/<token>` (same private-token pattern as `/d/<token>`): "job done" form takes name and email or phone, sends the Google review link to every customer entered, never filters by sentiment, no incentive wording. |
| **Maintenance plans and campaigns** | `lib/plans.mjs`, `netlify/functions/plan-sweep.mjs`, `test/plans.test.mjs` | consent, mail, the follow-up sweep pattern | Roster of plan members with next-due date; scheduled daily pass (like `followup-sweep.mjs`); spring (cooling) and fall (heating) windows per client; email first (Resend), text only to people with a recorded text opt-in. |
| **Monthly report** | `lib/report.mjs`, `netlify/functions/report-sweep.mjs`, `test/report.test.mjs` | store, mail | Reads leads, bookings, missed calls, triage results, reviews asked, reminders sent for the calendar month; model writes three sentences and one suggestion from those counts only; Resend to the owner. Also stores our own cost lines (from the meter) in a separate admin-only report for Markus. |
| **Meter and caps** | `lib/usage.mjs` | store | Counts per client per month: model replies, text segments in and out, call minutes. Caps (default 1,500 replies, 2,500 segments): at a cap, stop auto-replying, fall back to drafts, alert owner and Markus. |

## Triage design

Input: the customer's message and the conversation so far, the client's `triage` settings. Output (JSON, validated):

```
{ priority: 'safety' | 'emergency' | 'same_day' | 'routine',
  category: 'no_heat' | 'no_cool' | 'water_leak' | 'noise_smell' | 'install_quote' | 'maintenance' | 'other',
  summary: '≤ 240 chars for the owner',
  missing: ['address', 'phone'],           // what to ask next, one at a time
  reply: '≤ 320 chars to the customer',
  book: true | false }
```

1. **Safety pre-filter, no model.** A fixed word and phrase list (gas smell, "smell gas", carbon monoxide or CO alarm or detector going off, smoke, burning smell, sparks) returns `priority: 'safety'` and the **fixed** reply: leave the house, call 911 or the gas company from outside, we will call you back; owner alert goes out at once. The model never writes this reply. The list is checked with tests and is extended, not shrunk, by owners.
2. **Model classification** for everything else, with the client's emergency rules as context (for example: no heat with an outdoor temperature at or below a set number, no cooling above one, anyone elderly, ill or an infant at home, a water leak). The model is told: never diagnose, never quote a price or an arrival time the facts do not give, ask for the address and a phone number, one question per turn.
3. **Fallback.** If the model errors or refuses, mark `priority: 'emergency'` when the words "no heat" or "no cool" appear, otherwise `same_day`, and take name and number. No customer is ever left without an answer.
4. **Owner alert**: a short text or email: priority, category, summary, the customer's number, and the booking link. Emergencies and safety go as text if the owner's mobile is on file, email always.
5. **Voice** later calls the same `/api/triage` as a tool from the voice platform; the transcript summary goes to the same feed.

Tests (stand-in model, no key): every safety phrase; "no heat, baby at home" is an emergency; a refusal or model error still yields a reply and a priority; the model's reply cannot contain a dollar amount that is not in the facts (checked in code, falling back to a no-price template); caps; the owner alert text.

## Client record additions

```
features: { triage, autosend, reviews, plans, report, voice }     // all off by default
twilio:   { subaccountSid, number, campaign: 'none' | 'pending' | 'approved' }
triage:   { emergencyRules: [...], ownerMobile, afterHoursOnly, transferTo }
caps:     { replies: 1500, segments: 2500 }
```

Existing switches (`assistant`, `booking`, `followup`, `textback`) keep meaning what they mean. `autosend` only has effect when `twilio.campaign === 'approved'`.

## Consent and texting rules (lawyer to confirm)

- A text to someone who just called or texted the shop is a reply to their enquiry: one message, says who it is, has STOP wording, no marketing.
- Review requests and reminders go only to customers the owner records as having agreed (source and date kept in the consent ledger); email is the default channel for campaigns.
- STOP is honoured on every channel for that number across all sends.
- Calls: recording off by default; the greeting says it is an AI assistant; no outbound AI calls.
- Reviews: ask everyone, never gate, never reward, never write reviews for clients.

## Build order and tests

Mirrors `../SERVICES_HVAC.md` section 6: options page (done), wire into `ship.mjs`, triage, monthly report, review and plan pages (draft-only), then the Twilio text channel (blocked on the Twilio login, registration and Markus's yes), then the voice pilot. Each module ships with `npm test` coverage in `kit/test/` and, where it has a page, a Playwright check in `kit/tools/` that drives it in real Chrome at 1440 and 390.

## Open questions

- Voice platform and whether it may be resold under the client's name (reseller terms were not found).
- Whether Cal.com's own Stripe payment option on an event type works on the free plan (not checked); the Payment Link on the options page does not depend on it.
- Per-client time zone for reminders and the report (the kit has one owner time zone today).
