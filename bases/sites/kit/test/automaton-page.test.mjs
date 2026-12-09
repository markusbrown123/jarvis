// Automaton's public page (public/index.html) and its assistant (sites/automaton.mjs) quote one offer.
// The offer lives in sites/automaton.mjs; this fails when the page shows a price the offer doesn't have,
// leaves out the Launch price, or puts a pricing chip on the page that the assistant doesn't offer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import site, { offer, usd } from '../sites/automaton.mjs'

const html = readFileSync(fileURLToPath(new URL('../public/index.html', import.meta.url)), 'utf8')
const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const allowed = new Set(Object.values(offer).flatMap((p) => [usd(p.once), usd(p.monthly)]))

test('every price on the page is one of the approved offer’s prices', () => {
  const shown = [...new Set(text.match(/\$[\d,]+/g))]
  assert.deepEqual(shown.filter((p) => !allowed.has(p)), [])
})

test('the page states each package at its approved one-time and monthly price', () => {
  const { launch, premium, signature } = offer
  assert.match(text, new RegExp(`starts at ${usd(launch.once).replace('$', '\\$')}`))
  assert.match(text, new RegExp(`then ${usd(launch.monthly).replace('$', '\\$')} a month`))
  for (const p of [premium, signature]) assert.match(text, new RegExp(`${p.name}, ${usd(p.once).replace('$', '\\$')} plus ${usd(p.monthly).replace('$', '\\$')} a month`))
})

test('the page’s pricing question is the one the assistant suggests, and its facts carry the same ladder', () => {
  const chip = `What do I get for ${usd(offer.launch.once)}?`
  assert.ok(site.suggestions.includes(chip))
  assert.ok(html.includes(`class="example">${chip}</button>`))
  for (const p of Object.values(offer)) assert.ok(site.facts.includes(`${p.name.toUpperCase()} — ${usd(p.once)} one time, plus ${usd(p.monthly)} a month.`))
})
