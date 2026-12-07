/**
 * The preview pitch page for one agent or brokerage: a sample walkthrough and the click-through
 * building explorer, made only from demo material: the kit's fictional Aurelle Tower
 * (illustrated placeholders, no photographs) and the AI-made sample house once its walkthrough
 * has been approved. Never a scraped or listing photo: nothing about their listings is copied
 * into the page beyond counts the site check already made.
 *
 * Self-contained folder (index.html, explorer/, sample/), so the bridge can serve it behind a
 * signed link and nothing loads from anywhere else.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { money } from './score.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const KIT_EXPLORER = resolve(HERE, '../../../sites/kit/public/explorer')
export const SAMPLE_LABEL = 'Sample only: a fictional AI-made house. Not a real property, not your listing.'
export const EXPLORER_LABEL = 'Concept demo: a fictional building (Aurelle Tower) with illustrated placeholder images. Not a real building, not your listing.'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The explorer as a standalone copy: its booking widget and assistant call the kit, which a preview must not reach. */
export function standaloneExplorer(js) {
  const fetchKit = /fetch\(`\$\{kit\.base\}\/api\/site\?site=\$\{encodeURIComponent\(siteId\)\}`\)[\s\S]*?\.catch\(\(\) => \{\}\)/
  const widget = /const widget = document\.createElement\('script'\)[\s\S]*?document\.body\.append\(widget\)/
  if (!fetchKit.test(js) || !widget.test(js)) throw new Error('the explorer changed: update standaloneExplorer in bases/realestate/engine/lib/preview.mjs')
  return js.replace(fetchKit, '/* preview: no kit */').replace(widget, '/* preview: no widget */')
}

/** What we saw on their public pages, as plain true sentences. Nothing is claimed that was not read. */
export function findings(lead) {
  const out = []
  const s = lead.site?.status
  const re = lead.site?.re
  if (s === 'none') out.push("We couldn't find a website on your Google listing.")
  else if (s === 'social') out.push('Your Google listing points to a social page rather than a site of your own.')
  else if (s === 'parked') out.push('Your web address shows a placeholder page.')
  else if (s === 'broken') out.push("Your website wasn't loading when we looked.")
  else if (s === 'weak') for (const n of (lead.site.notes ?? []).slice(0, 3)) out.push(n)
  if (re) {
    if (re.listings) out.push(`Your home page shows about ${re.listings} listings${re.prices?.length ? `, around ${money(Math.min(...re.prices))} to ${money(Math.max(...re.prices))}` : ''}.`)
    out.push(re.video ? 'You already show video on your home page; this adds a room-to-room walkthrough and an explorer for the larger listings.' : 'We saw no video on your home page (we only looked at the home page).')
  }
  return out
}

/**
 * Write the preview into `outDir`. `sample` (optional) is the approved AI-house walkthrough:
 * { video, poster } paths. Without it the page says the sample is on its way, rather than
 * showing anything that isn't a real camera move.
 */
export function build(lead, { outDir, sample = null, kitExplorer = KIT_EXPLORER, now = new Date() } = {}) {
  mkdirSync(join(outDir, 'explorer'), { recursive: true })
  // The whole explorer folder except `walk/`, which holds a client's own photos and video, never demo material.
  cpSync(kitExplorer, join(outDir, 'explorer'), { recursive: true, filter: (src) => relative(kitExplorer, src).split(sep)[0] !== 'walk' })
  writeFileSync(join(outDir, 'explorer', 'explorer.js'), standaloneExplorer(readFileSync(join(kitExplorer, 'explorer.js'), 'utf8')))

  let hasSample = false
  if (sample?.video && existsSync(sample.video)) {
    mkdirSync(join(outDir, 'sample'), { recursive: true })
    cpSync(sample.video, join(outDir, 'sample', 'walkthrough.mp4'))
    if (sample.poster && existsSync(sample.poster)) cpSync(sample.poster, join(outDir, 'sample', 'poster.jpg'))
    hasSample = true
  }
  const poster = hasSample && sample.poster && existsSync(sample.poster)
  const found = findings(lead)
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">
<title>Preview for ${esc(lead.name)}: listing walkthroughs and a building explorer</title>
<style>
:root{--bg:#0d1017;--surface:#151a24;--ink:#f1ede6;--muted:#9aa3b2;--line:rgba(241,237,230,.16);--accent:#e3ac8c}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}
main{max-width:56rem;margin:0 auto;padding:1.5rem 1.1rem 4rem}
.tag{display:inline-block;padding:.25rem .7rem;border:1px solid var(--line);border-radius:99px;color:var(--muted);font-size:.8rem;letter-spacing:.04em;text-transform:uppercase}
h1{font-size:clamp(1.8rem,5vw,2.8rem);line-height:1.15;margin:.8rem 0 .6rem;font-weight:600}h2{font-size:1.3rem;margin:2.6rem 0 .5rem}
p{margin:.4rem 0}.lede{color:var(--muted);font-size:1.1rem}.note{color:var(--muted);font-size:.85rem;margin-top:.5rem}
ul{padding-left:1.2rem}li{margin:.3rem 0}
.frame{margin-top:1rem;border:1px solid var(--line);border-radius:.8rem;overflow:hidden;background:var(--surface)}
video,iframe{display:block;width:100%;border:0;background:#000}video{aspect-ratio:16/9}iframe{height:min(40rem,80vh)}
.pending{aspect-ratio:16/9;display:grid;place-items:center;text-align:center;padding:1.5rem;color:var(--muted)}
a{color:var(--accent)}ol li{margin:.5rem 0}
</style></head><body><main>
<span class="tag">Preview · prepared for ${esc(lead.name)} · not published</span>
<h1>Walkthroughs and a building explorer for ${esc(lead.name)}'s listings</h1>
<p class="lede">For each listing, a smooth room-to-room video walkthrough made from the photos you already have, and for full-floor or building listings, a click-through explorer buyers can look around.</p>

${found.length ? `<h2>What we noticed</h2><ul>${found.map((f) => `<li>${esc(f)}</li>`).join('')}</ul><p class="note">From your public pages and Google listing only.</p>` : ''}

<h2>A sample walkthrough</h2>
<div class="frame">${
    hasSample
      ? `<video controls playsinline preload="metadata"${poster ? ' poster="sample/poster.jpg"' : ''} src="sample/walkthrough.mp4"></video>`
      : '<div class="pending"><p>The sample walkthrough is being made. It will show one continuous camera move from room to room through a fictional house.</p></div>'
  }</div>
<p class="note">${esc(SAMPLE_LABEL)}</p>

<h2>A click-through building explorer</h2>
<div class="frame"><iframe src="explorer/?p=aurelle" title="Building explorer demo" loading="lazy"></iframe></div>
<p class="note">${esc(EXPLORER_LABEL)} <a href="explorer/?p=aurelle" target="_blank" rel="noreferrer">Open it full screen</a>.</p>

<h2>How it would work</h2>
<ol>
<li>You send the listing's photos, and a floor plan if there is one. We use only photos you supply and have the rights to.</li>
<li>We make the walkthrough, and the explorer where a building has several residences, and show you before anything is shared.</li>
<li>Anything AI-made or staged is labelled, wherever the platform or MLS requires it. Nothing is published without your approval.</li>
</ol>
<p class="note">Preview built ${esc(now.toISOString().slice(0, 10))}. Sample imagery is illustrated or AI-made; no real listing photo is used on this page.</p>
</main></body></html>`
  writeFileSync(join(outDir, 'index.html'), html)
  return { hasSample }
}
