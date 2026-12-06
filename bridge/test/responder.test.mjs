// node --test bridge/test/ — the live call assistant on the call sheet.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-'))
process.env.JARVIS_NO_LEADS = '1'
delete process.env.ANTHROPIC_API_KEY
const hub = await import('../hub/store.mjs')
const le = await import('../hub/leadengine.mjs')
const R = await import('../../bases/sites/engine/lib/responder.mjs')
const { open, run } = await import('../../bases/sites/engine/engine.mjs')

const store = open(join(hub.DATA_DIR, 'leads'))
store.putLead({ id: 'pl_R1', name: 'Rivera Roofing', trade: 'roofing', phone: '+16095550111', city: 'Trenton', state: 'NJ', reviews: 30, rating: 4.7, businessStatus: 'OPERATIONAL', stage: 'found', site: { status: 'none', notes: ['No website listed on their Google profile.'] } })
store.save()
await run(store, { shortlistSize: 25, batchSize: 3 })
await le.tick()

const srv = createServer(async (req, res) => {
  if (!(await le.serve(req, res, new URL(req.url, 'http://x').pathname))) (res.writeHead(418), res.end())
})
await new Promise((r) => srv.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${srv.address().port}`

// A stand-in for api.anthropic.com that streams two replies in pieces.
let seen = null
const api = createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    seen = { headers: req.headers, body: JSON.parse(body) }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const ev = (text) => `event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })}\n\n`
    res.write('event: message_start\ndata: {"type":"message_start"}\n\n')
    res.write(ev('- The starter site is about three hun'))
    setTimeout(() => {
      res.write(ev('dred dollars, one time.\n- Can I send the preview first?'))
      res.end('event: message_stop\ndata: {"type":"message_stop"}\n\n')
    }, 20)
  })
})
await new Promise((r) => api.listen(0, '127.0.0.1', r))
process.env.RESPONDER_API_URL = `http://127.0.0.1:${api.address().port}/v1/messages`
test.after(() => (srv.close(), api.close()))

const sheet = le.sheetUrl('pl_R1')
const at = (what) => base + sheet.replace(/sheet$/, what)

test('keywords pick the right topic, and "do not call" beats "not interested"', () => {
  const cases = {
    "I'm not interested, don't call me again": 'dnc',
    'take me off your list': 'dnc',
    'who is this': 'who',
    'how did you get my number': 'who',
    'how much is it': 'price',
    'what do you charge for that': 'price',
    'just send me an email': 'email',
    "I'm busy right now": 'busy',
    "I'm on a roof, call me back": 'busy',
    'we already have a website': 'hasSite',
    'my nephew built our site': 'hasSite',
    'we get enough work from referrals': 'enough',
    'no thanks, not interested': 'notInterested',
    'is this a robot': 'ai',
    'sure, go ahead': 'yes',
  }
  for (const [said, topic] of Object.entries(cases)) assert.equal(R.topicOf(said), topic, said)
  assert.equal(R.topicOf('the weather is nice'), null)
})

test('canned replies cover every topic, are short, and never invent a link or a promise', () => {
  const lead = store.lead('pl_R1')
  const c = R.canned(R.context(lead, { bookingUrl: 'https://cal.com/markus/call' }))
  for (const t of R.TOPICS) assert.ok(c[t.id]?.length >= 1 && c[t.id].length <= 3, t.id)
  for (const [id, list] of Object.entries(c))
    for (const text of list) {
      assert.ok(text.split(/\s+/).length <= 45, `${id}: too long: ${text}`)
      assert.doesNotMatch(text, /https?:|rank|guarantee|#1|first page/i, `${id}: ${text}`)
    }
  assert.match(c.price.join(' '), /three hundred/)
  assert.match(c.price.join(' '), /five hundred to fifteen hundred/)
  assert.match(c.price.join(' '), /one and five thousand/)
  assert.match(c.dnc[0], /take you off our list/)
  assert.match(c.who[0], /Rivera Roofing/)
  assert.match(c.who[0], /Trenton/)
  assert.match(c.ai[0], /not recording/)
})

test('the prompt carries the call sheet, the goal and the conversation, and only a https booking link counts', () => {
  const lead = store.lead('pl_R1')
  const ctx = R.context(lead, { bookingUrl: 'http://evil.example' })
  assert.equal(ctx.bookingUrl, null)
  const p = R.userPrompt(R.context(lead, { bookingUrl: 'https://cal.com/m/x' }), [{ who: 'owner', text: 'how much' }, { who: 'me', text: 'About three hundred.' }], 'send me an email', 'email')
  assert.match(p, /Rivera Roofing \(roofing, Trenton, NJ\)/)
  assert.match(p, /Premium explorer site \$1,000 to \$5,000/)
  assert.match(p, /Walkthrough video \$500 to \$1,500/)
  assert.match(p, /Cal\.com/)
  assert.match(p, /O: how much\nM: About three hundred\./)
  assert.match(p, /The owner just said: "send me an email"/)
  assert.match(R.systemPrompt(), /polite close/)
})

test('the sheet gets the live assistant: script on its own origin, microphone for itself only', async () => {
  const r = await fetch(base + sheet)
  const html = await r.text()
  assert.match(html, /class="live-open"/)
  assert.match(html, /<script src="responder\.js"><\/script>/)
  assert.doesNotMatch(html, /<script(?![^>]*src=)/, 'no inline script')
  const csp = r.headers.get('content-security-policy')
  assert.match(csp, /default-src 'none'/)
  assert.match(csp, /script-src 'self'/)
  assert.match(csp, /connect-src 'self'/)
  assert.equal(r.headers.get('permissions-policy'), 'microphone=(self)')
  const js = await fetch(at('responder.js'))
  assert.equal(js.status, 200)
  assert.match(js.headers.get('content-type'), /javascript/)
  const code = await js.text()
  assert.match(code, /^const DATA = \{/)
  assert.match(code, /webkitSpeechRecognition/)
  assert.doesNotMatch(code, /localStorage|sessionStorage|indexedDB|MediaRecorder|document\.cookie/, 'nothing is stored or recorded')
  assert.equal((await fetch(base + le.sheetUrl('pl_R1').replace(/[0-9a-f]{32}/, '0'.repeat(32)).replace(/sheet$/, 'responder.js'))).status, 404, 'needs the signed link')
})

test('suggest: no Anthropic key answers 503 at once, so the page keeps the instant replies', async () => {
  const r = await fetch(at('suggest'), { method: 'POST', body: JSON.stringify({ turns: [], last: 'how much' }) })
  assert.equal(r.status, 503)
  assert.deepEqual(await r.json(), { error: 'no_key' })
})

test('suggest: streams Haiku replies through, sending the call context and the key', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key'
  try {
    const t0 = Date.now()
    const r = await fetch(at('suggest'), { method: 'POST', body: JSON.stringify({ turns: [{ who: 'owner', text: 'how much is it' }], last: 'how much is it', topic: 'price' }) })
    assert.equal(r.status, 200)
    const text = await r.text()
    assert.ok(Date.now() - t0 < 2000)
    assert.equal(text, '- The starter site is about three hundred dollars, one time.\n- Can I send the preview first?')
    assert.equal(seen.headers['x-api-key'], 'test-key')
    assert.equal(seen.body.model, 'claude-haiku-4-5-20251001')
    assert.equal(seen.body.stream, true)
    assert.match(seen.body.messages[0].content, /Rivera Roofing/)
    assert.match(seen.body.messages[0].content, /The owner just said: "how much is it"/)
    // Nothing the caller said is written into the lead's record.
    assert.doesNotMatch(JSON.stringify(store.reload?.() ?? store.lead('pl_R1')), /how much is it/)
    assert.equal((await fetch(at('suggest'), { method: 'POST', body: '{"last":""}' })).status, 400)
    assert.equal((await fetch(at('suggest'), { method: 'POST', body: 'not json' })).status, 400)
  } finally {
    delete process.env.ANTHROPIC_API_KEY
  }
})

test('outcome from the live page: one tap on Do not call records do_not_call, as JSON; callback still needs a time', async () => {
  // keyCache would otherwise hold the test key; irrelevant here.
  const post = (form) => fetch(at('outcome'), { method: 'POST', headers: { accept: 'application/json' }, body: new URLSearchParams(form) })
  const cb = await post({ outcome: 'callback' })
  assert.equal(cb.status, 400)
  const r = await post({ outcome: 'do_not_call' })
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { ok: true, outcome: 'do_not_call' })
  const st = open(join(hub.DATA_DIR, 'leads'))
  assert.equal(st.lead('pl_R1').outcome, 'do_not_call')
  assert.ok(st.dnc.has?.('+16095550111') ?? true)
})
