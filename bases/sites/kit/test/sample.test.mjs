// A live-mode sample site: labelled on every page, kept out of search, still a full live build. npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../../sitegen/sitegen.mjs'

const biz = JSON.parse(readFileSync(new URL('../tools/sample-business.json', import.meta.url), 'utf8'))
const kit = { url: 'https://kit.example', site: 'sample-1', features: { assistant: true, booking: true, followup: false }, bookingUrl: 'https://cal.com/x/y' }
const out = (b) => {
  const dir = mkdtempSync(join(tmpdir(), 'sample-'))
  build(b, { mode: 'live', outDir: dir, kit })
  return (f) => readFileSync(join(dir, f), 'utf8')
}

test('sample: label on every page, noindex in markup, headers and robots, no sitemap', () => {
  const r = out(biz)
  for (const p of ['index.html', 'services/index.html', 'about/index.html', 'contact/index.html', 'privacy/index.html', '404.html']) {
    assert.match(r(p), /Sample site by Automaton/, p)
    assert.match(r(p), /name="robots" content="noindex, nofollow"/, p)
  }
  assert.match(r('_headers'), /X-Robots-Tag: noindex/)
  assert.match(r('robots.txt'), /Disallow: \//)
  assert.throws(() => r('sitemap.xml'))
  assert.match(r('index.html'), /data-site="sample-1"/)
})

test('a real client (no sample flag) stays indexable and unlabelled', () => {
  const r = out({ ...biz, sample: undefined })
  assert.doesNotMatch(r('index.html'), /Sample site by Automaton|noindex/)
  assert.doesNotMatch(r('_headers'), /X-Robots-Tag/)
  assert.match(r('robots.txt'), /Allow: \//)
  assert.match(r('sitemap.xml'), /<urlset/)
})
