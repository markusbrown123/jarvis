# Meetings: Cal.com or Calendly

For booking discovery calls and walkthrough demos straight from the sites, with a webhook so
JARVIS can draft the follow-up. Researched 2026-10-26 from search-engine extracts of the
vendors' own pages (cal.com and calendly.com themselves couldn't be loaded from the machine
that did it). Anything marked *unconfirmed* needs a look at the live page.

## Decision: Cal.com

Embeds and webhooks work on its free plan, and its booking webhook carries the attendee and
their form answers with no follow-up API call. Calendly needs a paid plan (Standard and up) for
webhooks. Cal.com also still connects Apple/iCloud calendars; Calendly stopped new iCloud
connections in August 2024. Budget for Cal.com Teams (about $12–16 a user a month) only if a
premium client needs the Cal.com branding removed.

## What the kit relies on

- **Embed**: the event type's Embed generator (inline, floating button, or popup), loading
  `https://app.cal.com/embed/embed.js`; a plain link to the event works anywhere. Fields can be
  prefilled (`?name=&email=`). *The script URL is confirmed only by third-party guides.*
- **Webhook**: Settings → Developer → Webhooks, or per event type. Events `BOOKING_CREATED`,
  `BOOKING_RESCHEDULED`, `BOOKING_CANCELLED`. Header `X-Cal-Signature-256`: HMAC-SHA256 of the
  raw body with the webhook's secret. *The encoding isn't stated in Cal.com's docs; most sources
  say lowercase hex, one shows a `sha256=` prefix* — `kit/netlify/functions/booking.mjs` accepts
  both. There's no timestamp, so repeats are recognised by the booking's `uid`.
- **Payload**: `{ triggerEvent, createdAt, payload: { uid, title, startTime, endTime,
  attendees: [{ name, email, timeZone }], responses: { <field>: { label, value } } } }`.
  *Field names beyond these are unconfirmed; test with a real booking.*

## Checked against Cal.com's source (2026-12-06)

Read from `calcom/cal.com` on GitHub (`packages/features/webhooks/lib/sendPayload.ts`,
`packages/features/bookings/lib/service/RegularBookingService.ts`, `main`), not from a real booking:

- **Body**: `{ triggerEvent, createdAt, payload }`; the payload is the booking event plus `uid`,
  `bookingId`, `status`, `metadata`. Confirmed.
- **Signature**: `X-Cal-Signature-256` is the lowercase **hex** HMAC-SHA256 of the raw body with the
  webhook secret (`createWebhookSignature`); a webhook with no secret sends the literal
  `no-secret-provided`, which the kit refuses. A `X-Cal-Webhook-Version` header is sent too. Confirmed.
- **Attendee zone**: `payload.attendees[].timeZone`, an IANA name, plus `utcOffset` in minutes. Confirmed.
- **Join link**: `payload.metadata.videoCallUrl`, set when the booking has a video location (Cal Video,
  Meet, Zoom). For the webhook, `payload.location` is also set to that link when there is one; for Cal Video
  the form response's location is `integrations:daily` (not a link; the kit skips it). Confirmed.
- **One thing to know**: Cal.com builds `metadata` as `{ ...videoCallUrl, ...reqBody.metadata }`, so metadata
  the booker sends can overwrite the link. The kit therefore leaves a join link on an unfamiliar host out of
  the reminder draft and says so on the Needs item (`knownJoinLink` in `kit/lib/reminders.mjs`).
- Still unconfirmed until a real booking: that **your** event type's location (Cal Video by default) puts the
  link in `metadata.videoCallUrl` on `BOOKING_CREATED` itself and not only on a later event.

### The real test (once the Cal.com account exists, ~10 minutes)

1. Do the Cal.com steps in `kit/README.md` (event type "Discovery call", location Cal Video, webhook to
   `/api/booking?site=automaton`, secret = `CAL_WEBHOOK_SECRET`).
2. Book it yourself from the live page as a test guest, with a second email address and a time zone
   different from yours (pick another zone in Cal.com's picker).
3. `KIT_URL=… KIT_ADMIN_KEY=… node kit/tools/check-booking.mjs` — every line should say PASS, and the drafted
   reminder should show the call in the guest's zone and yours, with the join link. Rerun after a
   reschedule and after a cancel (a cancelled call drafts nothing: `node kit/tools/reminders.mjs --all`).
4. Optional, for the raw body: if Cal.com's webhook page lets you copy a delivery, save it as `body.json` and
   run `node kit/tools/check-booking.mjs --payload body.json`.
   `kit/test/fixtures/cal-booking-created.json` is a stand-in built from the source above, not a capture.
5. Cancel the test booking afterwards so no test guest stays on the calendar.

## Calendly, for reference

Webhooks on Standard ($10/seat/month yearly) and up, created through the API only
(`POST https://api.calendly.com/webhook_subscriptions`, event `invitee.created`), signed with
`Calendly-Webhook-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body">`. Embeds by
`assets.calendly.com/assets/external/widget.js`. Google, Outlook and Exchange calendars.

## Sources

- https://github.com/calcom/cal.com/blob/main/packages/features/webhooks/lib/sendPayload.ts
- https://github.com/calcom/cal.com/blob/main/packages/features/bookings/lib/service/RegularBookingService.ts
- https://hookdeck.com/webhooks/platforms/guide-to-cal-com-webhooks-features-and-best-practices
- https://cal.com/pricing · https://cal.com/faq · https://cal.com/help/webhooks
- https://cal.com/docs/developing/guides/automation/webhooks
- https://cal.com/docs/api-reference/v2/webhooks/create-a-webhook
- https://cal.com/help/embedding/embed-instructions · https://cal.com/help/embedding/prefill-booking-form-embed
- https://cal.com/blog/the-benefits-of-upgrading-to-cal-com-s-team-plan
- https://calendly.com/pricing · https://calendly.com/help/webhooks-overview · https://calendly.com/help/icloud-overview
- https://developer.calendly.com/api-docs/overview/webhooks/webhook-signatures
- https://developer.calendly.com/api-docs/69c58da556b61-webhook-payload
