# Missed-call text-back (design)

Status: **designed, not built or switched on.** Nothing is texted to anyone until the keys below exist and Markus turns it on for a client.

## What it does
A customer calls a trade business and nobody picks up. Within a minute they get one text from the business's own number:

> Sorry we missed your call, this is {Business}. Tell us what you need, or get a price here: {site}/quote/ . {Owner} will call you back.

Their reply (or a quote request from that link) goes through the same path as a website lead: kit `/api/lead`, then JARVIS's feed (`bridge/hub/sitekit.mjs`), then a P1 item on Needs with a drafted reply for Markus to send. The text-back itself is the only automatic message, it is fixed wording (no prices, no promises), and it is sent once per caller per 24 hours.

## Provider: Twilio
- One Twilio number per client, set as the number on the site and listings (or the client's existing number forwarded to it, so a ring that goes unanswered ends at Twilio).
- Twilio Voice webhook on the number calls a kit function (`/api/missed-call`, to be built): it rings the owner's cell with `<Dial timeout="20">`; when the dial status is `no-answer`, `busy` or `failed`, it sends the text with the Messages API.
- The function checks Twilio's request signature with the auth token, ignores callers with blocked or private numbers, and skips anyone who has texted STOP (Twilio tracks this; the function also honours it).
- Compliance: US texting from a local number needs **A2P 10DLC** registration (brand plus a "customer care" campaign), which takes a few days. The text is a reply to the caller's own call and includes the business name; the client's privacy page already says calls and texts are used only to respond.

## Keys needed (Needs Markus, one item: `sites:textback-keys`)
| Key | Where to get it | Stored in |
| --- | --- | --- |
| `TWILIO_ACCOUNT_SID` | console.twilio.com, Account Info box on the home page | kit's Netlify environment variables |
| `TWILIO_AUTH_TOKEN` | same box (click to reveal) | kit's Netlify environment variables |
| `TWILIO_FROM_NUMBER` (per client) | console.twilio.com, Phone Numbers, Manage, Buy a number (SMS and voice capable) | the client's record in the kit (admin API), not a file |
| A2P 10DLC brand and campaign | console.twilio.com, Messaging, Regulatory Compliance | Twilio (no key; approval status only) |

Cost, roughly: about $1 a month per number plus about 1 cent per text sent or received, plus a one-off registration fee.

No key goes in a file, in git or in a Needs item. JARVIS only lists where to get them.

## Build steps once the keys exist
1. `kit/netlify/functions/missed-call.mjs`: signature check, dial-status switch, one text per caller per day, an event on the feed (`type: 'missed_call'`) so Needs shows it.
2. Per-client switch `features.textback` in `kit/lib/clients.mjs`, on only for the follow-up package.
3. `sitekit.mjs`: turn `missed_call` events into a P1 item with the number and a suggested call-back note.
4. Test with Twilio's test credentials (no real texts), then one real text to Markus's own phone before any client.
