/**
 * The call sheet for a real estate agent or brokerage: for Markus to read before dialling and to
 * record how it went. Plain HTML and forms, no script. Honest by construction: say who you are
 * and why in the first sentence, no price on a first call, never present the sample as their
 * listing, and take "don't call" as final. Calls aren't recorded.
 */
import { callWindow } from '../../../sites/engine/lib/batch.mjs'
import { EXPLORER_LABEL, findings, SAMPLE_LABEL } from './preview.mjs'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const OUTCOME_BUTTONS = [
  ['interested', 'Interested'],
  ['callback', 'Call back at…'],
  ['not_interested', 'Not interested'],
  ['no_answer', 'No answer'],
  ['voicemail', 'Left voicemail'],
  ['wrong_number', 'Wrong number'],
  ['do_not_call', 'Do not call'],
]

export function script(lead) {
  const re = lead.site?.re
  const status = lead.site?.status
  const finding =
    status === 'none' ? "I couldn't find a website for you"
    : status === 'social' ? 'your listing points to a social page rather than a site of your own'
    : status === 'broken' || status === 'parked' ? "your website isn't showing right now"
    : re && !re.video ? "I didn't see any video on your site's home page"
    : re?.fullFloor ? 'you handle full-floor and penthouse listings, which suit a click-through explorer'
    : 'you have some strong listings'
  return {
    opener: `Hi, is this ${lead.name}? This is Markus with Automaton. We make video walkthroughs and click-through building explorers for luxury listings. I'll be quick: ${finding}, so I put together a short preview of what that could look like. It uses a sample home, not your listings. Could I send you the link to have a look? It's free, with no obligation.`,
    questions: [
      'How many listings do you have live right now, and which of them have a video?',
      'Who makes your listing video today, and about what does it cost you per listing?',
      'For full-floor or building listings, how do buyers see the layout before they visit?',
    ],
    objections: [
      ['"We already use a videographer."', 'That works well for hero films. This is the quick walkthrough from the photos you already have, for every listing, and the explorer for buildings. It sits beside the videographer. Can I send the preview?'],
      ['"How much is it?"', "It's priced per listing, and I don't quote on a first call: you see the sample, tell me which listings, and I give you a price in writing."],
      ['"Are those real photos?"', 'The sample is a fictional house made with AI and labelled that way. Yours would be built only from photos you send and have rights to; rooms are shown as they are, and anything AI-made or staged is labelled.'],
      ['"Just send me some info."', 'Happy to. Is this the best number to text, or would you rather email? (Write down which, and only send there.)'],
      ['"Not interested."', 'No problem at all, thanks for your time. Would it be all right to check back in a few months? (If no, mark Do not call.)'],
      ['"Don\'t call me again."', "Understood, I'll take you off our list. Sorry to bother you. (Mark Do not call right away.)"],
      ['"Is this a robot / are you recording?"', "No, it's me, Markus, and the call isn't recorded."],
    ],
    close: "Great. I'll send the link to [number or email they chose] in the next few minutes. When's a good time for a five-minute follow-up after you've looked: tomorrow morning or afternoon?",
    rules: [
      "Say who you are and why you're calling in the first sentence.",
      'Only send the preview where they said you could, and write that down.',
      '"Don\'t call" is final: mark it before you hang up.',
      `The preview's walkthrough and building are demos. Never call them their listing. ${SAMPLE_LABEL}`,
      'Use only photos they send you or have rights to; never take photos from their site or a listing portal.',
    ],
  }
}

/** `previewUrl`: where Markus opens the preview. `outcomeUrl`: where the outcome form posts. */
export function sheet(lead, { batch, previewUrl, outcomeUrl, now = new Date() } = {}) {
  const s = script(lead)
  const w = callWindow(lead, now)
  const reasons = (lead.score?.reasons ?? []).filter((r) => r.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 5)
  const found = findings(lead)
  const tel = lead.phone ? `<a class="call" href="tel:${esc(lead.phone)}">Call ${esc(lead.phoneDisplay ?? lead.phone)}</a>` : ''
  const form = outcomeUrl
    ? `<form method="post" action="${esc(outcomeUrl)}">
  <label>Notes (what they said, where they want the link sent)<textarea name="note" rows="3" maxlength="1000"></textarea></label>
  <label>Call back at (their time) <input type="datetime-local" name="callbackAt"></label>
  <div class="outcomes">${OUTCOME_BUTTONS.map(([v, l]) => `<button name="outcome" value="${v}"${v === 'do_not_call' ? ' class="dnc"' : ''}>${l}</button>`).join('')}</div>
</form>`
    : '<p>Tell JARVIS how it went ("Garcia said yes", "don\'t call Ace again").</p>'
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">
<title>Call sheet: ${esc(lead.name)}</title>
<style>
:root{--ink:#14161a;--soft:#5b6270;--line:#e3e6ea;--bg:#fff;--ok:#0f7a3d;--warn:#a15c00;--accent:#1f5fd6}
@media (prefers-color-scheme:dark){:root{--ink:#eef0f3;--soft:#a3aab6;--line:#2b3038;--bg:#121418;--ok:#5bd38a;--warn:#f0b44c;--accent:#7aa7ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:46rem;margin:0 auto;padding:1.25rem 1rem 3rem}h1{font-size:1.6rem;margin:.2rem 0}h2{font-size:1rem;margin:1.6rem 0 .4rem;border-top:1px solid var(--line);padding-top:1rem}
.meta{color:var(--soft)}.when{font-weight:600;color:${w.open ? 'var(--ok)' : 'var(--warn)'}}
.call{display:inline-block;margin:.6rem 0;padding:.7rem 1.1rem;border-radius:.5rem;background:var(--accent);color:#fff;text-decoration:none;font-weight:600;font-size:1.1rem}
a{color:var(--accent)}blockquote{margin:.4rem 0;padding:.6rem .9rem;border-left:3px solid var(--accent);background:color-mix(in srgb,var(--accent) 7%,transparent)}
li{margin:.25rem 0}dt{font-weight:600;margin-top:.5rem}dd{margin:0 0 .3rem}
form label{display:block;margin:.6rem 0}textarea,input{width:100%;font:inherit;padding:.5rem;border:1px solid var(--line);border-radius:.4rem;background:transparent;color:inherit}
.outcomes{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.6rem}.outcomes button{font:inherit;padding:.55rem .9rem;border-radius:.45rem;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer;min-height:44px}
.outcomes .dnc{border-color:#c0392b;color:#c0392b}
</style></head><body><main>
<p class="meta">Luxury real estate${batch ? ` · batch ${esc(batch.n)}` : ''}${lead.city ? ` · ${esc(lead.city)}, ${esc(lead.state ?? '')}` : ''} · score ${esc(lead.score?.total ?? '–')}</p>
<h1>${esc(lead.name)}</h1>
<p class="when">${w.open ? `Good time to call: it's ${esc(w.theirTime)} there.` : `Not now: it's ${esc(w.theirTime)} there. Next window ${esc(w.next ?? 'Monday')}.`}</p>
${tel}
<p class="meta">Agents are often out at showings: early morning or after 4 pm may reach them more easily.</p>

<h2>Why them</h2>
<ul>${reasons.map((r) => `<li>${esc(r.text)}</li>`).join('')}</ul>

<h2>What we found</h2>
<ul>${found.map((n) => `<li>${esc(n)}</li>`).join('') || '<li>Nothing noted yet.</li>'}</ul>
<dl>
${lead.website ? `<dt>Their site</dt><dd><a href="${esc(lead.website)}" rel="noreferrer noopener" target="_blank">${esc(lead.website)}</a></dd>` : ''}
${lead.mapsUrl ? `<dt>Google listing</dt><dd><a href="${esc(lead.mapsUrl)}" rel="noreferrer noopener" target="_blank">${lead.rating ? `${esc(lead.rating)}★, ` : ''}${esc(lead.reviews ?? 0)} reviews</a></dd>` : ''}
${lead.address ? `<dt>Address</dt><dd>${esc(lead.address)}</dd>` : ''}
</dl>

<h2>The preview we made</h2>
${previewUrl ? `<p><a href="${esc(previewUrl)}" target="_blank" rel="noreferrer">Open the preview</a>: a sample walkthrough and the building explorer. Look through it before you call, so you can describe it.</p><p class="meta">${esc(SAMPLE_LABEL)} ${esc(EXPLORER_LABEL)}</p>` : '<p>Not built yet.</p>'}

<h2>Opening (first 15 seconds)</h2>
<blockquote>${esc(s.opener)}</blockquote>
<h2>If they're open to it</h2>
<ol>${s.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
<h2>What they might say</h2>
<dl>${s.objections.map(([q, a]) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl>
<h2>Close</h2>
<blockquote>${esc(s.close)}</blockquote>
<h2>Ground rules</h2>
<ul>${s.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>

<h2>How it went</h2>
${form}
</main></body></html>`
}
