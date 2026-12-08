/**
 * The owner's approve page for a drafted follow-up: /d/<token>, from the link in the email.
 *
 *   GET  /d/<token>        the enquiry or call, the reply already written (editable), and ways to send it
 *                          from the owner's own email, phone or clipboard
 *   POST /d/<token>/done   "I sent it" or "Don't send this", with whatever wording they ended on
 *
 * The kit sends nothing to the customer. Reading the page changes nothing (mail scanners open links);
 * only the POST does. The token is the only key, 32 random hex characters, and the page is kept out of search.
 * One small inline script rebuilds the mail and text links as the owner edits; its hash is the only script the
 * page's policy allows, and everything works without it using the draft as written.
 */
import { createHash } from 'node:crypto'
import { getDraft, putDraft } from '../../lib/drafts.mjs'
import { store } from '../../lib/store.mjs'
import { esc } from '../../lib/mail.mjs'

const SCRIPT = `(function(){var s=document.getElementById('subject'),b=document.getElementById('body'),m=document.getElementById('mail'),t=document.getElementById('text'),c=document.getElementById('copy');
function up(){var q=encodeURIComponent;if(m)m.href='mailto:'+m.dataset.to+'?subject='+q(s.value)+'&body='+q(b.value);if(t)t.href='sms:'+t.dataset.to+'?&body='+q(b.value)}
s.addEventListener('input',up);b.addEventListener('input',up);up();
if(c&&navigator.clipboard){c.hidden=false;c.addEventListener('click',function(){navigator.clipboard.writeText(b.value).then(function(){c.textContent='Copied'})})}})()`
const HASH = createHash('sha256').update(SCRIPT).digest('base64')
const CSP = `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${HASH}'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`
const HEADERS = { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' }

const page = (title, body, status = 200, script = '') =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>body{margin:0;font:17px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#16181d;background:#f6f7f9}main{max-width:40rem;margin:0 auto;padding:1.4rem 1.1rem 4rem;background:#fff;min-height:100vh}
h1{font-size:1.5rem;line-height:1.2;margin:.2rem 0 .6rem}label{display:block;font-weight:600;margin:1.1rem 0 .3rem}input,textarea{width:100%;box-sizing:border-box;font:inherit;padding:.65rem .75rem;border:1px solid #9aa1ab;border-radius:.4rem;min-height:46px}textarea{min-height:16rem;line-height:1.5}
.row{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem}.btn,button{font:inherit;font-weight:700;background:#1f4fbf;color:#fff;border:0;border-radius:.45rem;padding:.75rem 1.2rem;min-height:48px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;box-sizing:border-box}
.alt{background:#fff;color:#1f4fbf;border:2px solid #1f4fbf}.quiet{background:#fff;color:#4b5260;border:1px solid #9aa1ab;font-weight:600}.note{background:#eef4ff;border-radius:.5rem;padding:.8rem 1rem;margin:.8rem 0}.warn{background:#fff3e0;border-radius:.5rem;padding:.8rem 1rem;margin:.8rem 0;font-weight:600}
.small{font-size:.9rem;color:#4b5260}ul{padding-left:1.2rem;margin:.3rem 0}hr{border:0;border-top:1px solid #dde1e7;margin:1.6rem 0}pre{white-space:pre-wrap;font:inherit;background:#f6f7f9;border-radius:.4rem;padding:.8rem 1rem}</style></head>
<body><main>${body}</main>${script ? `<script>${script}</script>` : ''}</body></html>`,
    { status, headers: HEADERS },
  )

const notFound = () => page('Link not found', "<h1>This link isn't valid</h1><p>Check the link in your email.</p>", 404)
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

/** Whether the call this draft is about still stands as drafted. */
async function callNotice(d) {
  if (!d.bookingUid) return ''
  const b = await store('bookings').get(d.bookingUid, { type: 'json' })
  if (!b) return ''
  if (b.status === 'cancelled') return 'This call was cancelled, so there is nothing to send.'
  if (!d.ref.endsWith(`:${b.start}`)) return 'This call was moved to another time, so this message is out of date. A new one has been prepared.'
  return ''
}

async function view(d) {
  const kind = { lead: 'Reply to a new enquiry', booking: 'Confirm a booked call', reminder: 'Reminder for a call', missedcall: 'Text back a missed call', review: 'Ask for a Google review' }[d.kind] ?? 'Follow-up'
  const who = d.to?.name || d.to?.email || d.to?.phone || 'your customer'
  const head = `<p class="small">${esc(d.siteName)} · ${esc(kind)}</p><h1>${esc(who)}</h1>${d.about?.length ? `<ul>${d.about.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}`
  const contact = [d.to?.email && `Email: ${esc(d.to.email)}`, d.to?.phone && `Phone: ${esc(d.to.phone)}`].filter(Boolean).join(' · ')
  if (d.state !== 'pending') {
    return page(
      `${who}: ${d.state === 'sent' ? 'sent' : 'skipped'}`,
      `${head}<p class="note">${d.state === 'sent' ? `Marked as sent on ${esc(day(d.doneAt))}.` : `Skipped on ${esc(day(d.doneAt))}; nothing was sent.`}</p>${contact ? `<p>${contact}</p>` : ''}<h2 style="font-size:1.05rem">The message</h2><pre>${esc(d.sentBody ?? d.body)}</pre>`,
    )
  }
  const notice = await callNotice(d)
  const q = encodeURIComponent
  const mail = d.to?.email ? `<a class="btn" id="mail" data-to="${esc(d.to.email)}" href="mailto:${esc(d.to.email)}?subject=${q(d.subject)}&amp;body=${q(d.body)}">Open in my email</a>` : ''
  const phone = d.to?.phone?.replace(/[^\d+]/g, '')
  const text = phone ? `<a class="btn alt" id="text" data-to="${esc(phone)}" href="sms:${esc(phone)}?&amp;body=${q(d.body)}">Text it instead</a>` : ''
  const call = phone ? `<a class="btn alt" href="tel:${esc(phone)}">Call them</a>` : ''
  return page(
    `${who}: reply ready`,
    `${head}${contact ? `<p>${contact}</p>` : ''}
${notice ? `<p class="warn" role="alert">${esc(notice)}</p>` : ''}
<p class="note">This message is written and waiting. <strong>Nothing has been sent.</strong> Change anything you like, then send it yourself from your own email or phone.</p>
<label for="subject">Subject</label><input id="subject" name="subject" form="done" value="${esc(d.subject)}" maxlength="200">
<label for="body">Message</label><textarea id="body" name="body" form="done" maxlength="5000">${esc(d.body)}</textarea>
<div class="row">${mail}${text}${call}<button type="button" class="quiet" id="copy" hidden>Copy message</button></div>
<hr><p class="small">Once you have sent it, tell us so it is not left hanging.</p>
<form id="done" method="post" action="/d/${esc(d.token)}/done" class="row"><button name="action" value="sent">I sent it</button><button class="quiet" name="action" value="skip">Don't send this</button></form>`,
    200,
    SCRIPT,
  )
}

export default async (req) => {
  const m = new URL(req.url).pathname.match(/^\/d\/([0-9a-f]{32})(\/done)?\/?$/)
  if (!m) return notFound()
  const d = await getDraft(m[1])
  if (!d) return notFound()
  if (!m[2]) return req.method === 'GET' || req.method === 'HEAD' ? view(d) : page('Not allowed', '<h1>Not allowed</h1>', 405)
  if (req.method !== 'POST') return page('Not allowed', '<h1>Not allowed</h1>', 405)
  const text = await req.text()
  if (text.length > 20_000) return page('Too large', '<h1>That was too long</h1>', 413)
  const f = Object.fromEntries(new URLSearchParams(text))
  if (d.state === 'pending' && ['sent', 'skip'].includes(f.action)) {
    d.state = f.action === 'sent' ? 'sent' : 'skipped'
    d.doneAt = Date.now()
    if (f.action === 'sent' && typeof f.body === 'string') d.sentBody = f.body.slice(0, 5000)
    await putDraft(d)
  }
  return new Response(null, { status: 303, headers: { location: `/d/${d.token}`, 'cache-control': 'no-store' } })
}

export const config = { path: '/d/*' }
