#!/usr/bin/env node
/**
 * One-page proposal from a small JSON file. Prints nothing to anyone: it writes an HTML file
 * (open it, Print, Save as PDF) for Markus to read and send himself.
 *   node proposal/proposal.mjs --data proposal/example.json [--out out/proposals/<id>.html]
 * It refuses to run without prices (they are Markus's call) and will not state a fact you did not give it.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { TIERS, TIER_KEYS } from './tiers.mjs'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const money = (n) => `$${Number(n).toLocaleString('en-US')}`
const PRODUCTS = {
  site: 'website',
  walkthrough: 'listing walkthrough video and page',
  explorer: 'interactive property explorer',
}

const needs = (tier) => [
  'Your approval of the preview',
  'Your own photos of finished work, if you have them',
  'Your domain name, if you have one',
  ...(tier === 'site' ? [] : ['A free Cal.com account in your name, so bookings land in your calendar (we walk you through it)', 'The facts the assistant may state: services, area, hours and any price ranges you are happy to share']),
]

export function check(d) {
  const errors = []
  if (!d.business) errors.push('business: the business name')
  if (!TIER_KEYS.includes(d.tier)) errors.push(`tier: one of ${TIER_KEYS.join(', ')}`)
  if (d.product && !PRODUCTS[d.product]) errors.push(`product: one of ${Object.keys(PRODUCTS).join(', ')}`)
  if (!Number.isFinite(d.priceOneTime) || d.priceOneTime <= 0) errors.push('priceOneTime: dollars, a positive number (Markus sets it)')
  if (d.priceMonthly !== undefined && (!Number.isFinite(d.priceMonthly) || d.priceMonthly < 0)) errors.push('priceMonthly: dollars, or leave it out for none')
  if (!d.contact?.name || !(d.contact.phone || d.contact.email)) errors.push('contact: name and a phone or email to reply to')
  if (d.product === 'explorer' && d.tier !== 'followup') errors.push('the explorer always ships with the assistant, booking and follow-up: tier must be followup')
  return errors
}

export function render(d) {
  const errors = check(d)
  if (errors.length) throw new Error(`proposal data is not ready:\n  - ${errors.join('\n  - ')}`)
  const t = TIERS[d.tier]
  const product = PRODUCTS[d.product ?? 'site']
  const li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('')
  const seen = (d.observations ?? []).filter(Boolean)
  const monthly = d.priceMonthly
    ? `<p class="m">then <b>${money(d.priceMonthly)}</b> a month for hosting and the features above. Cancel any time; it stops at the end of that month.</p>`
    : `<p class="m">No monthly fee.</p>`
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.business)}: proposal</title>
<style>
@page{size:Letter;margin:.5in}
*{box-sizing:border-box}
body{margin:0;font:10.5pt/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1a1a1a;background:#fff}
main{max-width:7.5in;margin:0 auto;padding:.4in .2in}
@media print{main{padding:0}}
h1{font:600 22pt/1.1 Georgia,"Times New Roman",serif;margin:0 0 .1in;text-wrap:balance}
h2{font:700 9pt/1 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#555;margin:.16in 0 .05in;line-height:1.3}
p{margin:.04in 0}ul{margin:.04in 0;padding-left:1.1em}li{margin:.02in 0}
.lede{font-size:12pt;color:#333}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:.3in}
.price{border:1.5px solid #1a1a1a;padding:.12in .16in;margin-top:.2in;display:flex;gap:.3in;align-items:baseline;flex-wrap:wrap}
.price .big{font:700 24pt/1 Georgia,serif;font-variant-numeric:tabular-nums}
.m{margin:0}
.small{font-size:9pt;color:#555}
footer{margin-top:.25in;border-top:1px solid #bbb;padding-top:.1in;font-size:10pt}
</style></head><body><main>
<p class="small">Proposal for ${esc(d.owner || d.business)}${d.date ? ` · ${esc(d.date)}` : ''}</p>
<h1>${/^[aeiou]/.test(product) ? 'An' : 'A'} ${esc(product)} for ${esc(d.business)}</h1>
<p class="lede">${esc(t.line)}</p>
${seen.length ? `<h2>What we noticed</h2><ul>${li(seen)}</ul>` : ''}
<div class="cols">
<div><h2>What you get: ${esc(t.label)}</h2><ul>${li(t.includes)}</ul></div>
<div><h2>Not included</h2><ul>${li(t.notIncluded)}</ul>${(d.extraNotIncluded ?? []).length ? `<ul>${li(d.extraNotIncluded)}</ul>` : ''}</div>
</div>
<div class="price"><span class="big">${money(d.priceOneTime)}</span><div><p class="m">once, paid only after you approve the ${d.previewUrl ? '<a href="' + esc(d.previewUrl) + '">preview</a>' : 'preview'}.</p>${monthly}</div></div>
<h2>How it works</h2>
<ol>
<li>You look at the preview and tell us what to change. Changes before launch are unlimited.</li>
<li>You approve it and accept the written agreement; payment is by card through Stripe.</li>
<li>You fill in a short form (your details, photos, domain). We aim to be live within two business days after that.</li>
${d.tier === 'site' ? '' : '<li>We set up the assistant and booking with you, test them together, and only then switch them on.</li>'}
</ol>
<h2>What we need from you</h2>
<ul>${li(d.needFromYou ?? needs(d.tier))}</ul>
<footer><b>${esc(d.contact.name)}</b>${d.contact.phone ? ` · ${esc(d.contact.phone)}` : ''}${d.contact.email ? ` · ${esc(d.contact.email)}` : ''}<br>
<span class="small">Prices in US dollars. This proposal is valid ${esc(String(d.validDays ?? 14))} days${d.date ? ' from its date' : ''}. The agreement you accept online is the contract; this page only summarises it.</span></footer>
</main></body></html>
`
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined }
  const data = arg('data')
  if (!data) { console.error('usage: node proposal/proposal.mjs --data file.json [--out file.html]'); process.exit(2) }
  const d = JSON.parse(readFileSync(data, 'utf8'))
  try {
    const html = render(d)
    const out = resolve(arg('out') ?? `out/proposals/${String(d.id ?? d.business).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, html)
    console.log(`wrote ${out}\nOpen it, then Print > Save as PDF. Nothing was sent.`)
  } catch (e) { console.error(e.message); process.exit(1) }
}
