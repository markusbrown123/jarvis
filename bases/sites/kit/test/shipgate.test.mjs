// tools/ship.mjs runs the launch standard (sitegen/launch.mjs) last: a real client's site that fails it exits 1 with the list,
// a labelled sample is exempt, and --skip-launch-check says the site is not cleared. Writes to a temp folder; nothing is sent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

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
