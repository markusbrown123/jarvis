import { test } from 'node:test'
import assert from 'node:assert/strict'
import { check, render } from './proposal.mjs'
import { TIERS } from './tiers.mjs'

const base = { business: 'Test Roofing', tier: 'site', priceOneTime: 300, contact: { name: 'M', phone: '1' } }

test('refuses without prices, tier or contact', () => {
  assert.throws(() => render({ business: 'X', tier: 'site', contact: { name: 'M', phone: '1' } }), /priceOneTime/)
  assert.throws(() => render({ ...base, tier: 'gold' }), /tier/)
  assert.throws(() => render({ ...base, contact: {} }), /contact/)
})
test('explorer must be the full tier', () => {
  assert.ok(check({ ...base, product: 'explorer', tier: 'bot' }).some((e) => /followup/.test(e)))
  assert.deepEqual(check({ ...base, product: 'explorer', tier: 'followup' }), [])
})
test('each tier renders its own list and nothing from another', () => {
  for (const k of Object.keys(TIERS)) {
    const html = render({ ...base, tier: k })
    for (const line of TIERS[k].includes) assert.ok(html.includes(line.replace(/&/g, '&amp;').replace(/"/g, '&quot;')), line)
  }
  assert.ok(!render(base).includes('chat assistant that answers'))
  assert.ok(render({ ...base, tier: 'bot' }).includes('chat assistant that answers'))
})
test('escapes input and states only given observations', () => {
  const html = render({ ...base, business: '<script>x</script>', observations: ['Listing has 12 reviews'] })
  assert.ok(!html.includes('<script>x'))
  assert.ok(html.includes('Listing has 12 reviews'))
  assert.ok(!render(base).includes('What we noticed'))
})
test('monthly fee line', () => {
  assert.ok(render({ ...base, priceMonthly: 29 }).includes('$29'))
  assert.ok(render(base).includes('No monthly fee'))
})
