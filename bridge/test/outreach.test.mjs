// node --test bridge/test/outreach.test.mjs — Miami outreach on a sandbox copy of Markus's local pilot.
// The pilot isn't in git: it is read from OUTREACH_PILOT or ~/.jarvis/outreach/pilot and copied into a
// temp folder, so the real database is never touched. Recipients are test inboxes (example.test), and
// the provider is the sandbox (a local outbox): nothing leaves this Mac.
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import test from 'node:test'

const SRC = process.env.OUTREACH_PILOT ?? join(homedir(), '.jarvis', 'outreach', 'pilot')
const have = existsSync(join(SRC, 'outreach.py')) && existsSync(join(SRC, 'coach.py'))
const skip = have ? false : `no pilot at ${SRC}`

const root = mkdtempSync(join(tmpdir(), 'jarvis-outreach-'))
process.env.JARVIS_DATA_DIR = root
process.env.JARVIS_NO_LEADS = '1'
const OUT = join(root, 'outreach')
const PILOT = join(OUT, 'pilot')
if (have) {
  mkdirSync(PILOT, { recursive: true })
  for (const f of ['outreach.py', 'coach.py', 'call-coach.html', 'prospects.csv', 'outreach.sqlite3']) copyFileSync(join(SRC, f), join(PILOT, f))
}
const setConfig = (c) => writeFileSync(join(OUT, 'config.json'), JSON.stringify(c))
const hub = await import('../hub/store.mjs')
const o = await import('../hub/outreach.mjs')
const pilot = (...args) => execFileSync('python3', ['-I', join(PILOT, 'outreach.py'), ...args.map(String)], { cwd: PILOT, env: { PATH: process.env.PATH } }).toString()
const lead = async (id) => (await o.readReport()).leads.find((r) => r.id === id)
const project = () => hub.snapshot().projects.outreach

let srv
let base = ''
test.before(async () => {
  if (!have) return
  srv = createServer(async (req, res) => {
    if (!(await o.serve(req, res, new URL(req.url, 'http://x').pathname))) (res.writeHead(418), res.end())
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${srv.address().port}`
})
test.after(() => srv?.close())

test('the read-only adapter: counts on the hub, a selectable queue, no live sending', { skip }, async () => {
  setConfig({ provider: 'off' })
  o.reset()
  await o.tick()
  const p = project()
  assert.equal(p.ok, true)
  assert.equal(p.liveSending, false)
  assert.equal(p.total, 5)
  assert.equal(p.stages.drafted, 5)
  assert.equal(p.history.sends, 0)
  // In the seed data one lead (3) has a published inbox: a decision for Markus. The other four have none yet.
  assert.equal(p.decide, 1)
  assert.equal(p.noInbox, 4)
  assert.ok(p.queue.includes('outreach:draft:3'))
  const it = hub.getItem('outreach:draft:3')
  const r3 = await lead(3)
  assert.ok(it.title.startsWith(`Approve email to ${r3.business}`))
  assert.ok(it.prepared.startsWith(r3.subject)) // the draft text
  assert.match(it.why, /Role: .+\. Owner: Markus\. Next: Review the message/)
  assert.equal(it.destination.url, r3.source)
  assert.ok(it.actions.some((a) => a.label === 'Review draft' && a.url.startsWith('/api/outreach/')))
})

test('with sending off, approving records the decision and sends nothing', { skip }, async () => {
  setConfig({ provider: 'off' })
  const r = await lead(3)
  const hash = o.msgHash(r.subject, r.body)
  assert.equal((await o.approve(3, { to: 'someone@else.com', hash })).status, 'refused')
  const out = await o.approve(3, { to: r.email.toUpperCase(), hash })
  assert.equal(out.status, 'approved')
  assert.equal((await lead(3)).stage, 'drafted')
  assert.equal(existsSync(join(OUT, 'sandbox', 'outbox.jsonl')), false)
  assert.equal((await o.approve(3, { to: r.email, hash })).duplicate, true)
  assert.equal(hub.getItem('outreach:draft:3').state, 'resolved')
  assert.equal(project().approvedUnsent, 1)
  // A live provider doesn't exist, and the sandbox refuses the real pilot.
  for (const c of [{ provider: 'smtp' }, { provider: 'sandbox', sandbox: false }]) {
    setConfig(c)
    const r1 = await lead(1)
    pilot('contact', 1, 'property-desk@example.test', r1.contact)
    const r2 = await lead(1)
    assert.equal(r2.email, 'property-desk@example.test')
    const res = await o.approve(1, { to: r2.email, hash: o.msgHash(r1.subject, r1.body) })
    assert.equal(res.status, 'refused')
    assert.match(res.detail, /disabled|sandbox copy/)
  }
})

test('property journey (lead 1, real estate): approve on the review page, sent once, a reply moves only this project', { skip }, async () => {
  setConfig({ provider: 'sandbox', sandbox: true })
  o.reset()
  await o.tick()
  const r = await lead(1)
  const item = hub.getItem('outreach:draft:1')
  const review = item.actions.find((a) => a.label === 'Review draft').url
  const page = await (await fetch(base + review)).text()
  assert.match(page, /property-desk@example\.test/)
  assert.match(page, /Type the recipient to approve this exact message/)
  assert.equal((await fetch(base + review.replace(/[0-9a-f]{32}/, '0'.repeat(32)))).status, 404)
  const hash = page.match(/name="hash" value="([0-9a-f]+)"/)[1]
  // Two approvals at once, then a third: one message in the outbox.
  const post = () => fetch(`${base}${review}/approve`, { method: 'POST', body: new URLSearchParams({ to: r.email, hash }) })
  const [a, b] = await Promise.all([post(), post()])
  const texts = [await a.text(), await b.text()]
  assert.ok(texts.some((t) => /Sent: Sent through the sandbox provider/.test(t)))
  assert.ok(texts.some((t) => /nothing was sent again/.test(t)))
  assert.match(await (await post()).text(), /nothing was sent again/)
  const sb = o.sandboxProvider()
  assert.equal(sb.outbox().length, 1)
  assert.equal(sb.outbox()[0].to, 'property-desk@example.test')
  assert.match(sb.outbox()[0].text, /To opt out of further outreach/)
  assert.equal((await lead(1)).stage, 'sent')
  // Same recipient on another lead: never a repeat send.
  pilot('contact', 2, 'property-desk@example.test', (await lead(2)).contact)
  const r2 = await lead(2)
  const again = await o.approve(2, { to: r2.email, hash: o.msgHash(r2.subject, r2.body) })
  assert.equal(again.status, 'refused')
  assert.match(again.detail, /already contacted/)
  assert.equal(sb.outbox().length, 1)

  // A reply on the test inbox, delivered twice (provider events repeat): applied once, to lead 1 only.
  const before = Object.fromEntries((await o.readReport()).leads.map((x) => [x.id, x.stage]))
  const ev = { id: 'evt-reply-1', type: 'reply', messageId: sb.outbox()[0].id, note: 'Send the concept' }
  sb.deliver(ev)
  sb.deliver(ev)
  await o.tick()
  const after = Object.fromEntries((await o.readReport()).leads.map((x) => [x.id, x.stage]))
  assert.equal(after[1], 'replied')
  for (const id of [2, 3, 4, 5]) assert.equal(after[id], before[id])
  assert.equal(hub.getItem('outreach:reply:1').state, 'open')
  assert.equal(project().replies, 1)
  const events = (await o.readReport()).activity.filter((e) => e.lead === 1 && e.stage === 'replied')
  assert.equal(events.length, 1)
})

test('an overdue next action shows in JARVIS (hub, Needs and the report)', { skip }, async () => {
  const m = await o.findLead((await lead(1)).business)
  await o.record(m, 'meeting', 'Sales gallery walk-through')
  await o.setNext(m, '2026-01-05')
  const it = hub.getItem('outreach:due:1')
  assert.equal(it.state, 'open')
  assert.equal(it.priority, 'P1')
  assert.ok(it.title.startsWith(`Overdue: ${m.business} — prepare the sales meeting (due 2026-01-05)`))
  assert.equal(project().overdue, 1)
  assert.equal(project().queue[0].startsWith('outreach:'), true)
  assert.ok((await o.summary()).includes(`Overdue: ${m.business} (2026-01-05)`))
  // Moving the date on clears it.
  await o.setNext(m, '2099-01-05')
  assert.equal(hub.getItem('outreach:due:1').state, 'resolved')
})

test('rental journey (lead 4, car rental): a call through the desk, then the email, then an opt-out blocks every later send', { skip }, async () => {
  const sb = o.sandboxProvider()
  const r0 = await lead(4)
  assert.match(r0.segment, /rental/i)
  // The call desk, as served through the bridge: captions and the local model are off.
  const desk = hub.getItem('outreach:call:4').actions.find((a) => a.label === 'Call desk').url
  const html = await (await fetch(base + desk)).text()
  assert.match(html, /Miami call desk/)
  assert.ok(html.includes(`post('${desk}/wrap'`))
  assert.match(html, /"captions": false/)
  assert.match(html, /"ai": false/)
  assert.ok(html.includes(`"business": ${JSON.stringify(r0.business)}`))
  assert.equal((await fetch(`${base}${desk}/caption`, { method: 'POST', body: 'RIFF' })).status, 403)
  // "Finish this call": no answer leaves the stage alone; it lands in the pilot's calls and events.
  const callId = crypto.randomUUID()
  const wrap = (outcome, note = '', date = '') => fetch(`${base}${desk}/wrap`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: r0.id, callId, outcome, note, date }) })
  assert.equal((await wrap('No answer')).status, 200)
  assert.equal((await wrap('No answer')).status, 200) // the same call saved twice: one record
  assert.equal((await wrap('Voicemail left')).status, 400) // a different outcome for that call: refused
  assert.equal((await lead(4)).stage, 'drafted')
  // The same outcome through leads_outcome's path (the lead engine's words): one store.
  assert.equal(await o.callOutcome(r0, 'voicemail', { note: 'Left callback number' }), 'Voicemail left')
  assert.equal((await o.readReport()).activity.filter((e) => e.lead === 4 && e.stage === 'call').length, 2)

  pilot('contact', 4, 'fleet-desk@example.test', r0.contact)
  const r = await lead(4)
  const sent = await o.approve(4, { to: r.email, hash: o.msgHash(r.subject, r.body) })
  assert.equal(sent.status, 'sent')
  assert.equal((await lead(4)).stage, 'sent')
  sb.deliver({ id: 'evt-optout-4', type: 'opt-out', messageId: sent.providerId, note: 'Please remove us' })
  await o.tick()
  assert.equal((await lead(4)).stage, 'opted-out')
  // Lead 5, another campaign, with the same address: refused, and nothing more in the outbox.
  pilot('contact', 5, 'fleet-desk@example.test', (await lead(5)).contact)
  const r5 = await lead(5)
  const blocked = await o.approve(5, { to: r5.email, hash: o.msgHash(r5.subject, r5.body) })
  assert.equal(blocked.status, 'refused')
  assert.match(blocked.detail, /opted out/)
  assert.equal(sb.outbox().filter((m) => m.to === 'fleet-desk@example.test').length, 1)
  // And the call desk no longer offers that lead.
  const html2 = await (await fetch(base + desk)).text()
  assert.ok(!html2.includes(`"business": ${JSON.stringify(r0.business)}`))
})

test('an uncertain send is reconciled from the provider records, never retried blind', { skip }, async () => {
  pilot('contact', 3, 'gallery-desk@example.test', (await lead(3)).contact)
  const r = await lead(3)
  const key = o.keyOf(3, r.email, o.msgHash(r.subject, r.body))
  // The provider accepted it, then the bridge stopped before writing that down.
  const got = o.sandboxProvider().send({ key, to: r.email, subject: r.subject, text: r.body })
  const L = JSON.parse(readFileSync(join(OUT, 'jarvis.json'), 'utf8'))
  L.approvals[key] = { key, lead: 3, address: r.email, at: new Date().toISOString(), provider: 'sandbox', status: 'sending' }
  writeFileSync(join(OUT, 'jarvis.json'), JSON.stringify(L))
  o.reset()
  await o.tick()
  const after = JSON.parse(readFileSync(join(OUT, 'jarvis.json'), 'utf8')).approvals[key]
  assert.equal(after.status, 'sent')
  assert.equal(after.providerId, got.id)
  assert.equal((await lead(3)).stage, 'sent')
  assert.equal((await o.approve(3, { to: r.email, hash: o.msgHash(r.subject, r.body) })).duplicate, true)
  assert.equal(o.sandboxProvider().outbox().filter((m) => m.key === key).length, 1)
})

test('scout and writer jobs: findings checked and deduplicated, drafts checked before they are saved', { skip }, async () => {
  const inbox = join(OUT, 'inbox')
  mkdirSync(inbox, { recursive: true })
  const finding = { business: 'Example Developer LLC', segment: 'Real estate', project: 'Example Tower Brickell', location: 'Brickell, Miami', source: 'https://example.com/news/launch', signal: 'Sales launch announced for Example Tower', checked: '2026-12-07', milestone: null, stage: 'sales launch', contactRole: 'Developer marketing director', contact: 'https://example.com/contact', email: '', emailSource: '', observation: 'Your sales launch for Example Tower was announced this month.', pitch: 'I could build a launch microsite with an interactive floor-to-tour journey.' }
  writeFileSync(join(inbox, 'scout-1.json'), JSON.stringify({ kind: 'scout', findings: [finding, { ...finding }, { ...finding, business: (await lead(4)).business, project: (await lead(4)).project }, { ...finding, project: 'No Evidence', stage: 'rumour' }] }))
  await o.tick()
  const result = readFileSync(join(inbox, 'done', 'scout-1.json.result.txt'), 'utf8')
  assert.match(result, /added: Example Developer LLC \/ Example Tower Brickell/)
  assert.equal((result.match(/^skipped:/gm) ?? []).length, 3)
  const added = (await o.readReport()).leads.find((x) => x.project === 'Example Tower Brickell')
  assert.equal(added.stage, 'research')
  assert.equal(project().history.signals, 6)

  assert.match(o.checkDraft({ subject: 'Hi', body: 'See http://localhost:5173/explorer/aurelle\nWould it help?\nMarkus' }), /isn't verified/)
  assert.match(o.checkDraft({ subject: 'Hi', body: 'Is it? Would it help?\nMarkus' }), /exactly one question/)
  const body = 'Hello Example Developer team,\n\nYour sales launch for Example Tower was announced this month. A launch microsite with a floor-to-tour journey could carry a buyer from a floor plate to a private tour request.\n\nWould a short concept preview be useful to whoever runs the launch site?\n\nMarkus'
  writeFileSync(join(inbox, 'drafts-1.json'), JSON.stringify({ kind: 'drafts', drafts: [{ id: added.id, subject: 'A launch idea for Example Tower', body }, { id: 4, subject: 'x', body: 'Hello?\nMarkus' }] }))
  await o.tick()
  const d = await lead(added.id)
  assert.equal(d.stage, 'drafted')
  assert.equal(d.subject, 'A launch idea for Example Tower')
  assert.equal(d.body, body)
  assert.match(readFileSync(join(inbox, 'done', 'drafts-1.json.result.txt'), 'utf8'), /rejected: lead 4: .*opted-out|rejected: lead 4/)
})
