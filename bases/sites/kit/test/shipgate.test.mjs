// tools/ship.mjs runs the launch standard (sitegen/launch.mjs) last: a real client's site that fails it exits 1 with the list,
// a labelled sample is exempt, and --skip-launch-check says the site is not cleared. Writes to a temp folder; nothing is sent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXPLORER_DIR } from '../tools/tourpack.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const BUSINESS = join(KIT, 'tools/example-business.json')
const ship = (business, ...extra) => {
  const out = mkdtempSync(join(tmpdir(), 'shipgate-'))
  const r = spawnSync(process.execPath, ['tools/ship.mjs', '--business', business, '--package', 'site', '--kit', 'https://kit.example', '--client', 'example-ab12', '--out', out, ...extra], { cwd: KIT, encoding: 'utf8' })
  return { ...r, out }
}

test('a client site missing the launch standard is not cleared: exit 1 and what is missing', () => {
  const r = ship(BUSINESS)
  assert.equal(r.status, 1, r.stdout + r.stderr)
  assert.match(r.stdout, /FAIL {2}2 Google Business Profile/)
  assert.match(r.stdout, /LAUNCH CHECK: FAIL/)
  assert.match(r.stderr, /Not ready to publish/)
  assert.ok(existsSync(join(r.out, 'site/index.html')), 'the files are still written, to look at')
})

test('--skip-launch-check is explicit and says the site is not cleared; a sample is exempt', () => {
  const r = ship(BUSINESS, '--skip-launch-check')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /launch check: SKIPPED .* not cleared to publish/)
  const dir = mkdtempSync(join(tmpdir(), 'shipgate-biz-'))
  const sample = join(dir, 'sample.json')
  writeFileSync(sample, JSON.stringify({ ...JSON.parse(readFileSync(BUSINESS, 'utf8')), sample: true }))
  const s = ship(sample)
  assert.equal(s.status, 0, s.stderr)
  assert.match(s.stdout, /labelled sample .* exempt/)
})

/** The example business with real-shaped Google config, so the site itself passes and only the tour is in question. */
function ready(extra = {}) {
  const b = JSON.parse(readFileSync(BUSINESS, 'utf8'))
  b.google = {
    rating: 4.8, reviews: 61, url: 'https://maps.google.com/?cid=13153204868062719548',
    reviewUrl: 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4',
    listing: { name: b.name, phone: '(609) 555-0101', address: 'Trenton, NJ, USA' },
  }
  const f = join(mkdtempSync(join(tmpdir(), 'shipgate-biz-')), 'business.json')
  writeFileSync(f, JSON.stringify({ ...b, ...extra }))
  return f
}

test('a toured ship: the tour app is not held to the site footer, facts line, analytics or noindex rules', () => {
  const plain = ship(ready())
  assert.equal(plain.status, 0, plain.stdout + plain.stderr)
  const demo = ship(ready(), '--tour', 'calder')
  assert.equal(demo.status, 0, demo.stdout + demo.stderr)
  assert.match(demo.stdout, /LAUNCH CHECK: PASS/)
  assert.match(demo.stdout, /tour pages under \/tour\/ .*concept demo/)
})

test("a client's own tour still needs real photo names and alt text", () => {
  const own = join(mkdtempSync(join(tmpdir(), 'shipgate-tour-')), 'tour')
  cpSync(EXPLORER_DIR, own, { recursive: true })
  // The demo's folder, presented as a client's own (concept flag removed): its photos are named hero.jpg, window-960.jpg ...
  const prop = JSON.parse(readFileSync(join(own, 'property.json'), 'utf8'))
  delete prop.disclosure.concept
  writeFileSync(join(own, 'property.json'), JSON.stringify(prop))
  const r = ship(ready(), '--tour', own)
  assert.equal(r.status, 1, r.stdout)
  assert.match(r.stdout, /FAIL {2}1 Image names and alt text/)
  for (const sec of ['2 Google Business Profile', '3 Real reviews only', '4 Analytics', '5 Search and AI answers']) assert.match(r.stdout, new RegExp(`PASS  ${sec}`))
  const missing = r.stdout.split('\n').filter((l) => l.startsWith('      - '))
  assert.ok(missing.length > 0)
  for (const l of missing) assert.match(l, /^      - tour\/.*(descriptive name|does not name|alt|not in the build)/, l)
})

test('a listing read with the record (sameSource) prints the required owner confirmation', () => {
  const b = JSON.parse(readFileSync(ready(), 'utf8'))
  b.google.listing.sameSource = true
  const f = join(mkdtempSync(join(tmpdir(), 'shipgate-biz-')), 'business.json')
  writeFileSync(f, JSON.stringify(b))
  const r = ship(f)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /REQUIRED owner confirmation before publishing: confirm the name, phone and address match your live Google listing/)
})

