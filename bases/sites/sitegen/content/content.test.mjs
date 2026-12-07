import { strict as assert } from 'node:assert'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { build } from '../sitegen.mjs'
import { enrich } from './enrich.mjs'

const biz = {
  id: 'sample_test', sample: true, name: 'Test Heating Co.', trade: 'hvac', telephone: '+16095550100', url: 'https://test-sample.example',
  email: 'hi@test-sample.example', areaServed: ['Trenton'], address: { addressLocality: 'Trenton', addressRegion: 'NJ' },
  about: 'A fictional company for tests.', license: 'NJ license (sample)', insured: true,
  services: [{ name: 'Furnace repair', description: 'x' }, { name: 'Emergency service', description: 'y' }],
  hoursText: ['Monday: 7:00 AM – 6:00 PM'],
}
const pack = {
  niche: 'hvac',
  heroPromises: [{ headline: 'No heat tonight? Call, and we tell you the price first.', sub: 'You hear what it costs before anything starts.' }],
  trustStrip: [1, 2, 3, 4].map((i) => ({ title: `Promise ${i}`, text: `Line ${i}.` })),
  howItWorks: [1, 2, 3].map((i) => ({ title: `Step ${i}`, text: `What happens ${i}.` })),
  faq: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ q: `Question ${i}?`, a: `Answer ${i}.` })),
  services: [
    { slug: 'furnace-repair', name: 'Furnace repair', summary: 'Diagnosis and repair.', signs: ['No heat'], detail: ['First paragraph.', 'Second paragraph.'], steps: ['Look', 'Fix'], faq: [{ q: 'How long?', a: 'Usually a visit.' }] },
    { slug: 'emergency-service', name: 'Emergency service', summary: 'No heat or cooling.', signs: ['Cold house'], detail: ['Detail.'], steps: ['Call'], faq: [] },
  ],
  emergency: { headline: 'No heat? Start here.', lead: 'Answer a few questions.', triage: ['What is it doing?', 'Gas smell?'], whileYouWait: ['Open the windows if you smell gas.'] },
  proof: { themes: [{ theme: 'On time', line: 'People mention showing up when said.' }] },
  objections: [{ objection: 'Upsells', reply: 'You get the price first.' }],
}
const cfg = { promise: 0, flow: { slug: 'emergency' }, rating: { value: '4.8', count: '100' }, photos: { services: {} } }

test('enrich adds the promise, sections and pages without JavaScript or reveals', () => {
  const out = mkdtempSync(join(tmpdir(), 'enrich-'))
  build(biz, { mode: 'live', outDir: out, kit: { url: 'https://kit.example', site: 's', features: {} } })
  const r = enrich(out, { biz, pack, cfg, credits: { photos: [] } })
  assert.deepEqual(r.services, ['furnace-repair', 'emergency-service'])
  const home = readFileSync(join(out, 'index.html'), 'utf8')
  assert.match(home, /No heat tonight\?/)
  assert.match(home, /cx-trust/); assert.match(home, /cx-faq/); assert.match(home, /cx-proof/); assert.match(home, /Sample figures/); assert.match(home, /cx-emerg/)
  assert.doesNotMatch(home, /data-rv[^>]*cx-/)
  assert.match(home, /href="\/services\/furnace-repair\/"/)
  for (const p of ['services/furnace-repair', 'services/emergency-service', 'faq', 'emergency', 'credits']) assert.ok(existsSync(join(out, p, 'index.html')), p)
  const faq = readFileSync(join(out, 'faq/index.html'), 'utf8')
  assert.match(faq, /FAQPage/); assert.match(faq, /noindex/)
  assert.match(readFileSync(join(out, 'emergency/index.html'), 'utf8'), /data-triage/)
})

test('sample pages stay out of search', () => {
  const out = mkdtempSync(join(tmpdir(), 'enrich-'))
  build(biz, { mode: 'live', outDir: out, kit: { url: 'https://kit.example', site: 's', features: {} } })
  enrich(out, { biz, pack, cfg, credits: { photos: [] } })
  for (const p of ['index.html', 'services/furnace-repair/index.html', 'faq/index.html', 'emergency/index.html']) assert.match(readFileSync(join(out, p), 'utf8'), /name="robots" content="noindex, nofollow"/, p)
  assert.match(readFileSync(join(out, 'robots.txt'), 'utf8'), /Disallow: \//)
})
