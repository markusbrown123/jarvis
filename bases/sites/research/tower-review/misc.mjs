import { createRequire } from 'node:module'
const require = createRequire('/Users/markus/automaton-premium/qa/package.json')
const { chromium } = require('playwright')
const out = process.argv[2]
const url='http://localhost:8899/explorer/tower/'
const b = await chromium.launch()
// 1 smooth wheel
{
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  await p.goto(url,{waitUntil:'networkidle'}); await p.waitForTimeout(1200)
  await p.mouse.move(700,450)
  const samples=[]
  await p.mouse.wheel(0,600)
  for (let i=0;i<12;i++){ samples.push(await p.evaluate(()=>Math.round(scrollY))); await p.waitForTimeout(40) }
  console.log('wheel 600 ->', samples.join(','), 'lenis class', await p.evaluate(()=>document.documentElement.classList.contains('lenis')))
  // anchor click
  await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(300)
  await p.click('.lp-top nav a[href="#residences"]'); await p.waitForTimeout(2200)
  console.log('anchor residences ->', await p.evaluate(()=>({y:Math.round(scrollY), top:Math.round(document.querySelector('#residences').getBoundingClientRect().top), hash:location.hash})))
  // keyboard
  await p.keyboard.press('PageDown'); await p.waitForTimeout(800)
  console.log('pagedown ->', await p.evaluate(()=>Math.round(scrollY)))
}
// 2 hover available floor
{
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  await p.goto(url,{waitUntil:'networkidle'}); await p.waitForTimeout(1200)
  const info = await p.evaluate(()=>{const s=document.querySelector('#tower');return {top:s.offsetTop,h:s.offsetHeight}})
  await p.evaluate(v=>scrollTo(0,v),info.top+info.h-900); await p.waitForTimeout(900)
  const z=await p.evaluate(()=>{const r=document.querySelector('#lp-zone').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})
  for (const [name,f] of [['top',0.02],['avail',0.62],['avail2',0.4]]) {
    await p.mouse.move(z.x+z.w/2, z.y+z.h*f); await p.waitForTimeout(450)
    console.log(name, (await p.evaluate(()=>document.querySelector('#lp-card').textContent)).replace(/\s+/g,' ').slice(0,140))
    await p.screenshot({path:`${out}/card-${name}.png`})
  }
}
// 3 no-js & reduced-motion
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false })
  const p = await ctx.newPage()
  await p.goto('http://localhost:8899/explorer/tower/',{waitUntil:'load'}); await p.screenshot({path:`${out}/nojs.png`})
  console.log('nojs body text', (await p.evaluate(()=>document.body.innerText)).slice(0,120).replace(/\s+/g,' '))
}
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const p = await ctx.newPage()
  await p.goto(url,{waitUntil:'networkidle'}); await p.waitForTimeout(1000)
  await p.screenshot({path:`${out}/reduced-hero.png`})
  console.log('reduced', await p.evaluate(()=>({lenis:document.documentElement.classList.contains('lenis'), heroLive:document.querySelector('.lp-hero').classList.contains('live'), towerLive:document.querySelector('#tower').classList.contains('live'), h:document.documentElement.scrollHeight})))
}
await b.close()
