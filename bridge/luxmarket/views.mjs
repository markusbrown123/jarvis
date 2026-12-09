/**
 * What the collector reads, and the saved views over what it has stored.
 * Collection views are public results pages that robots.txt allows (checked again at run time).
 * `budget` caps how many pages one pass reads, to keep the scan modest; resume continues from the
 * checkpoint. Saved views are geographic filters over the whole store, so global coverage stays.
 */
export const SOURCE = 'jamesedition'
export const BASE = () => process.env.LUXMARKET_BASE ?? 'https://www.jamesedition.com'

const v = (key, label, path, category, extra = {}) => ({ key, label, path, category, rental: false, budget: 3, ...extra })

export const VIEWS = [
  v('real_estate', 'Real estate for sale (global)', '/real_estate', 'real_estate'),
  v('vacation_rentals', 'Vacation rentals (global)', '/vacation-rentals/all', 'vacation_rentals', { rental: true }),
  v('cars', 'Cars for sale (global)', '/cars/all', 'cars'),
  v('motorcycles', 'Motorcycles for sale (global)', '/motorcycles/all', 'motorcycles'),
  v('yachts', 'Yachts for sale (global)', '/yachts/all', 'yachts'),
  v('yacht_rentals', 'Yacht rentals and charters (global)', '/yachts/all?rental=true', 'yacht_rentals', { rental: true }),
  v('jets', 'Jets for sale (global)', '/jets/all', 'jets'),
  v('helicopters', 'Helicopters for sale (global)', '/helicopters/all', 'helicopters'),
  v('watches', 'Watches (global)', '/watches/all', 'watches'),
  v('jewelry', 'Jewelry (global)', '/jewelry/all', 'jewelry'),
  v('collectibles', 'Extraordinaire / collectibles (global)', '/extraordinaire/all', 'collectibles'),
  // region pages: same categories, read deeper because they feed the saved views
  v('re_miami', 'Real estate · Miami', '/real_estate/miami-fl-usa', 'real_estate', { region: 'south_florida', budget: 3 }),
  v('re_miami_beach', 'Real estate · Miami Beach', '/real_estate/miami-beach-fl-usa', 'real_estate', { region: 'south_florida', budget: 2 }),
  v('cars_miami', 'Cars · Miami', '/cars/in-miami-fl-usa', 'cars', { region: 'south_florida', budget: 3 }),
  v('yachts_miami', 'Yachts · Miami', '/yachts/miami-fl-usa', 'yachts', { region: 'south_florida', budget: 2 }),
  v('re_sf', 'Real estate · San Francisco', '/real_estate/san-francisco-ca-usa', 'real_estate', { region: 'san_francisco', budget: 2 }),
  v('cars_sf', 'Cars · San Francisco', '/cars/in-san-francisco-ca-usa', 'cars', { region: 'san_francisco', budget: 1 }),
  v('re_dubai', 'Real estate · Dubai', '/real_estate/dubai-united-arab-emirates', 'real_estate', { region: 'dubai', budget: 2 }),
  v('cars_dubai', 'Cars · Dubai', '/cars/in-dubai-united-arab-emirates', 'cars', { region: 'dubai', budget: 2 }),
  v('yachts_dubai', 'Yachts · Dubai', '/yachts/dubai-united-arab-emirates', 'yachts', { region: 'dubai', budget: 1 }),
]

export const pageUrl = (view, page) => {
  const u = new URL(BASE() + view.path)
  if (page > 1) u.searchParams.set('page', String(page))
  return u.toString()
}

/** Saved views: bounding boxes over every stored listing (lat/lng), with a city-name fallback. */
export const SAVED = {
  global: { label: 'Global', test: () => true },
  south_florida: {
    label: 'South Florida', box: [25.1, -80.95, 26.98, -79.95],
    cities: /miami|fort lauderdale|palm beach|boca raton|aventura|sunny isles|bal harbour|key biscayne|coral gables|hollywood|pompano|delray|jupiter|coconut grove|fisher island|golden beach|surfside|hallandale/i,
  },
  san_francisco: {
    label: 'San Francisco Bay Area', box: [37.2, -122.65, 38.1, -121.75],
    cities: /san francisco|sausalito|tiburon|belvedere|mill valley|palo alto|atherton|hillsborough|woodside|menlo park|los altos|oakland|berkeley|san jose/i,
  },
  dubai: { label: 'Dubai', box: [24.75, 54.85, 25.45, 55.65], cities: /dubai|jumeirah|palm jumeirah/i },
}

export function inSaved(key, r) {
  const s = SAVED[key]
  if (!s) return false
  if (s.test) return s.test(r)
  if (r.lat != null && r.lng != null) {
    const [la0, lo0, la1, lo1] = s.box
    if (r.lat >= la0 && r.lat <= la1 && r.lng >= lo0 && r.lng <= lo1) return true
  }
  // city names only stand in when there are no coordinates (Hollywood, CA is not Hollywood, FL)
  if (r.lat != null && r.lng != null) return false
  return s.cities.test(`${r.city ?? ''} ${r.subdivision ?? ''}`)
}
