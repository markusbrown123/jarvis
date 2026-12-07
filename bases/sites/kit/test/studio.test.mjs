// The client template (studio/render.mjs, public/studio): data checks, the pages it builds, that the built pages in
// public/studio match the data, that every internal link and image resolves, and that a rebrand needs only site.json.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { buildPages, validateStudio, esc } from '../studio/render.mjs'
import { getSite } from '../lib/sites.mjs'

const KIT = fileURLToPath(new URL('..', import.meta.url))
const sample = () => JSON.parse(readFileSync(join(KIT, 'studio/sample/site.json'), 'utf8'))

test('the sample passes its data checks and says what a real client still needs', () => {
  const { errors, warnings } = validateStudio(sample())
  assert.deepEqual(errors, [])
  assert.ok(warnings.some((w) => /sample: true/.test(w)))
})

test('validateStudio catches the mistakes that would break a page', () => {
  const raw = sample()
  delete raw.inquiry.site
  raw.projects[1].slug = 'Bad Slug'
  raw.projects[2].service = 'nope'
  raw.home.featured = 'missing'
  raw.projects[0].cover = 'not-an-image'
  const { errors } = validateStudio(raw)
  for (const re of [/inquiry\.site/, /slug must be/, /is not a service/, /home\.featured/, /not-an-image/]) assert.ok(errors.some((e) => re.test(e)), re)
})

test('buildPages writes home, services, work, contact and one page per project, each a complete document', () => {
  const raw = sample()
  const pages = buildPages(raw)
  assert.deepEqual(pages.map((p) => p.path), ['', 'services/', 'work/', 'contact/', ...raw.projects.map((p) => `work/${p.slug}/`)])
  for (const p of pages) {
    assert.match(p.html, /^<!doctype html>/i)
    assert.equal((p.html.match(/<h1[\s>]/g) ?? []).length, 1, `${p.path} has one h1`)
    assert.match(p.html, /class="st-skip" href="#main"/)
    assert.match(p.html, /<meta name="robots" content="noindex/, 'a sample is never indexed')
  }
})

test('the built pages in public/studio are in sync with site.json (rebuild with tools/studio-site.mjs build)', () => {
  for (const p of buildPages(sample())) assert.equal(readFileSync(join(KIT, 'public/studio', p.path, 'index.html'), 'utf8'), p.html, p.path || 'home')
})

test('every internal link and image in the built pages resolves to a file', () => {
  const raw = sample()
  const base = raw.base
  const missing = []
  for (const p of buildPages(raw)) {
    for (const [, url] of p.html.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) {
      if (!url.startsWith(base)) continue
      const rel = url.slice(base.length)
      const file = join(KIT, 'public/studio', rel.endsWith('/') || rel === '' ? `${rel}index.html` : rel)
      if (!existsSync(file)) missing.push(`${p.path || 'home'} → ${url}`)
    }
    for (const [, set] of p.html.matchAll(/srcset="([^"]+)"/g))
      for (const part of set.split(',')) {
        const url = part.trim().split(/\s+/)[0]
        if (url.startsWith(base) && !existsSync(join(KIT, 'public/studio', url.slice(base.length)))) missing.push(`${p.path || 'home'} → ${url}`)
      }
  }
  assert.deepEqual(missing, [])
})

test('the contact form posts to the kit lead endpoint as a registered site, and case studies link to it with their service', () => {
  const raw = sample()
  const pages = buildPages(raw)
  const contact = pages.find((p) => p.path === 'contact/').html
  assert.match(contact, new RegExp(`<form class="iq" id="st-iq" data-site="${raw.inquiry.site}" data-endpoint="/api/lead"`))
  assert.ok(getSite(raw.inquiry.site), 'the inquiry site is registered in lib/sites.mjs')
  for (const s of raw.services) assert.match(contact, new RegExp(`<option value="${s.slug}">`))
  for (const p of raw.projects) {
    const html = pages.find((x) => x.path === `work/${p.slug}/`).html
    assert.match(html, new RegExp(`contact/\\?topic=${p.service}`), `${p.slug} links to the form with its service`)
  }
})

test('a rebrand needs only the data: name, colours, fonts and copy come from site.json and are escaped', () => {
  const raw = sample()
  raw.brand.name = 'Ash & <Oak>'
  raw.theme.palette.accent = '#123456'
  raw.home.title = 'New "headline"'
  const html = buildPages(raw)[0].html
  assert.ok(html.includes(esc('Ash & <Oak>')))
  assert.ok(!html.includes('<Oak>'))
  assert.ok(html.includes('#123456'))
  assert.ok(html.includes(esc('New "headline"')))
  for (const f of ['studio/render.mjs', 'public/studio/studio.js', 'public/studio/studio.css']) assert.ok(!/Hollis|Hudson/.test(readFileSync(join(KIT, f), 'utf8')), `${f} holds no sample brand text`)
})

test('a case study with compare shows the before and after as its proof, between the story and the inquiry action', () => {
  const raw = sample()
  const p = raw.projects.find((x) => x.compare)
  assert.ok(p, 'the sample has a project with compare')
  const html = buildPages(raw).find((x) => x.path === `work/${p.slug}/`).html
  const at = (s) => html.indexOf(s)
  assert.ok(at('st-case-cover') < at('st-story') && at('st-story') < at('data-cmp') && at('data-cmp') < at('class="st-band"') && at('class="st-band"') < at('class="st-next"'))
  assert.match(html, /<input class="st-cmp-range" type="range" min="0" max="100"[^>]*aria-label="[^"]+"[^>]*hidden>/)
  for (const k of ['before', 'after']) assert.ok(html.includes(raw.images[p.compare[k]].src), `${k} photo`)
  const other = raw.projects.find((x) => !x.compare)
  assert.ok(!buildPages(raw).find((x) => x.path === `work/${other.slug}/`).html.includes('data-cmp'), 'no compare, no slider')
  delete p.compare.before
  p.compare.after = 'nope'
  const { errors } = validateStudio(raw)
  assert.ok(errors.some((e) => /compare\.before is missing/.test(e)) && errors.some((e) => /compare\.after: image "nope"/.test(e)), errors.join(' | '))
})
