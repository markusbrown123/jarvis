/**
 * The live responder on the call sheet: while Markus is on a call, the page turns his microphone
 * into text (the browser's own speech recognition), and offers one to three short replies he can
 * read aloud. Instant canned replies come from keywords; a Claude Haiku reply, streamed through the
 * bridge, replaces them within about two seconds.
 *
 * Nothing is recorded or stored: this module keeps no transcript, and the page keeps it in memory
 * only. Markus makes every call himself; nothing here dials, texts or emails.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TRADES } from './score.mjs'

export const MODEL = 'claude-haiku-4-5-20251001'
const API_URL = () => process.env.RESPONDER_API_URL || 'https://api.anthropic.com/v1/messages'

export const TIERS = [
  { name: 'Starter site', price: 'about $300, one time', say: 'about three hundred dollars, one time', note: 'nothing to pay unless they like the preview' },
  { name: 'Walkthrough video', price: '$500 to $1,500', say: 'roughly five hundred to fifteen hundred dollars' },
  { name: 'Premium explorer site', price: '$1,000 to $5,000', say: 'between one and five thousand dollars, depending on scope' },
]
export const GOAL = 'Get permission to send the preview link (by text or email, wherever they choose) and book a short call through Cal.com.'

/** Keyword topics, in priority order: the first that matches wins. Sent to the page as-is. */
export const TOPICS = [
  { id: 'dnc', label: 'Do not call', re: /(don'?t|do not|never|stop|quit)\s+(you\s+)?(call|calling|contact|phone|bother|text)|take me off|remove (me|my number)|off (of )?(your|the) (call(ing)? )?list|\bdnc\b|cease and desist|report you|harass|unsubscribe/i },
  { id: 'ai', label: 'Robot or recording?', re: /(are you|is this) (a |an )?(robot|bot|\bai\b|recording|recorded|real person|machine|computer)|recording (this|me|the call)|reading (from )?a script|is this (being )?recorded/i },
  { id: 'who', label: 'Who is this?', re: /who('?s| is| are)\s+(this|you|calling)|what('?s| is)\s+(this|it)\s+(about|regarding|for)|what company|where (are you|you) calling from|how did you get (my|this) (number|name)|who am i (talking|speaking)|what do you want/i },
  { id: 'price', label: 'How much?', re: /how much|what('?s| is| does)( it| that| this)?( cost| run)|\bcost\b|\bprice|pricing|what do you charge|how (expensive|pricey)|\bafford|\brates?\b|ballpark|what are we talking/i },
  { id: 'email', label: 'Send me something', re: /(send|shoot|drop)( me| us| it)?( over)?( an?| some| the)? ?(email|e-mail|info|information|something|link|details|brochure)|email me|e-mail me|text me|just send|mail me|\bemail\b/i },
  { id: 'busy', label: "I'm busy", re: /\bbusy\b|bad time|not a good time|wrong time|in the middle of|on (a|the) (job|roof|site|ladder)|can'?t (talk|chat)|(call|ring) (me )?(back|later)|driving|swamped|with a customer|in a meeting|another call/i },
  { id: 'hasSite', label: 'Already have a site', re: /(have|got)( a| an| our| my)?( own)? (web ?site|site|web page|webpage)|we'?ve got a (web)?site|someone (built|made|does|handles|runs) (our|my|the) (web)?site|(my|our) (nephew|son|daughter|cousin|buddy|guy|friend|brother)|(have|got) (a )?(web ?guy|web ?person|web ?designer|agency|marketing (company|guy|person))|site('?s| is) fine/i },
  { id: 'enough', label: 'Plenty of work', re: /enough (work|business|customers|jobs|leads)|referral|word of mouth|booked (out|up)|plenty of work|no need|don'?t need (more|any)/i },
  { id: 'notInterested', label: 'Not interested', re: /not interested|no thanks|no,? thank you|not looking|don'?t need|we'?re good|i'?m good|don'?t want|not for me|not today|\bpass\b|no interest/i },
  { id: 'yes', label: 'Open to it', re: /\b(yes|yeah|yep|sure|okay|alright)\b|go ahead|sounds good|that works|tell me more|i'?m interested|sounds interesting|what is it/i },
]

export const topicOf = (text) => TOPICS.find((t) => t.re.test(String(text ?? '')))?.id ?? null

/** What the page and the model both know about this call. */
export function context(lead, { bookingUrl = null } = {}) {
  const trade = (TRADES[lead.trade]?.label ?? lead.category ?? 'trade').toLowerCase()
  return {
    business: lead.name,
    trade,
    town: lead.city ?? '',
    state: lead.state ?? '',
    site: lead.site?.status ?? 'none',
    siteNote: lead.site?.notes?.[0] ?? '',
    previewReady: !!lead.preview,
    previewLink: lead.preview?.publicUrl ?? null,
    bookingUrl: /^https:\/\//.test(bookingUrl ?? '') ? bookingUrl : null,
  }
}

/** Instant replies per topic: plain, confident, one or two sentences, in Markus's voice. */
export function canned(ctx) {
  const B = ctx.business
  const T = ctx.trade
  const where = ctx.town ? ` around ${ctx.town}` : ''
  const book = ctx.bookingUrl ? "I'll include a link where you can pick a time." : "I'll send a few times to pick from."
  return {
    dnc: [
      "Understood, I'll take you off our list right now. Sorry to bother you, and have a good day.",
      "Absolutely, you won't hear from us again. Take care.",
    ],
    ai: [
      "No, it's me, Markus, a real person. I'm not recording the call, though I do have a tool on my screen that helps me keep notes while we talk.",
      "It's really me. Nothing is being recorded, and I use a notes tool on my screen so I don't forget what you tell me.",
    ],
    who: [
      `It's Markus with Automaton. We build websites for ${T} companies${where}, and I put together a free preview for ${B}.`,
      `Sorry to catch you out of the blue. I'm Markus, I build sites for local ${T} businesses, and I made a quick preview for ${B}. Can I tell you what I found in thirty seconds?`,
      "Your number is on your public Google business listing, that's how I found you. I'll only use it for this call.",
    ],
    price: [
      `The starter site is ${TIERS[0].say}, and you only pay if you like the preview.`,
      `If you want a walkthrough video it's ${TIERS[1].say}, and a full premium explorer site is ${TIERS[2].say}. We'd only talk about those if the starter isn't enough.`,
      `Most ${T} companies start at about three hundred. Can I send the preview first so you can see it before we talk numbers?`,
    ],
    email: [
      "Happy to. What's the best email, or is a text easier? I'll send the preview link there and nothing else.",
      "Sure thing. Is this number good for a text, or do you prefer email? I'll send it right after we hang up.",
      `Will do. After you've looked, want a quick fifteen-minute call to go over it? ${book}`,
    ],
    busy: [
      "Understood, I'll be quick. Can I send you the preview link and call back when you've got a minute?",
      "No problem at all. When's a better time, today or tomorrow? I'll call you then.",
      "Totally fine, I'll let you get back to it. May I text you the preview link so you can look when you're free?",
    ],
    hasSite: [
      `Good, that helps. This isn't a replacement pitch, it's a preview of what ${B} could look like, and you can compare it to what you have.`,
      "That's great. Would it be okay if I sent the preview anyway? If it doesn't beat what you have, just delete it, no hard feelings.",
      'Understood. Most of what we add is after-hours answering and quote requests on top of what a site already does. Worth a thirty-second look?',
    ],
    enough: [
      "That's a good place to be. The site is mostly so people who hear about you from a referral find something that backs it up. Can I send the preview anyway?",
      "Good to hear. I'm not trying to replace that, just make sure the referrals who look you up see something solid. Thirty seconds to look, okay?",
    ],
    notInterested: [
      'No problem at all, thanks for your time. Would it be all right if I checked back in a few months?',
      "Totally understand. If I text you the preview link, would you glance at it when you've got a minute? If not, no worries.",
      "Fair enough. I'll leave it there. Have a good day.",
    ],
    yes: [
      'Great. Is text or email better for the preview link?',
      `Perfect. Once you've looked it over, would you like a short call to go through it? ${book}`,
    ],
  }
}

/** The page's script: the per-call data first, then the shared client code. */
export function clientScript(lead, opts = {}) {
  const ctx = context(lead, opts)
  const data = { ctx, topics: TOPICS.map((t) => ({ id: t.id, label: t.label, re: t.re.source, flags: t.re.flags })), canned: canned(ctx), tiers: TIERS }
  const client = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'responder-client.js'), 'utf8')
  return `const DATA = ${JSON.stringify(data)};\n${client}`
}

export function systemPrompt() {
  return [
    'You help Markus, a real person, during a live phone call with the owner of a local trade business. He reads your suggested replies aloud.',
    'Write 1 to 3 alternative replies to what the owner just said. Each is one or two short, plain, confident sentences (under 35 words), spoken style, first person as Markus. No emoji, no markdown, no quotation marks, no pressure.',
    'Output only the replies, one per line, each line starting with "- ". Nothing before or after.',
    'Goal of the call: get permission to send the preview link by text or email and book a short call. Never push after a no.',
    'Be honest: Markus is a person; the call is not recorded; the preview is built from their public Google listing. Never claim to be Google, never promise rankings or results, never invent facts, prices or links. Quote prices only if asked, using only the tiers given.',
    'If the owner asks not to be called again or to be removed from the list, give only a polite close (one or two replies) that confirms removal, and do not ask anything.',
    'If they say no, accept it gracefully; at most offer to check back in a few months.',
  ].join('\n')
}

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** The user message: call sheet context, the conversation so far, and what was just said. */
export function userPrompt(ctx, turns, last, topic) {
  const site = { none: 'no website', social: 'only a social page', parked: 'a parked placeholder page', broken: 'a site that is not loading', weak: 'a weak site', ok: 'a decent site' }[ctx.site] ?? 'unknown'
  const lines = [
    'CALL SHEET',
    `Business: ${ctx.business} (${ctx.trade}${ctx.town ? `, ${ctx.town}` : ''}${ctx.state ? `, ${ctx.state}` : ''})`,
    `Their web presence: ${site}${ctx.siteNote ? ` (${clip(ctx.siteNote, 120)})` : ''}`,
    ctx.previewReady
      ? `Preview site: built and ready; Markus sends the link ${ctx.previewLink ? `(${ctx.previewLink}) ` : ''}only after they say where (text or email).`
      : 'Preview site: not built yet; do not promise one today.',
    `Prices, only if asked: ${TIERS.map((t) => `${t.name} ${t.price}`).join('; ')}. Starter: ${TIERS[0].note}.`,
    `Booking: ${ctx.bookingUrl ? 'Markus sends a Cal.com link to pick a time' : 'Markus will send a few times to pick from'}.`,
    `Goal: ${GOAL}`,
    '',
    'CONVERSATION SO FAR (O = owner, M = Markus; the microphone cannot always tell them apart)',
    ...turns.slice(-12).map((t) => `${t.who === 'me' ? 'M' : 'O'}: ${clip(t.text, 300)}`),
    '',
    `The owner just said: "${clip(last, 300)}"`,
    topic ? `Keyword hint: ${topic}` : '',
    'Suggest what Markus says next.',
  ]
  return lines.filter((l, i) => l !== '' || lines[i - 1] !== '').join('\n')
}

/**
 * Stream Haiku's replies as plain text chunks to `onText`. Resolves when finished.
 * `signal` aborts it. Throws {status} if the API refuses.
 */
export async function streamReplies({ key, ctx, turns, last, topic, signal, onText, fetchImpl = fetch }) {
  const res = await fetchImpl(API_URL(), {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 220,
      temperature: 0.5,
      stream: true,
      system: systemPrompt(),
      messages: [{ role: 'user', content: userPrompt(ctx, turns, last, topic) }],
    }),
  })
  if (!res.ok || !res.body) throw Object.assign(new Error(`api ${res.status}`), { status: res.status })
  const dec = new TextDecoder()
  let buf = ''
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true })
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line.startsWith('data:')) continue
      try {
        const ev = JSON.parse(line.slice(5))
        if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') onText(ev.delta.text)
      } catch {}
    }
  }
}
