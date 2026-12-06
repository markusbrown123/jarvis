// Interaction check for the A-1 showcase: cure clock responds, every gallery filter fills its last row.
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')
const url = process.argv[2] ?? 'http://localhost:4176/'
const b = await chromium.launch()
let bad = 0
for (const [w, h] of [[1440, 900], [768, 1024], [390, 844]]) {
  const pg = await b.newPage({ viewport: { width: w, height: h } })
  await pg.goto(url, { waitUntil: 'networkidle' })
  const steps = () => pg.locator('.a1-cure__step strong').allInnerTexts()
  const a = await steps()
  await pg.locator('#a1-cure-start').selectOption('14')
  await pg.getByRole('button', { name: 'Cool or humid' }).click()
  const c = await steps()
  console.log(w, 'default', a.join(' | '))
  console.log(w, '2PM cool', c.join(' | '))
  const expect = ['UNTIL 8:00 PM TODAY', 'FROM 8:00 PM TODAY', 'FROM 2:00 PM THE DAY AFTER TOMORROW']
  if (JSON.stringify(c.map((s) => s.toUpperCase())) !== JSON.stringify(expect)) { bad++; console.log('MISMATCH', expect) }
  for (const f of ['All Work', 'Premium Homes', 'Residential Driveways', 'Sealcoating', 'Equipment & Crew']) {
    await pg.getByRole('tab', { name: f }).click()
    await pg.waitForTimeout(150)
    const r = await pg.evaluate(() => {
      const g = document.querySelector('.a1-gallery__grid').getBoundingClientRect()
      const items = [...document.querySelectorAll('.a1-gallery__item')].map((e) => e.getBoundingClientRect())
      const maxBottom = Math.max(...items.map((i) => i.bottom))
      const lastRow = items.filter((i) => i.bottom > maxBottom - 4)
      const left = Math.min(...lastRow.map((i) => i.left)), right = Math.max(...lastRow.map((i) => i.right))
      return { n: items.length, lastRowItems: lastRow.length, gapLeft: Math.round(left - g.left), gapRight: Math.round(g.right - right) }
    })
    const ok = r.gapRight <= 4 && r.gapLeft <= 4
    if (!ok) bad++
    console.log(w, f, JSON.stringify(r), ok ? 'ok' : 'HOLE')
  }
  await pg.close()
}
await b.close()
process.exit(bad ? 1 : 0)
