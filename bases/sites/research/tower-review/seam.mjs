import { createRequire } from 'node:module'
const require = createRequire('/Users/markus/automaton-premium/qa/package.json')
const { chromium } = require('playwright')
const [out, w=1440, h=900] = process.argv.slice(2)
const b = await chromium.launch()
const p = await (await b.newContext({ viewport: { width: +w, height: +h } })).newPage()
await p.goto('http://localhost:8899/explorer/tower/',{waitUntil:'networkidle'}); await p.waitForTimeout(1500)
const run = await p.evaluate(()=>{const s=document.querySelector('.lp-hero');return s.offsetHeight-innerHeight})
for (const f of [0,.15,.3,.5,.7,.85,.95,1,1.04,1.12]) { await p.evaluate(v=>scrollTo(0,v),Math.round(run*f)); await p.waitForTimeout(350); await p.screenshot({path:`${out}/seam-${w}-${String(Math.round(f*100)).padStart(3,'0')}.png`}) }
await b.close()
