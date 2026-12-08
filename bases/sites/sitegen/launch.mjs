/**
 * The launch standard for a PUBLISHED premium site (live mode; previews and samples stay noindex and are exempt).
 * Markus, 2026-12-08: polished, found in search and AI answers, real reviews only, linked to the client's Google Business Profile.
 *
 *   photoName(m, subject, n)          descriptive file name: <business>-<subject>-<city>[-n].jpg
 *   reviewUrlFor(placeId)             Google's write-a-review link for a place
 *   launchCheck(dir, business, opts)  reads a built site and lists exactly what is missing, by section:
 *     1 images     every photo has a descriptive file name and real alt text (no camera names, no stuffing)
 *     2 google     profile and review links, "Find us on Google" in the footer and on the contact page,
 *                  sameAs + hasMap in the schema, and name, phone and address matching the Google listing
 *     3 reviews    no review or rating markup about the business itself, no testimonials without a source
 *     4 analytics  GA4 only with the client's own ID (script, policy and privacy text agree); none without one
 *     5 search     the plain facts on every page, robots.txt open to search and AI crawlers, sitemap.xml,
 *                  complete business schema, consistent FAQPage
 *   Owner actions we never do for them (they are printed as the handoff): set the Google profile's Website
 *   button to the live address, and ask for reviews from every customer the same way.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'

const slug = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const digits = (p) => String(p ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

export const GA4 = /^G-[A-Z0-9]{4,16}$/
export const GSC = /^[A-Za-z0-9_-]{10,100}$/
/**
 * True for an ID that is obviously not a client's own: the whole ID (after its fixed prefix) is a filler word, all X or 0, starts 1234,
 * or uses fewer than 4 different characters. A real ID that merely contains 0000 or 1234 passes. A dummy run says so with --dummy.
 */
export function isPlaceholder(id) {
  const core = String(id ?? '').replace(/^(G-|ChIJ)/i, '').replace(/^[_-]+/, '')
  if (!core) return false
  return /^(x+|0+|1234[\w-]*|(test|dummy|sample|example|placeholder|fake)[\w-]*)$/i.test(core) || new Set(core.toLowerCase().replace(/[^a-z0-9]/g, '')).size < 4
}
/** The place ID in a write-a-review link, and the cid (or place ID) in a profile link. */
const placeIdOf = (u) => (/[?&]placeid=([^&#]+)/.exec(u ?? '') ?? /g\.page\/r\/([^/?#]+)/.exec(u ?? '') ?? [])[1]
const cidOf = (u) => (/[?&](?:cid|ludocid)=([^&#]+)/.exec(u ?? '') ?? /[?&]query_place_id=([^&#]+)/.exec(u ?? '') ?? [])[1]

/** <business>-<subject>-<city>[-n].jpg, without a word repeated back to back (brightwater-hvac + hvac-ac-install → brightwater-hvac-ac-install). */
export function photoName(m, subject, n = 1, ext = '.jpg') {
  const words = [slug(m.name.replace(/\b(llc|inc|co|corp|ltd)\b\.?/gi, '')), slug(subject), slug(m.address?.addressLocality || m.city)].join('-').split('-').filter(Boolean)
  const out = words.filter((w, i) => w !== words[i - 1])
  return `${out.join('-')}${n > 1 ? `-${n}` : ''}${ext}`
}

export const reviewUrlFor = (placeId) => (placeId ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}` : null)

const CAMERA = /^(img|dsc|dscn|dcim|pxl|mvimg|photo|image|picture|screenshot|screen-shot|untitled|whatsapp-image|p\d|hero|how|proof|gallery|pic)([-_ ]?\d.*)?$/i

function pagesIn(dir) {
  const out = []
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (f.endsWith('.html')) out.push(p)
    }
  }
  walk(dir)
  return out.sort()
}

const ldOf = (html) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((x) => {
    try {
      const j = JSON.parse(x[1])
      return Array.isArray(j) ? j : j['@graph'] ?? [j]
    } catch {
      return [{ '@type': 'INVALID' }]
    }
  })
const textOf = (html) => norm(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'))
const BUSINESS_TYPES = /LocalBusiness|HomeAndConstructionBusiness|RealEstateAgent|Contractor|Plumber|Electrician|HVACBusiness|RoofingContractor|GeneralContractor|HousePainter|Locksmith|MovingCompany/

/**
 * Check a built live site against the launch standard. `business` is the record it was built from.
 * → { ok, sections: { images, google, reviews, analytics, search }: [missing...], notes: [...], handoff: [...] }
 */
export function launchCheck(dir, business, { dummy = false, tour, tourConcept = false } = {}) {
  const S = { images: [], google: [], reviews: [], analytics: [], search: [] }
  const notes = []
  const b = business
  const g = b.google ?? {}
  const rel = (p) => relative(dir, p)
  const pages = pagesIn(dir)
  const html = Object.fromEntries(pages.map((p) => [rel(p), readFileSync(p, 'utf8')]))
  // The property tour (ship.mjs --tour) is its own app under tour/: no site footer, facts line or analytics, and some views are
  // noindex. Its photos still need real names and alt text when they are the client's own; the labelled concept demo's are not.
  const tourPrefix = tour ?? (existsSync(join(dir, 'tour')) ? 'tour/' : null)
  const inTour = (f) => Boolean(tourPrefix) && f.startsWith(tourPrefix)
  const content = Object.entries(html).filter(([f]) => f !== '404.html' && !inTour(f))
  if (tourPrefix && Object.keys(html).some(inTour)) notes.push(`tour pages under /${tourPrefix} are checked for photo names and alt text only${tourConcept ? ' (skipped: the labelled concept demo, not the client\'s photos)' : ''}`)
  if (!pages.length) return { ok: false, sections: { ...S, search: ['no pages found in ' + dir] }, notes, handoff: [] }
  if (b.sample) notes.push('this business is marked sample: a published site must not be (samples are noindex and exempt)')
  for (const [f, h] of content) if (/<meta name="robots" content="noindex/.test(h)) S.search.push(`${f} is noindex: build it live, not preview or sample`)

  // 1 images -------------------------------------------------------------------------------------------
  const city = slug(b.address?.addressLocality ?? (typeof b.areaServed?.[0] === 'string' ? b.areaServed[0] : b.areaServed?.[0]?.name) ?? '')
  const nameWords = slug(b.name).split('-').filter((w) => w.length > 2 && !['llc', 'inc', 'the', 'and'].includes(w))
  const seen = new Set()
  for (const [f, h] of Object.entries(html)) {
    if (inTour(f) && tourConcept) continue
    for (const tag of h.match(/<img\b[^>]*>/g) ?? []) {
      const src = (tag.match(/\bsrc="([^"]+)"/) ?? [])[1] ?? ''
      if (!src || /^data:|\.svg(\?|$)/.test(src)) continue
      const remote = /^https?:/.test(src)
      const file = basename(src.split('?')[0])
      const stem = file.replace(/(-\d{3,4})?\.(jpe?g|png|webp|avif)$/i, '')
      const alt = (tag.match(/\balt="([^"]*)"/) ?? [])[1]
      const key = `${src}|${alt}`
      if (seen.has(key)) continue
      seen.add(key)
      if (remote) S.images.push(`${f}: ${src} is loaded from another site; ship the photo with the build under a descriptive name`)
      else if (!existsSync(join(dir, src.split('?')[0]))) S.images.push(`${f}: ${src} is not in the build`)
      if (CAMERA.test(stem) || !/^[a-z0-9]+(-[a-z0-9]+){2,}$/.test(stem)) S.images.push(`${f}: "${file}" is not a descriptive name (want <business>-<subject>-<city>.jpg)`)
      else {
        if (!nameWords.some((w) => stem.includes(w))) S.images.push(`${f}: "${file}" does not name the business`)
        if (city && !stem.includes(city)) S.images.push(`${f}: "${file}" does not name the city (${city})`)
      }
      if (alt === undefined || !norm(alt)) S.images.push(`${f}: ${file} has no alt text`)
      else {
        const a = norm(alt)
        if (a.length < 15) S.images.push(`${f}: ${file} alt "${a}" is too short to say what is in the photo`)
        if (a.length > 160) S.images.push(`${f}: ${file} alt is ${a.length} characters; describe the photo, don't stuff it`)
        if (/\.(jpe?g|png|webp)\b|^img[_ -]?\d/i.test(a)) S.images.push(`${f}: ${file} alt is a file name`)
        const lc = a.toLowerCase()
        const count = (w) => (w ? lc.split(w.toLowerCase()).length - 1 : 0)
        if (count(b.name) > 1 || count(city.replace(/-/g, ' ')) > 1 || (a.match(/,/g) ?? []).length >= 4 || /\b(best|top[- ]rated|#1|near me|cheap)\b/i.test(a))
          S.images.push(`${f}: ${file} alt reads as keywords ("${a.slice(0, 80)}")`)
      }
    }
  }
  for (const p of b.photos ?? []) if (p.file && !p.subject) S.images.push(`photo ${basename(p.file)} has no "subject" (what the photo shows), so it cannot get a descriptive name`)

  // 2 google business profile --------------------------------------------------------------------------
  const https = (u) => /^https:\/\/[^\s"'<>]+$/.test(u ?? '')
  if (!https(g.url)) S.google.push('business.google.url (the Google Business Profile or Maps link) is missing')
  else if (!/^https:\/\/(www\.)?(google\.[a-z.]+|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|g\.page|goo\.gl)\//.test(g.url)) S.google.push(`business.google.url is not a Google address: ${g.url}`)
  if (!https(g.reviewUrl)) S.google.push('business.google.reviewUrl (the write-a-review link from the place ID) is missing')
  else if (!/^https:\/\/(search\.google\.com\/local\/writereview\?placeid=|g\.page\/r\/)/.test(g.reviewUrl)) S.google.push(`business.google.reviewUrl is not a Google write-a-review link: ${g.reviewUrl}`)
  const pid = placeIdOf(g.reviewUrl), cid = cidOf(g.url)
  if (pid && isPlaceholder(pid) && !dummy) S.google.push(`business.google.reviewUrl place ID "${pid}" looks like a placeholder, not the client's own`)
  if (cid && isPlaceholder(cid) && !dummy) S.google.push(`business.google.url cid "${cid}" looks like a placeholder, not the client's own profile`)
  const dummyGoogle = (pid && isPlaceholder(pid)) || (cid && isPlaceholder(cid))
  const findLink = (h) => g.url && new RegExp(`<a [^>]*href="${g.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;')}"[^>]*>[^<]*Find us on Google`).test(h)
  for (const [f, h] of content) {
    const foot = h.slice(h.lastIndexOf('<footer'))
    if (!findLink(foot)) S.google.push(`${f}: no "Find us on Google" link in the footer`)
  }
  const contact = html['contact/index.html'] ?? ''
  if (!contact) S.google.push('there is no contact page')
  else {
    const main = contact.slice(contact.indexOf('<main'), contact.indexOf('</main>'))
    if (!findLink(main)) S.google.push('contact page: no "Find us on Google" link in the page itself')
    if (g.reviewUrl && !main.includes(`href="${g.reviewUrl.replace(/&/g, '&amp;')}"`)) S.google.push('contact page: no link to leave a Google review')
  }
  const home = html['index.html'] ?? ''
  const biz = ldOf(home).find((n) => BUSINESS_TYPES.test(String(n['@type'])))
  if (!biz) S.search.push('home page: no business schema (JSON-LD)')
  else {
    if (g.url && !(biz.sameAs ?? []).includes(g.url)) S.google.push('schema: sameAs does not include the Google profile URL')
    if (g.url && biz.hasMap !== g.url) S.google.push('schema: hasMap is not the Google profile URL')
  }
  const L = g.listing
  if (!L) S.google.push('business.google.listing (name, phone, address as Google shows them) is missing, so name, phone and address cannot be compared')
  else {
    if (norm(L.name) !== norm(b.name)) S.google.push(`name differs from the Google listing: site "${b.name}", Google "${L.name}"`)
    if (digits(L.phone) !== digits(b.telephone)) S.google.push(`phone differs from the Google listing: site ${b.telephone}, Google ${L.phone}`)
    if (b.showAddress && b.address?.streetAddress) {
      const want = norm(L.address).toLowerCase()
      for (const part of [b.address.streetAddress, b.address.addressLocality, b.address.postalCode].filter(Boolean))
        if (!want.includes(norm(part).toLowerCase())) S.google.push(`address differs from the Google listing: "${part}" is not in "${L.address}"`)
    } else if (L.address && b.address?.addressLocality && !norm(L.address).toLowerCase().includes(norm(b.address.addressLocality).toLowerCase()))
      S.google.push(`city differs from the Google listing: site "${b.address.addressLocality}", Google "${L.address}"`)
    const foot = home.slice(home.lastIndexOf('<footer'))
    if (!textOf(foot).includes(norm(b.name))) S.google.push('footer does not show the business name as listed')
    // The engine writes the record and the listing from the same Places read, so a match there proves nothing on its own.
    if (L.sameSource) notes.push('UNVERIFIED name, phone and address: the record and google.listing come from the same Places read. Re-read the live listing (or have the owner confirm it) and record it as google.listing with checkedAt before launch')
  }

  // 3 real reviews only -----------------------------------------------------------------------------------
  for (const [f, h] of Object.entries(html)) {
    for (const n of ldOf(h)) {
      const s = JSON.stringify(n)
      if (/"@type":"INVALID"/.test(s)) S.search.push(`${f}: a JSON-LD block does not parse`)
      if (/"aggregateRating"|"@type":"(AggregateRating|Review)"|"review":/.test(s)) S.reviews.push(`${f}: review or rating markup about the business itself (Google ignores or penalises self-serving review markup; show the rating as a linked fact)`)
    }
    if (/class="[^"]*\btestimonial/i.test(h)) S.reviews.push(`${f}: a testimonial block; quote real reviews only with a link to where they were posted`)
    for (const q of h.match(/<blockquote\b[^>]*>/g) ?? []) if (!/\bcite="https:\/\//.test(q)) S.reviews.push(`${f}: a quote without a cite link to where it was posted`)
    if (/\b(5|five)[- ]star reviews? (guaranteed|for a discount)|review us (and|for) (get|a|\d+%)/i.test(textOf(h))) S.reviews.push(`${f}: offers something for a review`)
  }
  if (g.rating && !content.some(([, h]) => g.url && h.includes(`href="${g.url.replace(/&/g, '&amp;')}"`) && h.includes(String(g.rating)))) S.reviews.push('the Google rating is shown without a link to the reviews')

  // 4 analytics -----------------------------------------------------------------------------------------------
  const id = b.analytics?.ga4
  const privacy = html['privacy/index.html'] ?? ''
  const hdrs = existsSync(join(dir, '_headers')) ? readFileSync(join(dir, '_headers'), 'utf8') : ''
  if (id) {
    if (!GA4.test(id)) S.analytics.push(`analytics.ga4 "${id}" is not a GA4 measurement ID (G-XXXXXXXXXX)`)
    else if (isPlaceholder(id) && !dummy) S.analytics.push(`analytics.ga4 "${id}" looks like a placeholder, not the client's own ID`)
    for (const [f, h] of content) if (!h.includes(`data-ga="${id}"`)) S.analytics.push(`${f}: GA4 is configured but the page does not load it`)
    if (!existsSync(join(dir, 'assets/ga.js'))) S.analytics.push('assets/ga.js is missing')
    if (!/script-src[^;\n]*https:\/\/www\.googletagmanager\.com/.test(hdrs)) S.analytics.push('_headers: the Content-Security-Policy does not allow the GA4 script')
    if (!/connect-src[^;\n]*google-analytics\.com/.test(hdrs)) S.analytics.push('_headers: the Content-Security-Policy does not allow GA4 to send')
    if (!/Google Analytics/.test(privacy) || /no analytics/.test(privacy)) S.analytics.push('privacy policy does not describe Google Analytics')
  } else {
    if (content.some(([, h]) => /googletagmanager|gtag\(|data-ga=/.test(h)) || existsSync(join(dir, 'assets/ga.js'))) S.analytics.push('an analytics script ships without the client\'s GA4 ID')
    if (!/no analytics/.test(privacy)) S.analytics.push('privacy policy should say the site has no analytics')
    notes.push('no GA4 ID: the site ships without analytics (add the client\'s own analytics.ga4 to measure visits)')
  }
  const gsc = b.analytics?.searchConsole
  if (gsc && !home.includes(`<meta name="google-site-verification" content="${gsc}">`)) S.analytics.push('Search Console verification is configured but the home page does not carry it')
  if (gsc && isPlaceholder(gsc) && !dummy) S.analytics.push(`analytics.searchConsole "${gsc}" looks like a placeholder`)
  if (!gsc) notes.push('no Search Console verification: verify the domain in Search Console (DNS or analytics.searchConsole) and submit sitemap.xml')
  if (dummy && (isPlaceholder(id) || isPlaceholder(gsc) || dummyGoogle)) notes.push('DUMMY CONFIG: placeholder IDs were accepted for this run only; never publish them')

  // 5 search and AI answers ----------------------------------------------------------------------------------
  const phoneText = (() => { const d = digits(b.telephone); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : b.telephone })()
  const town = b.address?.addressLocality ?? (typeof b.areaServed?.[0] === 'string' ? b.areaServed[0] : b.areaServed?.[0]?.name)
  for (const [f, h] of content) {
    const t = textOf(h)
    const miss = [
      !t.includes(norm(b.name)) && 'the business name',
      !t.includes(phoneText) && 'the phone number',
      town && !t.includes(town) && `the city (${town})`,
      b.hoursText?.length && !/Hours:/.test(t) && 'the hours',
      !/class="[^"]*\bfoot-facts\b/.test(h) && 'the plain-facts line (who, what, where)',
    ].filter(Boolean)
    if (miss.length) S.search.push(`${f}: page text is missing ${miss.join(', ')}`)
  }
  const robots = existsSync(join(dir, 'robots.txt')) ? readFileSync(join(dir, 'robots.txt'), 'utf8') : ''
  if (!robots) S.search.push('robots.txt is missing')
  else {
    if (/Disallow:\s*\/\s*$/m.test(robots)) S.search.push('robots.txt blocks crawlers')
    for (const bot of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot']) if (!new RegExp(`User-agent: ${bot}\\s*\\nAllow: /`, 'i').test(robots)) S.search.push(`robots.txt does not allow ${bot}`)
    if (!/^Sitemap: https:\/\/\S+sitemap\.xml/m.test(robots)) S.search.push('robots.txt does not point to the sitemap')
  }
  const sitemap = existsSync(join(dir, 'sitemap.xml')) ? readFileSync(join(dir, 'sitemap.xml'), 'utf8') : ''
  if (!sitemap) S.search.push('sitemap.xml is missing')
  else
    for (const [f] of content) {
      const path = f === 'index.html' ? '' : f.replace(/index\.html$/, '')
      if (!new RegExp(`<loc>https://[^<]+/${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>`).test(sitemap)) S.search.push(`sitemap.xml does not list /${path}`)
    }
  if (biz) {
    for (const k of ['name', 'telephone', 'url', 'areaServed']) if (!biz[k]) S.search.push(`schema: business is missing ${k}`)
    if (biz.name && norm(biz.name) !== norm(b.name)) S.search.push('schema: business name differs from the page')
    if (b.hoursText?.length && !biz.openingHoursSpecification?.length) S.search.push('schema: business has no opening hours')
    if (!biz.makesOffer?.length) S.search.push('schema: business lists no services')
  }
  for (const [f, h] of Object.entries(html))
    for (const n of ldOf(h)) {
      if (n['@type'] === 'FAQPage') {
        const qs = n.mainEntity ?? []
        if (!qs.length) S.search.push(`${f}: FAQPage has no questions`)
        for (const q of qs) if (!q.name || !q.acceptedAnswer?.text) S.search.push(`${f}: FAQPage question without an answer`)
        const visible = textOf(h)
        for (const q of qs) if (q.name && !visible.includes(norm(q.name))) S.search.push(`${f}: FAQPage question not shown on the page: "${q.name.slice(0, 60)}"`)
      }
      if (n.telephone && digits(n.telephone) !== digits(b.telephone)) S.search.push(`${f}: schema phone ${n.telephone} differs from the site's`)
    }

  const handoff = [
    `Owner: in your Google Business Profile, set the Website button to ${b.url} (we never sign in to your profile).`,
    'Owner: check that Directions and Call on the profile open your address and your number, the same as the site footer.',
    `Owner: after each finished job, ask every customer the same way for a Google review with ${g.reviewUrl ?? 'the review link'}: no picking happy customers, no discounts or gifts for reviews, and never write or edit a review for anyone.`,
    'Automaton: submit sitemap.xml in Search Console once the domain is verified.',
  ]
  const ok = Object.values(S).every((x) => !x.length)
  return { ok, sections: S, notes, handoff }
}

/** The report as text, one section at a time. */
export function formatReport(r) {
  const names = { images: '1 Image names and alt text', google: '2 Google Business Profile', reviews: '3 Real reviews only', analytics: '4 Analytics', search: '5 Search and AI answers' }
  const out = []
  for (const [k, title] of Object.entries(names)) {
    const miss = r.sections[k]
    out.push(`${miss.length ? 'FAIL' : 'PASS'}  ${title}`)
    for (const m of miss) out.push(`      - ${m}`)
  }
  if (r.notes.length) out.push('', 'Notes:', ...r.notes.map((n) => `  - ${n}`))
  out.push('', 'Handoff:', ...r.handoff.map((h) => `  - ${h}`), '', r.ok ? 'LAUNCH CHECK: PASS' : `LAUNCH CHECK: FAIL (${Object.values(r.sections).flat().length} missing)`)
  return out.join('\n')
}
