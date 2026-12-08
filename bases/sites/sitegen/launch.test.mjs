// node --test sitegen/launch.test.mjs : the launch standard for a published premium site (sitegen/launch.mjs).
// Builds the Palmetto & Pine sample LIVE (sample switched off) with labelled dummy Google and analytics config, proves the check
// passes, then breaks each of the five sections in turn and proves the check names what is missing. No network, nothing published.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from './sitegen.mjs'
import { isPlaceholder, launchCheck, photoName, reviewUrlFor } from './launch.mjs'
import { fromLead } from '../engine/lib/business.mjs'

const KIT = { url: 'https://kit.example', site: 'palmetto-test', features: { assistant: false, booking: false, followup: false } }
const SAMPLE = JSON.parse(readFileSync(new URL('./samples/palmetto-pine.json', import.meta.url), 'utf8'))
const tmp = () => mkdtempSync(join(tmpdir(), 'launch-'))

/** Palmetto as if it were a client launching: dummy IDs, all labelled DUMMY, and two "camera" photos given as files. */
function client(over = {}) {
  const dir = tmp()
  const files = ['IMG_4382.jpg', 'IMG_4383.jpg'].map((f) => { const p = join(dir, f); writeFileSync(p, 'not a real photo'); return p })
  return {
    ...SAMPLE,
    sample: false,
    google: {
      rating: 4.8, reviews: 37, url: 'https://maps.google.com/?cid=0000000000000000001',
      reviewUrl: reviewUrlFor('ChIJ_DUMMY_TEST_PLACE_ID'),
      listing: { name: 'Palmetto & Pine Residential', phone: '(305) 555-0118', address: 'Miami, FL, USA' },
    },
    analytics: { ga4: 'G-DUMMY0TEST', searchConsole: 'DUMMY-search-console-token-TEST' },
    photos: [
      { file: files[0], subject: 'Brickell condo living room at dusk', alt: 'Living room of a Brickell condo at dusk, with floor-to-ceiling windows over Biscayne Bay', width: 1600, height: 1067 },
      { file: files[1], subject: 'Coral Gables house front', alt: 'Front of a two-storey Mediterranean-style house on a tree-lined street in Coral Gables', width: 1600, height: 1067 },
    ],
    ...over,
  }
}
function site(biz) {
  const out = tmp()
  build(biz, { mode: 'live', outDir: out, kit: KIT, dummy: true })
  return out
}
const flat = (r) => Object.values(r.sections).flat().join('\n')

test('photo names describe the business, the subject and the city', () => {
  const m = { name: 'Brightwater HVAC LLC', city: 'Tampa' }
  assert.equal(photoName(m, 'HVAC AC install'), 'brightwater-hvac-ac-install-tampa.jpg')
  assert.equal(photoName(m, 'duct cleaning', 2), 'brightwater-hvac-duct-cleaning-tampa-2.jpg')
  assert.equal(reviewUrlFor('ChIJabc'), 'https://search.google.com/local/writereview?placeid=ChIJabc')
})

test('a complete live build passes all five sections (dummy IDs accepted only with dummy, and said so)', () => {
  const biz = client()
  const dir = site(biz)
  assert.ok(existsSync(join(dir, 'assets/photos/palmetto-and-pine-residential-brickell-condo-living-room-at-dusk-miami.jpg')))
  assert.ok(!existsSync(join(dir, 'assets/photos/IMG_4382.jpg')), 'the camera name never ships')
  const r = launchCheck(dir, biz, { dummy: true })
  assert.equal(flat(r), '', flat(r))
  assert.ok(r.ok)
  assert.match(r.notes.join('\n'), /DUMMY CONFIG/)
  assert.match(r.handoff.join('\n'), /Website button to https:\/\/palmetto-pine-sample\.example/)
  const strict = launchCheck(dir, biz)
  assert.ok(!strict.ok, 'without --dummy, placeholder IDs fail')
  assert.match(strict.sections.analytics.join('\n'), /looks like a placeholder/)
  assert.match(strict.sections.google.join('\n'), /place ID "ChIJ_DUMMY_TEST_PLACE_ID" looks like a placeholder/)
  assert.match(strict.sections.google.join('\n'), /cid "0000000000000000001" looks like a placeholder/)
})

test('1 images: a camera file name, a missing subject and stuffed or empty alt text fail', () => {
  const biz = client()
  biz.photos = [{ ...biz.photos[0], subject: undefined }, { ...biz.photos[1], alt: 'best realtor Miami, Miami homes, condos, Brickell, near me' }]
  const r = launchCheck(site(biz), biz, { dummy: true })
  const s = r.sections.images.join('\n')
  assert.match(s, /"IMG_4382\.jpg" is not a descriptive name/)
  assert.match(s, /has no "subject"/)
  assert.match(s, /reads as keywords/)
  const bare = client()
  bare.photos = [{ ...bare.photos[0], alt: '' }]
  assert.match(launchCheck(site(bare), bare, { dummy: true }).sections.images.join('\n'), /has no alt text/)
})

test('2 google: missing profile or review link, and a name or phone that differs from the listing, fail', () => {
  const none = client({ google: { rating: 4.8, reviews: 37, url: undefined } })
  const s = launchCheck(site(none), none, { dummy: true }).sections.google.join('\n')
  assert.match(s, /google\.url .* is missing/)
  assert.match(s, /reviewUrl .* is missing/)
  assert.match(s, /no "Find us on Google" link in the footer/)
  assert.match(s, /listing .* is missing/)
  const off = client()
  off.google = { ...off.google, listing: { name: 'Palmetto and Pine Realty', phone: '(305) 555-0199', address: 'Fort Lauderdale, FL' } }
  const t = launchCheck(site(off), off, { dummy: true }).sections.google.join('\n')
  assert.match(t, /name differs from the Google listing/)
  assert.match(t, /phone differs from the Google listing/)
  assert.match(t, /city differs from the Google listing/)
})

test('3 reviews: self-serving rating markup and unsourced testimonials fail', () => {
  const biz = client()
  const dir = site(biz)
  const f = join(dir, 'about/index.html')
  const h = readFileSync(f, 'utf8')
  writeFileSync(f, h.replace('</head>', '<script type="application/ld+json">{"@type":"LocalBusiness","name":"x","aggregateRating":{"ratingValue":5}}</script></head>').replace('</main>', '<blockquote class="testimonial">Best agent ever!</blockquote></main>'))
  const s = launchCheck(dir, biz, { dummy: true }).sections.reviews.join('\n')
  assert.match(s, /review or rating markup/)
  assert.match(s, /testimonial block/)
  assert.match(s, /quote without a cite link/)
})

test('4 analytics: GA4 loads only with an ID, the policy and privacy text follow it', () => {
  const off = client({ analytics: undefined })
  const dir = site(off)
  const r = launchCheck(dir, off)
  assert.deepEqual(r.sections.analytics, [])
  assert.ok(!existsSync(join(dir, 'assets/ga.js')))
  assert.doesNotMatch(readFileSync(join(dir, 'index.html'), 'utf8'), /googletagmanager|data-ga=/)
  assert.match(readFileSync(join(dir, 'privacy/index.html'), 'utf8'), /no analytics/)
  assert.doesNotMatch(readFileSync(join(dir, '_headers'), 'utf8'), /googletagmanager/)
  const on = client()
  const d2 = site(on)
  assert.match(readFileSync(join(d2, 'privacy/index.html'), 'utf8'), /uses Google Analytics/)
  assert.match(readFileSync(join(d2, '_headers'), 'utf8'), /script-src 'self' https:\/\/www\.googletagmanager\.com/)
  assert.match(readFileSync(join(d2, 'index.html'), 'utf8'), /<meta name="google-site-verification" content="DUMMY-search-console-token-TEST">/)
  writeFileSync(join(d2, 'privacy/index.html'), readFileSync(join(off ? dir : d2, 'privacy/index.html'), 'utf8'))
  assert.match(launchCheck(d2, on, { dummy: true }).sections.analytics.join('\n'), /privacy policy does not describe Google Analytics/)
  const bad = client({ analytics: { ga4: 'UA-12345-1' } })
  assert.match(launchCheck(site(bad), bad).sections.analytics.join('\n'), /not a GA4 measurement ID/)
  const preview = tmp()
  build({ ...on, sample: true }, { mode: 'preview', outDir: preview })
  assert.ok(!existsSync(join(preview, 'assets/ga.js')), 'previews never load analytics')
})

test('5 search: crawlers, sitemap, plain facts and schema are required', () => {
  const biz = client()
  const dir = site(biz)
  const robots = readFileSync(join(dir, 'robots.txt'), 'utf8')
  for (const bot of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot']) assert.match(robots, new RegExp(`User-agent: ${bot}\\nAllow: /`))
  const home = readFileSync(join(dir, 'index.html'), 'utf8')
  assert.match(home, /"hasMap":"https:\/\/maps\.google\.com\/\?cid=0000000000000000001"/)
  assert.doesNotMatch(home, /aggregateRating/)
  writeFileSync(join(dir, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
  writeFileSync(join(dir, 'about/index.html'), readFileSync(join(dir, 'about/index.html'), 'utf8').replace(/<p class="small foot-facts">[\s\S]*?<\/p>/, ''))
  writeFileSync(join(dir, 'sitemap.xml'), '<urlset></urlset>')
  const s = launchCheck(dir, biz, { dummy: true }).sections.search.join('\n')
  assert.match(s, /robots\.txt blocks crawlers/)
  assert.match(s, /does not allow OAI-SearchBot/)
  assert.match(s, /about\/index\.html: page text is missing .*plain-facts line/)
  assert.match(s, /sitemap\.xml does not list \/services\//)
  const sample = tmp()
  build(SAMPLE, { mode: 'live', outDir: sample, kit: KIT })
  assert.match(launchCheck(sample, SAMPLE).sections.search.join('\n'), /noindex/, 'a sample is noindex, so it can never pass as published')
})

// ---------------------------------------------------------------- review fixes (independent review of eac83e9)

test('placeholder IDs are whole-ID fillers or low-entropy; real IDs that contain 0000 or 1234 pass', () => {
  for (const id of ['G-XXXXXXXXXX', 'G-0000000000', 'G-1234567890', 'G-DUMMY0TEST', 'G-TESTABCDEF', 'G-AAAAAA11', 'ChIJ_DUMMY_TEST_PLACE_ID', '0000000000000000001', 'DUMMY-search-console-token-TEST'])
    assert.ok(isPlaceholder(id), id)
  for (const id of ['G-7Q0000XZK2', 'G-4K1234QZ9P', 'G-H5B2LQ8RWE', 'ChIJN1t_tDeuEmsRUsoyG83frY4', '13153204868062719548', 'aB3dE5fG7hJ9kL1mN3pQ5rS'])
    assert.ok(!isPlaceholder(id), id)
})

test('a sample built live never loads analytics or Search Console, even with IDs in its record', () => {
  const dir = tmp()
  build({ ...client(), sample: true }, { mode: 'live', outDir: dir, kit: KIT })
  const home = readFileSync(join(dir, 'index.html'), 'utf8')
  assert.ok(!existsSync(join(dir, 'assets/ga.js')))
  assert.doesNotMatch(home, /data-ga=|google-site-verification/)
  assert.doesNotMatch(readFileSync(join(dir, '_headers'), 'utf8'), /googletagmanager|google-analytics/)
  assert.match(readFileSync(join(dir, 'privacy/index.html'), 'utf8'), /no analytics/)
})

test('build() refuses placeholder analytics IDs unless the build is a labelled dummy', () => {
  assert.throws(() => build(client(), { mode: 'live', outDir: tmp(), kit: KIT }), /analytics\.ga4 "G-DUMMY0TEST" looks like a placeholder/)
  assert.throws(() => build(client({ analytics: { searchConsole: 'DUMMY-search-console-token-TEST' } }), { mode: 'live', outDir: tmp(), kit: KIT }), /searchConsole/)
  assert.doesNotThrow(() => build(client({ analytics: { ga4: 'G-H5B2LQ8RWE' } }), { mode: 'live', outDir: tmp(), kit: KIT }))
})

test('GA4 runs with Google signals and ad personalisation off, as the privacy text says', () => {
  const js = readFileSync(join(site(client()), 'assets/ga.js'), 'utf8')
  assert.match(js, /gtag\('config',id,\{allow_google_signals:false,allow_ad_personalization_signals:false\}\)/)
})

test('photos: alt text is checked on remote images too, and same-named photos never overwrite each other', () => {
  const biz = client()
  const dir = site({ ...biz, photos: [...biz.photos, { ...biz.photos[0] }, { file: biz.photos[1].file, alt: biz.photos[0].alt }] })
  const photos = readdirSync(join(dir, 'assets/photos')).sort()
  assert.equal(photos.length, 4, photos.join(', '))
  assert.ok(photos.includes('palmetto-and-pine-residential-brickell-condo-living-room-at-dusk-miami-2.jpg'))
  const remote = client({ photos: [{ src: 'https://cdn.example/IMG_9.jpg', alt: '', width: 800, height: 600 }] })
  const s = launchCheck(site(remote), remote, { dummy: true }).sections.images.join('\n')
  assert.match(s, /has no alt text/)
  assert.match(s, /loaded from another site/)
})

test('a listing from the same Places read as the record is marked unverified', () => {
  const b = fromLead({ id: 'pl_X', placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4', name: 'X Roofing', trade: 'roofing', phone: '+16095550101', phoneDisplay: '(609) 555-0101', address: '1 Main St, Trenton, NJ 08608, USA', city: 'Trenton', state: 'NJ', mapsUrl: 'https://maps.google.com/?cid=13153204868062719548', foundAt: '2026-12-08T00:00:00Z' })
  assert.equal(b.google.reviewUrl, 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4')
  assert.equal(b.google.listing.sameSource, true)
  const biz = client()
  const r = launchCheck(site(biz), { ...biz, google: { ...biz.google, listing: { ...biz.google.listing, sameSource: true } } }, { dummy: true })
  assert.match(r.notes.join('\n'), /UNVERIFIED name, phone and address/)
  assert.doesNotMatch(launchCheck(site(biz), biz, { dummy: true }).notes.join('\n'), /UNVERIFIED/)
})

