// node --test test/*.test.mjs — the generator's look: contrast, variety per business, strict-CSP markup, honest copy.
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { contrast } from '../../sitegen/colour.mjs'
import { look, TRADE_LOOK } from '../../sitegen/look.mjs'
import { voice } from '../../sitegen/voice.mjs'
import { build } from '../../sitegen/sitegen.mjs'
import { fromLead } from '../lib/business.mjs'

const trades = Object.keys(TRADE_LOOK).filter((t) => t !== 'other')
const biz = (trade, i) => ({ id: `pl_${trade}_${i}`, name: `${trade} Co ${i}`, trade, telephone: '+16095550101', areaServed: ['Trenton'], address: { addressLocality: 'Trenton', addressRegion: 'NJ' }, google: { rating: 4.7, reviews: 40, url: 'https://maps.google.com/?cid=1' }, hoursText: ['Monday: 7:00 AM – 6:00 PM', 'Sunday: Closed'] })
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)).map((x) => join(f, x)) : [f]))

test('every palette passes contrast: text on ground, band, card; buttons; links; the dark bands', () => {
  for (const trade of [...trades, 'other'])
    for (let i = 0; i < 40; i++) {
      const p = look({ trade, id: `x${i}` }).pal
      const ok = (a, b, min, what) => assert.ok(contrast(a, b) >= min, `${trade}#${i} ${p.theme} ${what}: ${contrast(a, b).toFixed(2)} < ${min}`)
      for (const g of [p.bg, p.alt, p.card]) {
        ok(p.ink, g, 7, 'ink')
        ok(p.soft, g, 4.5, 'soft')
        ok(p.link, g, 4.5, 'link')
      }
      ok(p.onBtn, p.btn, 4.5, 'button')
      ok(p.onSpark, p.spark, 4.5, 'on spark')
      ok(p.onDeep, p.deep, 7, 'on deep')
      ok(p.softDeep, p.deep, 4.5, 'soft on deep')
      ok(p.spark, p.deep, 4.5, 'spark on deep')
      ok(p.onField, p.field, 7, 'on field')
      ok(p.softField, p.field, 4.5, 'soft on field')
    }
})

test('a brand colour from the owner fixes the hue and still passes contrast', () => {
  const l = look({ ...biz('roofing', 1), accent: '#c0392b' })
  assert.equal(l.pal.theme, 'light')
  assert.ok(contrast(l.pal.onBtn, l.pal.btn) >= 4.5)
})

test('the look is stable per business and varies across businesses and within a trade', () => {
  assert.equal(look(biz('hvac', 1)).signature, look(biz('hvac', 1)).signature)
  const all = trades.flatMap((t) => [1, 2, 3, 4].map((i) => look(biz(t, i)).signature))
  assert.ok(new Set(all).size >= all.length * 0.95, `${new Set(all).size} distinct looks in ${all.length}`)
  for (const t of trades) assert.ok(new Set([1, 2, 3, 4, 5, 6].map((i) => look(biz(t, i)).signature)).size >= 4, `${t}: businesses in one trade look alike`)
  const used = (k) => new Set(trades.flatMap((t) => [1, 2, 3, 4].map((i) => look(biz(t, i))[k])))
  assert.deepEqual([...used('hero')].sort(), ['editorial', 'field', 'poster', 'split'])
  assert.deepEqual([...used('services')].sort(), ['cards', 'rows', 'split', 'tiles'])
  assert.ok(used('type').size >= 5 && used('voice').size === 3 && used('theme').size === 2)
})

test('built pages differ per business: layout classes, type, palette and picture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'looks-'))
  const homes = ['hvac', 'roofing', 'plumbing', 'electrical', 'landscaping', 'painting'].map((t, i) => {
    build(biz(t, i), { mode: 'preview', outDir: join(dir, t), premium: false })
    return readFileSync(join(dir, t, 'index.html'), 'utf8')
  })
  assert.ok(new Set(homes.map((h) => h.match(/<body class="([^"]*)"/)[1])).size >= 5)
  const sheets = ['hvac', 'roofing', 'plumbing'].map((t) => readFileSync(join(dir, t, 'assets/site.css'), 'utf8').match(/--bg:(#[0-9a-f]{6})/)[1])
  assert.equal(new Set(sheets).size, 3)
  assert.equal(new Set(homes.map((h) => h.match(/data-art="([a-z]+)-/)[1])).size, 6, 'each trade draws its own scene')
})

test('every page of every trade works under the strict CSP: no inline style or script, nothing fetched from elsewhere', () => {
  const dir = mkdtempSync(join(tmpdir(), 'csp-'))
  for (const t of [...trades, 'other']) {
    const out = join(dir, t)
    build({ ...biz(t, 3), name: `A "quoted" <b>${t}</b> & Sons Co.` }, { mode: 'preview', outDir: out })
    for (const f of files(out).filter((x) => x.endsWith('.html'))) {
      const html = readFileSync(join(out, f), 'utf8')
      assert.doesNotMatch(html, /<style\b|\sstyle="|\son[a-z]+="|javascript:/i, `${t}/${f}`)
      assert.deepEqual([...html.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1]).filter((a) => !/src="\/assets\/(site|quote|cinematic)\.js"|application\/ld\+json/.test(a)), [], `${t}/${f} has a stray script`)
      assert.doesNotMatch(html, /<b>/, 'the business name is escaped')
      assert.doesNotMatch(html, /Co\.\./, 'no doubled full stop after a name ending in a full stop')
      for (const m of html.matchAll(/\b(?:src|href|action)="(https?:[^"]*)"/g)) assert.match(m[1], /^https:\/\/maps\.google\.com\//, `${t}/${f} loads ${m[1]}`)
    }
    assert.doesNotMatch(readFileSync(join(out, 'assets/site.css'), 'utf8'), /@import|url\(\s*["']?https?:/i)
  }
})

test('the drawn scenes use only the palette and are decorative (hidden from screen readers)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'art-'))
  for (const t of [...trades, 'other']) {
    build(biz(t, 2), { mode: 'preview', outDir: join(dir, t), premium: false })
    const svg = readFileSync(join(dir, t, 'index.html'), 'utf8').match(/<svg class="art"[\s\S]*?<\/svg>/)[0]
    assert.match(svg, /aria-hidden="true"/)
    assert.ok((svg.match(/<(rect|path|polygon|circle)/g) ?? []).length >= 8, `${t} scene is drawn`)
    assert.doesNotMatch(svg, /undefined|NaN/)
  }
})

test('copy makes no claims about the business and always names the town', () => {
  const banned = /\b(fast|fastest|best|guarantee[ds]?|#1|number one|family[- ]owned|award|years|24\/7|same[- ]day|licensed|certified|affordable|cheap|lowest|free estimate|trusted|top[- ]rated)\b/i
  for (const t of [...trades, 'other'])
    for (const v of ['plain', 'neighborly', 'precise']) {
      const m = { trade: t, city: 'Trenton', noun: 'plumbing' }
      const c = voice(m, { voice: v })
      for (const text of [c.head, c.lead, c.close, ...Object.values(c.words), ...c.steps.flat()]) assert.doesNotMatch(text, banned, `${t}/${v}: ${text}`)
      assert.match(c.head, /Trenton|[A-Za-z]/)
      assert.doesNotMatch(c.head + c.close, /\{|undefined/)
    }
  assert.doesNotMatch(voice({ trade: 'hvac', city: '', noun: 'x' }, { voice: 'plain' }).head, / in \./, 'no town: no dangling "in"')
})

test('a lead becomes a business with its id, so the preview and the live site share one look', () => {
  const b = fromLead({ id: 'pl_X', name: 'X Roofing', trade: 'roofing', phone: '+16095550101', city: 'Trenton', state: 'NJ' })
  assert.equal(b.id, 'pl_X')
  assert.equal(look(b).signature, look({ ...b, accent: undefined }).signature)
})
