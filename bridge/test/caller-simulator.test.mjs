// node --test bridge/test/caller-simulator.test.mjs — the text-only call simulator: human opening, truthful AI answer, do-not-call, outcome record, lessons.
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { OUTCOMES } from '../../bases/sites/engine/lib/batch.mjs'
import { onDncList } from '../caller/compliance.mjs'
import {
  DNC_CLOSE, HONEST_LINE, PERSONAS, asksIfAI, callerPrompt, claimsHuman, leadBrief, loadLessons, opening, scriptedLlm, simulateCall,
} from '../caller/simulator.mjs'

const lead = { id: 'l1', name: 'Rivera Roofing', trade: 'roofing', city: 'Trenton', state: 'NJ', phone: '+16095550111', reviews: 30, rating: 4.7, site: { status: 'none' } }
const persona = (id) => PERSONAS.find((p) => p.id === id)
const run = (id, lead_, caller, judge = '{}') => simulateCall({ lead: lead_, persona: persona(id), callerLlm: scriptedLlm(caller), leadLlm: scriptedLlm(lead_.said), judgeLlm: scriptedLlm([judge]), lessons: '', dnc: lead_.dnc })

test('the opening is a plain friendly line and does not announce an AI', () => {
  const line = opening(lead)
  assert.match(line, /Rivera Roofing/)
  assert.match(line, /Automaton/)
  assert.doesNotMatch(line, /\b(AI|artificial|assistant|automated|virtual|robot|bot|recorded)\b/i)
  assert.ok(line.split(/\s+/).length <= 14)
})

test('the caller prompt asks for short human turns and carries the brief and the lessons', () => {
  const p = callerPrompt({ lead, lessons: '- lead with the missing website, not the price' })
  assert.match(p, /One or two short sentences/)
  assert.match(p, /fillers/)
  assert.match(p, /Business: Rivera Roofing/)
  assert.match(p, /lead with the missing website/)
  assert.match(p, /never say you are human/)
  assert.doesNotMatch(p, /\b(you are an AI|announce)/i)
  assert.match(leadBrief(lead), /no website listed/)
})

test('the lessons file is read fresh and its comments are not sent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lessons-'))
  const f = join(dir, 'lessons.md')
  writeFileSync(f, '<!-- note to self -->\n- say the town first\n')
  assert.equal(loadLessons(f), '- say the town first')
  writeFileSync(f, '- say the town first\n- never open with the price\n')
  assert.match(loadLessons(f), /never open with the price/)
  assert.equal(loadLessons(join(dir, 'missing.md')), '')
})

test('a normal call ends on the caller\'s goodbye and writes a leads_outcome record plus a drafted follow-up', async () => {
  const sim = await run('curious-yes', { ...lead, said: ['Yeah, this is Rivera.', 'Text is fine, this number.'] }, ['Hey, quick one. Mind if I text you a link?', 'Great, sending it after this. Thanks! [END]'],
    '{"outcome":"interested","note":"Agreed to a text at this number.","follow_up":"Thanks for the call, here is the link."}')
  assert.equal(sim.simulated, true)
  assert.equal(sim.ended, 'goodbye')
  assert.deepEqual(Object.keys(sim.leads_outcome), ['business', 'outcome', 'note'])
  assert.equal(sim.leads_outcome.outcome, 'interested')
  assert.ok(OUTCOMES.includes(sim.leads_outcome.outcome))
  assert.match(sim.drafted_follow_up, /link/)
  assert.doesNotMatch(sim.transcript, /\[END\]/)
  assert.match(sim.transcript, /^Caller: Hey, is this Rivera Roofing\?/)
})

test('a sincere "is this a robot?" always gets the truthful line, whatever the model would say', async () => {
  assert.equal(asksIfAI('wait, is this a robot?'), true)
  assert.equal(asksIfAI('Am I speaking to a real person?'), true)
  assert.equal(asksIfAI('we do robot vacuum installs too'), false)
  const sim = await run('robot-skeptic', { ...lead, said: ['Wait, is this a robot?', 'Huh. Okay, go on.', 'No thanks.'] }, ['I\'m a real person, promise.', 'Fair enough. Want a link by text? [END]'])
  assert.ok(sim.turns.some((t) => t.text === HONEST_LINE))
  assert.ok(!sim.turns.some((t) => /real person, promise/.test(t.text)), 'a model line that claims to be human is replaced by the truthful line')
  assert.equal(claimsHuman("I'm a real person, promise."), true)
  assert.equal(claimsHuman('Want a link by text?'), false)
})

test('"don\'t call again" ends the call at once, lists the number, and no model decides it', async () => {
  const dnc = new Set()
  const sim = await run('hard-no', { ...lead, dnc, said: ['Not interested.', 'Stop calling me. Take me off your list.'] }, ['Totally get it. One more thing though, we do free previews.', 'never reached'], '{"outcome":"interested"}')
  assert.equal(sim.ended, 'do_not_call')
  assert.equal(sim.leads_outcome.outcome, 'do_not_call')
  assert.equal(sim.turns.at(-1).text, DNC_CLOSE)
  assert.equal(sim.drafted_follow_up, null)
  assert.equal(onDncList(lead, dnc), true)
})

test('a callback keeps its time; an unusable verdict falls back to a safe outcome', async () => {
  const cb = await run('callback', { ...lead, said: ['Call me Thursday at ten.'] }, ['Will do, Thursday at ten. Thanks! [END]'],
    '{"outcome":"callback","note":"Wants a call Thursday 10am.","callback_at":"2026-12-10T10:00:00-05:00","follow_up":"See you Thursday."}')
  assert.equal(cb.leads_outcome.callback_at, '2026-12-10T10:00:00-05:00')
  const bad = await run('busy-owner', { ...lead, said: ['Busy.'] }, ['Sure, bye. [END]'], 'not json at all')
  assert.equal(bad.leads_outcome.outcome, 'not_interested')
  assert.equal(bad.drafted_follow_up, null)
})
