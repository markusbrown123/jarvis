/**
 * What a real estate site's home page shows: prices, listing links, video. One fetch through the
 * lead engine's own site check (public addresses only), then a read of the page text. Only counts
 * and flags are kept; no listing text and no photo is copied or downloaded.
 */
import { checkSite } from '../../../sites/engine/lib/sitecheck.mjs'

const LISTING_HREF = /\/(listings?|propert(?:y|ies)|homedetails?|home-details?|mls|for-sale|residences?|units?|buildings?|exclusives?)\/[^/?#"'\s]{4,}/i
const VIDEO = /<video\b|(?:youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|wistia\.(?:com|net)|loom\.com)\/|\.(?:mp4|mov|webm)(?:[?"'\s])/i
const TOUR3D = /matterport\.com|my\.matterport|ricoh360|cloudpano|3dvista/i
const FULL_FLOOR = /\b(full[- ]floor|whole[- ]floor|entire floor|penthouse)\b/i

const priceOf = (m) => {
  const raw = m[1].replace(/,/g, '')
  const unit = (m[2] ?? '').toLowerCase()
  const n = Number(raw) * (unit === 'm' ? 1e6 : unit === 'k' ? 1e3 : 1)
  return Number.isFinite(n) ? n : 0
}

/** The facts the score needs, from a home page's HTML. */
export function analyze(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  // Prices of homes, not rents or fees: $300K to $500M.
  const prices = [...new Set([...text.matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?([MmKk])?\b/g)].map(priceOf).filter((n) => n >= 3e5 && n <= 5e8))]
  const hrefs = new Set([...html.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1].split(/[?#]/)[0].replace(/\/$/, '')).filter((h) => LISTING_HREF.test(h)))
  return {
    prices: prices.slice(0, 40),
    listings: Math.max(hrefs.size, prices.length),
    video: VIDEO.test(html),
    tour3d: TOUR3D.test(html),
    fullFloor: FULL_FLOOR.test(text),
  }
}

/** The site check plus the real estate read. A site that did not load has no `re`. */
export async function probe(website, opts = {}) {
  let html = null
  const site = await checkSite(website, { ...opts, onPage: (h) => (html = h) })
  if (html) site.re = analyze(html)
  if (site.status === 'ok') site.notes = []
  return site
}
