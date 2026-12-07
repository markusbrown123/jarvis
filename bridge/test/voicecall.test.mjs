// node --test bridge/test/voicecall.test.mjs — JARVIS phones Markus: only him, not at night, a few a day, no secrets, dry run, fallback and one retry.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-call-'))
delete process.env.JARVIS_CALL_DRY_RUN
const hub = await import('../hub/store.mjs')
const vc = await import('../hub/voicecall.mjs')

const NUMBER = '+13473041258'
const NOON = Date.parse('2026-12-07T17:00:00Z') // 12:00 in New York
const NIGHT = Date.parse('2026-12-07T05:00:00Z') // 00:00 in New York
const cfg = (over = {}) => ({ number: NUMBER, provider: 'elevenlabs', dryRun: false, maxPerDay: 4, retryMinutes: 5, quiet: { start: '23:00', end: '08:00' }, ...over })

function rig({ outcome = 'answered', answer = null, over = {}, at = NOON } = {}) {
  const r = { dialled: [], texts: [], timers: [], at, outcome, answer }
  r.provider = {
    name: 'fake',
    async dial(args) {
      r.dialled.push(args)
      return { id: 'c1', outcome: r.outcome, answer: r.answer }
    },
  }
  r.voice = vc.createVoiceCall({
    notify: async (a) => void r.texts.push(a),
    provider: r.provider,
    now: () => r.at,
    schedule: (fn, ms) => void r.timers.push({ fn, ms }),
    config: () => cfg(over),
    file: join(mkdtempSync(join(tmpdir(), 'jarvis-callstate-')), 'voicecall.json'),
  })
  return r
}
const activityTitles = () => hub.snapshot().activity.map((a) => a.title)

test('the words: links and secrets are never spoken, two sentences at most', () => {
  const said = vc.spoken('The deploy key is sk-live-abcdef123456 and the link is https://x.dev/?t=abc. Open it. Then wait. And more.')
  assert.doesNotMatch(said, /sk-live|https|x\.dev/)
  assert.match(said, /^Sir, the deploy key/)
  assert.equal(said.match(/[.!?]/g).length, 2)
  assert.match(vc.scrub('password: hunter2 and Bearer abc.def and 4111 1111 1111 1111'), /^something I will not read out and something I will not read out and something I will not read out$/)
  assert.equal(vc.scrub('the key to this is a good plan'), 'the key to this is a good plan')
  assert.equal(vc.spoken('Sir, the build failed.'), 'Sir, the build failed.')
})

test('quiet hours are 11pm to 8am New York, summer and winter', () => {
  const q = (iso) => vc.inQuietHours(Date.parse(iso))
  assert.equal(q('2026-12-07T03:59:00Z'), false) // 22:59 EST
  assert.equal(q('2026-12-07T04:00:00Z'), true) // 23:00
  assert.equal(q('2026-12-07T12:59:00Z'), true) // 07:59
  assert.equal(q('2026-12-07T13:00:00Z'), false) // 08:00
  assert.equal(q('2026-07-07T02:59:00Z'), false) // 22:59 EDT
  assert.equal(q('2026-07-07T03:00:00Z'), true) // 23:00
  assert.equal(q('2026-07-07T12:00:00Z'), false) // 08:00
})

test('his spoken answer becomes yes, no, later or an instruction', () => {
  const k = (s) => vc.classifyAnswer(s)?.kind
  assert.equal(k('Yes, go ahead'), 'yes')
  assert.equal(k('nope'), 'no')
  assert.equal(k('not now, ask me later'), 'later')
  assert.equal(k('Roll it back and tell me when it is done'), 'instruction')
  assert.equal(vc.classifyAnswer('  '), null)
})

test('a call is answered, left to voicemail, or unanswered', () => {
  const turn = (role, message, tool_calls = []) => ({ role, message, tool_calls })
  assert.deepEqual(vc.outcomeOfConversation({ transcript: [turn('agent', 'Sir, the build failed.'), turn('user', 'Later')] }), { outcome: 'answered', answer: { kind: 'later', text: 'Later' } })
  assert.equal(vc.outcomeOfConversation({ transcript: [turn('agent', 'Sir', [{ tool_name: 'voicemail_detection' }])] }).outcome, 'voicemail')
  assert.equal(vc.outcomeOfConversation({ transcript: [turn('agent', 'Sir, the build failed.')], metadata: { termination_reason: 'Voicemail detected' } }).outcome, 'voicemail')
  assert.equal(vc.outcomeOfConversation({ transcript: [turn('agent', 'Sir, the build failed.')] }).outcome, 'no answer')
  assert.equal(vc.outcomeOfTwilio({ status: 'no-answer' }).outcome, 'no answer')
  assert.equal(vc.outcomeOfTwilio({ status: 'completed', answered_by: 'machine_start' }).outcome, 'voicemail')
  assert.equal(vc.outcomeOfTwilio({ status: 'completed', answered_by: 'human' }).outcome, 'answered')
})

test('dry run logs the call, dials nothing, texts nothing', async () => {
  const r = rig({ over: { dryRun: true } })
  const out = await r.voice.call({ reason: 'Build finished', message: 'The build has finished. Say yes to ship it.' })
  assert.equal(out.dryRun, true)
  assert.match(out.said, /^Sir, the build has finished/)
  assert.equal(r.dialled.length, 0)
  assert.equal(r.texts.length, 0)
  assert.ok(activityTitles().some((t) => /^Dry run: would phone Markus: Build finished/.test(t)))
})

test('the only number ever dialled is the configured one', async () => {
  const r = rig({ outcome: 'answered', answer: { kind: 'yes', text: 'Yes' } })
  const out = await r.voice.call({ reason: 'Needs you', message: 'The site is ready.', to: '+15551234567', number: '+15551234567' })
  await out.done
  assert.equal(r.dialled.length, 1)
  assert.equal(r.dialled[0].to, NUMBER)
  const bad = rig({ over: { number: 'call my mum' } })
  assert.match((await bad.voice.call({ reason: 'x', message: 'Hello.' })).held, /no valid number/)
  assert.equal(bad.dialled.length, 0)
})

test('answered: outcome on the feed, his answer texted, nothing retried', async () => {
  const r = rig({ outcome: 'answered', answer: { kind: 'later', text: 'Later' } })
  const out = await r.voice.call({ reason: 'Failed job answered', message: 'The import failed. Say retry or later.', urgent: true })
  await out.done
  assert.ok(activityTitles().includes('Call answered: Failed job answered'))
  assert.equal(r.texts.length, 1)
  assert.match(r.texts[0].message, /you said: "Later" \(later\)/)
  assert.equal(r.timers.length, 0)
})

test('no answer: falls back to a text, and only an urgent call is retried, once', async () => {
  const calm = rig({ outcome: 'no answer' })
  await (await calm.voice.call({ reason: 'Calm one', message: 'The report is ready.' })).done
  assert.equal(calm.texts.length, 1)
  assert.match(calm.texts[0].message, /no answer/)
  assert.equal(calm.texts[0].urgent, false)
  assert.equal(calm.timers.length, 0)

  const urgent = rig({ outcome: 'voicemail' })
  await (await urgent.voice.call({ reason: 'Urgent one', message: 'The site is down.', urgent: true })).done
  assert.equal(urgent.texts.length, 1)
  assert.equal(urgent.texts[0].urgent, true)
  assert.match(urgent.texts[0].message, /voicemail/)
  assert.equal(urgent.timers.length, 1)
  assert.equal(urgent.timers[0].ms, 5 * 60000)

  urgent.timers[0].fn()
  await new Promise((res) => setTimeout(res, 20))
  assert.equal(urgent.dialled.length, 2)
  assert.equal(urgent.texts.length, 1, 'the retry does not text again')
  assert.equal(urgent.timers.length, 1, 'and is not retried itself')
})

test('a provider that throws counts as no answer and still texts', async () => {
  const r = rig()
  r.provider.dial = async () => {
    throw new Error('ElevenLabs HTTP 401')
  }
  await (await r.voice.call({ reason: 'Broken provider', message: 'The site is down.' })).done
  assert.equal(r.texts.length, 1)
  assert.ok(hub.snapshot().activity.some((a) => /Broken provider/.test(a.title) && /HTTP 401/.test(a.detail)))
})

test('at night only an urgent call rings; the rest is texted', async () => {
  const r = rig({ at: NIGHT })
  const calm = await r.voice.call({ reason: 'Night calm', message: 'The report is ready.' })
  await calm.done
  assert.equal(calm.placed, false)
  assert.match(calm.held, /quiet hours/)
  assert.equal(r.dialled.length, 0)
  assert.equal(r.texts.length, 1)

  const urgent = await r.voice.call({ reason: 'Night urgent', message: 'The site is down.', urgent: true })
  await urgent.done
  assert.equal(urgent.placed, true)
  assert.equal(r.dialled.length, 1)
})

test('a few a day at most, then texts; the next New York day starts fresh', async () => {
  const r = rig({ over: { maxPerDay: 2 } })
  for (let i = 0; i < 2; i++) await (await r.voice.call({ reason: `Cap ${i}`, message: 'Hello.', urgent: true })).done
  const third = await r.voice.call({ reason: 'Cap 3', message: 'Hello.', urgent: true })
  assert.equal(third.placed, false)
  assert.match(third.held, /already 2 calls today/)
  assert.equal(r.dialled.length, 2)
  r.at += 24 * 3600000
  assert.equal((await r.voice.call({ reason: 'Cap tomorrow', message: 'Hello.', urgent: true })).placed, true)
})

const tick = () => new Promise((res) => setTimeout(res, 220))

test('triggers: an urgent Needs item and a job asked about ring; what was already there at start does not', async () => {
  hub.upsertItem({ id: 'old:urgent', title: 'Old urgent thing', urgent: true, priority: 'P1', state: 'open' })
  const r = rig({ outcome: 'answered', answer: { kind: 'yes', text: 'Yes' } })
  r.voice.watch()
  await tick() // the hub's first push is the baseline
  hub.upsertItem({ id: 'prime', title: 'Prime the baseline', priority: 'P3', state: 'open' })
  await tick()
  hub.upsertJob({ id: 'jarvis:old', source: 'jarvis', title: 'Old job', state: 'running', notify: 'call' })
  hub.upsertItem({ id: 'quiet:item', title: 'Not urgent', priority: 'P1', state: 'open' })
  await tick()
  assert.equal(r.dialled.length, 0)

  hub.upsertItem({ id: 'new:urgent', title: 'Approve the Stripe link', instructions: 'NEED: Say yes to send it to Rivera Roofing. Then wait.', urgent: true, priority: 'P1', state: 'open' })
  await tick()
  assert.equal(r.dialled.length, 1)
  assert.match(r.dialled[0].message, /^Sir, you are needed: Approve the Stripe link\. Say yes to send it to Rivera Roofing\.$/)

  hub.upsertJob({ id: 'jarvis:old', state: 'completed', notify: 'call' })
  await tick()
  assert.equal(r.dialled.length, 2)
  assert.match(r.dialled[1].message, /^Sir, the job Old job has finished\./)

  hub.upsertJob({ id: 'jarvis:u', source: 'jarvis', title: 'Urgent job', state: 'running', notify: 'urgent' })
  hub.upsertJob({ id: 'jarvis:u', state: 'completed' })
  await tick()
  assert.equal(r.dialled.length, 2, 'an urgent-notify job only rings when it fails')
  hub.upsertJob({ id: 'jarvis:u2', source: 'jarvis', title: 'Second urgent job', state: 'running', notify: 'urgent' })
  hub.upsertJob({ id: 'jarvis:u2', state: 'failed' })
  await tick()
  assert.equal(r.dialled.length, 3)
  assert.match(r.dialled[2].message, /has failed/)
})

test('ElevenLabs: one outbound call to his number with the words as variables, then the conversation is read', async () => {
  process.env.ELEVENLABS_AGENT_ID = 'agent_test'
  process.env.ELEVENLABS_PHONE_NUMBER_ID = 'phnum_test'
  const seen = []
  let polls = 0
  const fetch = async (url, init = {}) => {
    seen.push({ url, init })
    const body = String(url).endsWith('/outbound-call')
      ? { success: true, conversation_id: 'conv_1' }
      : ++polls < 2
        ? { status: 'in-progress' }
        : { status: 'done', transcript: [{ role: 'agent', message: 'Sir, x.' }, { role: 'user', message: 'No, leave it.' }] }
    return { ok: true, status: 200, json: async () => body }
  }
  const texts = []
  const voice = vc.createVoiceCall({ notify: async (a) => void texts.push(a), elevenKey: () => 'xi-test', now: () => NOON, schedule: () => {}, config: () => cfg(), file: join(mkdtempSync(join(tmpdir(), 'jarvis-callstate-')), 'voicecall.json'), http: { fetch, sleep: async () => {}, pollMs: 0 } })
  const out = await voice.call({ reason: 'Wire test', message: 'The import failed. Say retry or no.' })
  assert.equal(out.placed, true)
  const result = await out.done
  assert.equal(result.outcome, 'answered')
  assert.equal(result.answer.kind, 'no')
  const sent = JSON.parse(seen[0].init.body)
  assert.match(seen[0].url, /\/v1\/convai\/twilio\/outbound-call$/)
  assert.equal(seen[0].init.headers['xi-api-key'], 'xi-test')
  assert.equal(sent.to_number, NUMBER)
  assert.equal(sent.agent_id, 'agent_test')
  assert.equal(sent.conversation_initiation_client_data.dynamic_variables.jarvis_message, 'Sir, the import failed. Say retry or no.')
  assert.equal(polls, 2)
  assert.equal(texts.length, 1)
})

test('until it is set up, the one thing to do is on Needs, with exactly where; no secret is in it', () => {
  const r = rig()
  r.voice.syncSetup()
  const item = hub.getItem('voicecall:setup')
  assert.equal(item.state, 'open')
  assert.match(item.instructions, /console\.twilio\.com/)
  assert.match(item.instructions, /elevenlabs\.io\/app\/agents/)
  assert.match(item.instructions, /jarvis setup-phone voice/)
  assert.equal(item.actions.find((a) => a.kind === 'copy').value, vc.AGENT_PROMPT)
})
