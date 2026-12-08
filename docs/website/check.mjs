// Gate for the Automaton site mockups. Run before any screenshot or commit:
//   node docs/website/check.mjs          static checks + browser checks
//   node docs/website/check.mjs --shots  ...then, only if everything passed, the screenshots
// Exits 1 on the first failing group, so nothing is screenshotted or committed on a bad build.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, extname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'

const root = dirname(fileURLToPath(import.meta.url))
const fails = []
const fail = (m) => fails.push(m)
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return n.startsWith('.') || n === 'shots' ? [] : statSync(p).isDirectory() ? walk(p) : [p] })
const files = walk(root)
const pages = files.filter((f) => f.endsWith('.html'))
const text = files.filter((f) => ['.html', '.css', '.js', '.sh'].includes(extname(f)) || f.endsWith('record.mjs'))

/* 1. Private material never goes on the public site.
      Ridge Rd and Furman St are Markus's own properties; docs/station-art is his private room. */
const BANNED = [/ridge[\s_-]?rd/i, /\bridge[-_]/i,/furman/i, /station-art/i, /bases\/realestate/i, /penfield/i, /demo-001/i, /\bthe station\b/i]
for (const f of text) {
  const s = readFileSync(f, 'utf8')
  for (const re of BANNED) if (re.test(s) && !(f.endsWith('build-media.sh') && /Never point this at/.test(s.split('\n').find((l) => re.test(l)) || ''))) fail(`private material: ${relative(root, f)} matches ${re}`)
}
for (const f of files.filter((f) => f.includes('/media/'))) for (const re of BANNED) if (re.test(f)) fail(`private media file: ${relative(root, f)}`)

/* 2. Every project is labelled, and "client work" needs a real, approved client. */
const CLIENTS = [] // add a client's slug here only once Markus confirms they are a client and agreed to be shown
for (const f of pages) {
  const s = readFileSync(f, 'utf8')
  const cards = [...s.matchAll(/<(a|li|div)[^>]*class="(wk|pk-img[^"]*)"[^>]*>[\s\S]*?(?=<(?:a|li|div)[^>]*class="(?:wk|pk-img)|<\/div>\s*<\/div>\s*<\/section>|$)/g)]
  for (const c of cards) if (!/class="[^"]*badge (demo|sample|client)/.test(c[0])) fail(`unlabelled project card in ${relative(root, f)}: ${c[0].slice(0, 80)}…`)
  for (const li of s.matchAll(/<li data-f[^>]*>[\s\S]*?<\/li>/g)) if (!/badge (demo|sample|client)/.test(li[0])) fail(`unlabelled index row in ${relative(root, f)}`)
  for (const m of s.matchAll(/badge client[^>]*>([^<]*)/g)) if (!CLIENTS.length) fail(`"client work" label in ${relative(root, f)} but no approved clients are listed in check.mjs`)
}

/* 3. Prices match the ladder on file (kit/sites/automaton.mjs). */
const PRICES = new Set(['$0', '$1,200', '$3,500', '$7,500', '$79', '$149', '$299'])
for (const f of pages) for (const m of readFileSync(f, 'utf8').matchAll(/\$[\d,]+/g)) if (!PRICES.has(m[0])) fail(`unknown price ${m[0]} in ${relative(root, f)}`)

/* 4. Every local link and source resolves. */
for (const f of pages) {
  const s = readFileSync(f, 'utf8')
  for (const m of s.matchAll(/(?:href|src|poster)="([^"#?]+)[^"]*"/g)) {
    const u = m[1]
    if (/^(https?:|mailto:|tel:|data:)/.test(u)) continue
    if (!existsSync(join(dirname(f), u))) fail(`broken path in ${relative(root, f)}: ${u}`)
  }
}

/* 5. Every AI sample photo was reviewed by eye (see media/samples/REVIEWED.json for what is checked). */
const reviewed = JSON.parse(readFileSync(join(root, 'media/samples/REVIEWED.json'), 'utf8'))
for (const f of readdirSync(join(root, 'media/samples'))) if (/\.(jpe?g|png|webp)$/i.test(f) && !reviewed[f]) fail(`sample photo not reviewed: media/samples/${f}`)
for (const f of Object.keys(reviewed)) if (!f.startsWith('_') && !existsSync(join(root, 'media/samples', f))) fail(`REVIEWED.json lists a missing photo: ${f}`)

if (fails.length) { console.error('STATIC CHECKS FAILED\n- ' + fails.join('\n- ')); process.exit(1) }
console.log(`static: ok (${pages.length} pages, ${files.length} files)`)

/* 6. In a real browser at both widths: no errors, no overflow, every image and video loads. */
const require = createRequire(join(homedir(), 'premium-client-redesigns/package.json'))
const { chromium } = require('playwright')
const b = await chromium.launch()
const shots = process.argv.includes('--shots')
const names = { 'index.html': 'home', 'work.html': 'work', 'work/aurelle.html': 'case-study', 'contact.html': 'contact', 'samples/tallpine/index.html': 'sample-tallpine', 'samples/brightwater/index.html': 'sample-brightwater' }
for (const [w, h, tag] of [[1440, 900, '1440'], [390, 844, '390']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w === 390 ? 2 : 1, reducedMotion: shots ? 'reduce' : 'no-preference' })
  const p = await ctx.newPage()
  const errs = []
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
  p.on('pageerror', (e) => errs.push(e.message))
  for (const rel of Object.keys(names)) {
    errs.length = 0
    await p.goto('file://' + join(root, rel))
    await p.evaluate(() => document.fonts.ready)
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)) } scrollTo(0, 0) })
    await p.waitForTimeout(600)
    const r = await p.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      badImg: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute('src')),
      fonts: [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family),
      // Clipped text: a visible box that hides or overflows its own text (decorative and scrolling parts excepted)
      clipped: [...document.querySelectorAll('h1,h2,h3,p,a,span,b,small,li,figcaption,button,label,dd')].filter((el) => {
        if (el.closest('[aria-hidden="true"], .sr, .marquee, .hz-track, .ch, .loader, .follow, .cursor')) return false
        if (el.closest('.acc > :not(.is-open) .bd') && !el.matches('h3') && getComputedStyle(el.closest('.bd > *')).opacity === '0') return false // a closed accordion panel's text is hidden on purpose
        const r = el.getBoundingClientRect(); if (!r.width || !r.height || !el.textContent.trim()) return false
        if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'visible') return true
        if (r.right > innerWidth + 1 || r.left < -1) return !el.closest('.hz-run')
        return false
      }).slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${el.className || ''} "${el.textContent.trim().slice(0, 40)}"`),
    }))
    if (r.over > 0) fail(`${tag} ${rel}: ${r.over}px horizontal overflow`)
    if (r.badImg.length) fail(`${tag} ${rel}: images failed ${r.badImg.join(', ')}`)
    if (r.clipped.length) fail(`${tag} ${rel}: clipped text ${r.clipped.join(' | ')}`)
    if (r.fonts.length) fail(`${tag} ${rel}: fonts failed ${r.fonts.join(', ')}`)
    errs.forEach((e) => fail(`${tag} ${rel}: console ${e}`))
    if (shots && !fails.length) await p.screenshot({ path: join(root, 'shots', `${names[rel]}-${tag}.png`), fullPage: true })
  }
  await ctx.close()
}
/* 7. The sample sites' interactions work (selector → form, findings panel, form validation). */
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  const t = (ok, m) => { if (!ok) fail(`interaction: ${m}`) }
  const bw = 'file://' + join(root, 'samples/brightwater/index.html')
  await p.goto(bw)
  await p.click('.opts [data-issue="no-cooling"]')
  t(await p.getAttribute('.opts [data-issue="no-cooling"]', 'aria-pressed') === 'true', 'Brightwater option does not show as pressed')
  t(await p.inputValue('#issue') === 'no-cooling', 'Brightwater choice does not carry into the form')
  t(/cooling/i.test(await p.textContent('#help-result .r-text')), 'Brightwater result line does not update')
  t(await p.evaluate(() => document.activeElement?.dataset.issue) === 'no-cooling', 'Brightwater focus left the chosen option')
  await p.focus('.opts [data-issue="maintenance"]'); await p.keyboard.press('Enter')
  t(await p.inputValue('#issue') === 'maintenance', 'Brightwater option does not work from the keyboard')
  const rh = []
  for (const k of ['no-heat', 'replace', 'no-cooling', 'maintenance']) { await p.click(`.opts [data-issue="${k}"]`); rh.push(await p.evaluate(() => document.getElementById('help-result').offsetHeight)) }
  t(new Set(rh).size === 1, `Brightwater result changes height between choices (${rh.join(', ')})`)
  await p.click('.icard .more[data-issue="replace"]')
  t(await p.inputValue('#issue') === 'replace' && await p.evaluate(() => document.activeElement?.id) === 'issue', 'Brightwater service card link does not preselect the visit and hand focus to it')
  await p.fill('#book-form [name=contact]', 'x'); await p.click('#book-form button[type=submit]')
  t(/phone number or an email/.test(await p.textContent('#err-contact')), 'Brightwater accepts "x" as a phone or email')
  await p.goto(bw + '?issue=replace#book')
  t(await p.inputValue('#issue') === 'replace', 'Brightwater ?issue= link does not preselect the form')
  await p.click('#book-form button[type=submit]')
  t(await p.locator('#book-form [aria-invalid="true"]').count() === 3, 'Brightwater empty submit does not flag the 3 required fields')
  t(await p.evaluate(() => document.activeElement?.name) === 'name', 'Brightwater empty submit does not focus the first error')
  await p.fill('#book-form [name=name]', 'Test'); await p.fill('#book-form [name=contact]', 'test@example.com'); await p.fill('#book-form [name=zip]', '146')
  await p.click('#book-form button[type=submit]')
  t(/5-digit/.test(await p.textContent('#err-zip')), 'Brightwater short ZIP is not explained')
  await p.fill('#book-form [name=zip]', '14607'); await p.click('#book-form button[type=submit]')
  t(await p.isVisible('#book-form .status'), 'Brightwater valid submit shows no confirmation')

  await p.goto('file://' + join(root, 'samples/tallpine/index.html'))
  const h0 = await p.evaluate(() => document.getElementById('f-panel').offsetHeight)
  await p.click('.pin[data-f="2"]')
  t(await p.getAttribute('.f-item[data-f="2"]', 'aria-pressed') === 'true', 'Tallpine pin does not select its list item')
  t(/boot/i.test(await p.textContent('#f-panel .f-text')), 'Tallpine panel does not update')
  await p.click('.f-item[data-f="1"]')
  t(await p.getAttribute('.pin[data-f="1"]', 'aria-pressed') === 'true', 'Tallpine list item does not select its pin')
  t(await p.evaluate(() => document.getElementById('f-panel').offsetHeight) === h0, 'Tallpine panel changes size when switching')
  await p.click('.req-form button[type=submit]')
  t(await p.locator('.req-form [aria-invalid="true"]').count() === 4, 'Tallpine empty submit does not flag address, concern, name and contact')
  t(await p.evaluate(() => document.activeElement?.name) === 'address', 'Tallpine empty submit does not focus the first error')
  await p.click('#services a[data-concern="A repair"]')
  t(await p.isChecked('.req-form input[name=concern][value="A repair"]') && await p.evaluate(() => document.activeElement?.name) === 'address', 'Tallpine repair link does not carry the concern into the request')
  await ctx.close()
}
await b.close()
if (fails.length) { console.error('BROWSER CHECKS FAILED\n- ' + fails.join('\n- ')); process.exit(1) }
console.log(`browser: ok (6 pages × 1440 and 390, sample interactions)${shots ? ', screenshots written to shots/' : ''}`)
