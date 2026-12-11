/**
 * DEMONSTRATION company. Every name, price, policy, review and fleet entry below is sample data
 * for showing the product to rental companies; the page labels it as such. A real client gets
 * its own file (copy this one) and changes the rest from the dashboard.
 *
 * Specs are the manufacturers' published figures for each model; prices, years, colours,
 * mileage and deposits are invented for the demo. The photos and 3D models are AI-generated
 * samples made for the demo (Higgsfield GPT Image and Hunyuan3D); a real company uploads its own.
 */
// Each car's exterior angles, rendered from its sample 3D model in the garage
// (node tools/rental-capture.mjs stills): representative imagery, labelled so on the page, until the
// owner's own photos are approved. No cabin photos yet; the page says so instead of inventing one.
const renders = (id) => ['front34', 'profile', 'rear34', 'detail'].map((view) => ({
  view, kind: 'exterior', src: `/rental/media/${id}/${view}.jpg`, width: 1600, sizes: [800],
  source: 'Render of the AI sample 3D model', representative: true, approved: true,
  focus: { desktop: '50% 55%', mobile: '50% 60%' },
}))

export default {
  id: 'demo',
  demo: true,
  currency: 'USD',
  timezone: 'America/New_York',
  taxRate: 7,
  brand: {
    name: 'Meridian Exotics',
    mark: 'MERIDIAN',
    tagline: 'Exotic & luxury car rental',
    headline: 'Six cars in the garage in Brickell',
    sub: 'Tap one to walk up to it, turn it round, and set your dates beside it.',
    // the garage film (public/rental/film.mjs) walks to the driver's door rather than turning the car
    filmSub: 'Tap one to walk up to it. Scroll on to the driver’s door and inside; your dates sit beside it.',
    // the opening: the G 63 in the garage under Brickell at headlamp height (the fleet card's sample photo),
    // the same garage the 3D view shows. One file, framed twice in rental.css: on phones the car in its own
    // frame with the copy below it; on desktops the car across the right two-thirds, the copy beside it.
    heroImage: '/rental/hero/garage-g63.jpg',
    heroPortrait: '/rental/hero/garage-g63.jpg',
    heroWide: '/rental/hero/garage-g63.jpg',
    heroWidth: 1600,
    location: 'Brickell, Miami',
    logo: null,
    // Meridian's own type and palette: the wordmark and the opening headline stay in Didot; car names in
    // a sturdy editorial serif, rates, dates and controls in a sans with aligned figures; a solid charcoal
    // panel, champagne for the booking action only.
    colors: { bg: '#0b0c0e', panel: '#191c1e', ink: '#f7f4ee', muted: '#c2c5c3', accent: '#d2b179', line: 'rgba(247,244,238,0.16)', field: '#656d6d' },
    fonts: { mark: '"Didot", "Bodoni 72", "Times New Roman", serif', display: '"Fraunces", "Iowan Old Style", Georgia, serif', body: '"Hanken Grotesk", "Avenir Next", "Helvetica Neue", Arial, sans-serif' },
  },
  // The signature treatment (docs/web-design/EFFECTS_STANDARD.md; the record is in rental/README.md):
  // a broad reflection on the black G 63's door and shoulder. belt, floor and wheelTop are heights as a
  // share of the car's height: the window line, the sill, and the top of the wheel arches.
  signature: { treatment: 'broad-reflection', car: 'amg-g63', belt: 0.6, floor: 0.25, wheelTop: 0.42 },
  contact: { phone: '+1 (305) 555-0100', whatsapp: '+13055550100', email: 'reservations@example.com', hours: 'Every day, 8am to 9pm' },
  locations: [
    { id: 'showroom', name: 'Brickell showroom', address: '100 Example Ave, Miami, FL (demo address)' },
  ],
  serviceArea: 'Miami-Dade and Broward. Delivery to MIA and FLL airports, hotels and private addresses; further on request.',
  booking: { minLeadHours: 12, maxDays: 30, minDays: 1, turnaroundHours: 4, requestHoldHours: 48, times: { open: '08:00', close: '21:00', stepMinutes: 30 } },
  payments: { mode: 'request', reservationFee: 500, holdHours: 1, approval: 'manual' },
  // the garage: two rows across one aisle, each car facing the one opposite (far row first, left to right
  // as the opening view sees them)
  lot: { rows: [['lamborghini-urus', 'rolls-cullinan', 'amg-g63'], ['mercedes-s580', 'range-rover-sport', 'cadillac-escalade']] },
  delivery: [
    { id: 'pickup', label: 'Pick up at the Brickell showroom', fee: 0 },
    { id: 'airport', label: 'Airport delivery (MIA or FLL)', fee: 150, returnFee: 150, needsAddress: true, addressLabel: 'airport, airline and flight number' },
    { id: 'hotel', label: 'Hotel delivery', fee: 100, returnFee: 100, needsAddress: true, addressLabel: 'hotel name and address' },
    { id: 'address', label: 'Delivery to an address', fee: 175, returnFee: 175, needsAddress: true, addressLabel: 'delivery address' },
    { id: 'further', label: 'Delivery outside Miami-Dade and Broward', quote: true, needsAddress: true, addressLabel: 'delivery address',
      quoteNote: 'The team prices delivery outside Miami-Dade and Broward and tells you the amount before anything is confirmed.' },
  ],
  protection: [
    { id: 'standard', label: 'Standard protection', perDay: 0, note: 'Your own insurance is primary; we check your policy before the handover.' },
    { id: 'premium', label: 'Premium protection', perDay: 95, note: 'Lowers your damage liability to $5,000. Demo terms.' },
    { id: 'platinum', label: 'Platinum protection', perDay: 175, note: 'Lowers your damage liability to $1,000, tyres and wheels included. Demo terms.' },
  ],
  extras: [
    { id: 'chauffeur', label: 'Chauffeur', price: 650, per: 'day', note: 'Up to 8 hours a day.' },
    { id: 'driver2', label: 'Additional driver', price: 50, per: 'day' },
    { id: 'wedding', label: 'Wedding package: ribbon, champagne, chauffeur on the day', price: 450, per: 'rental' },
    { id: 'detail', label: 'Fresh detail before handover', price: 120, per: 'rental' },
    { id: 'mileage', label: 'Extra 100 miles', price: 250, per: 'rental' },
  ],
  discounts: [{ minDays: 3, pct: 5 }, { minDays: 5, pct: 10, skipWithWeekly: true }],
  packages: { weekend: { enabled: true, days: 3, pct: 15, label: 'Weekend package: Friday to Monday, 15% off' } },
  fees: [],
  policies: {
    minAge: 25,
    deposit: 5000,
    license: 'A full driving licence held for 3+ years, and proof of full-coverage insurance.',
    mileage: 'Each car includes a daily mileage allowance; extra miles are $2.50 each (demo).',
    extraMileRate: 2.5,
    cancellation: 'Free cancellation up to 72 hours before pickup; after that the reservation fee is kept (demo terms).',
    fuel: 'Returned with the same fuel level, or we refuel at cost plus $50 (demo).',
    smoking: 'No smoking or pets; cleaning fee from $250 (demo).',
  },
  services: [
    { id: 'airport', title: 'Airport delivery', text: 'Your car waiting at arrivals at MIA or FLL, collected at departures.' },
    { id: 'hotel', title: 'Hotel delivery', text: 'Handed over at the hotel door with a walk-round, and collected the same way.' },
    { id: 'chauffeur', title: 'Chauffeur service', text: 'Sit back in the Cullinan, the S 580 or the Escalade; a licensed chauffeur by the hour or the day.' },
    { id: 'wedding', title: 'Weddings', text: 'Arrive in a Rolls-Royce with a ribbon and a chauffeur; photos with the car included.' },
    { id: 'corporate', title: 'Corporate', text: 'Client visits, roadshows and launches, with monthly invoicing for approved accounts.' },
    { id: 'weekend', title: 'Weekend package', text: 'Friday to Monday at 15% off the daily rate.' },
  ],
  reviews: [
    { name: 'Sample review', stars: 5, text: 'Demonstration review: the car was spotless and delivered to the hotel on time.' },
    { name: 'Sample review', stars: 5, text: 'Demonstration review: easy booking, a clear deposit, a fast return.' },
    { name: 'Sample review', stars: 4, text: 'Demonstration review: the chauffeur was excellent; pickup took a little longer than planned.' },
  ],
  faq: [
    { q: 'How old do I have to be?', a: '25 for most cars; some cars need 30. Each car shows its minimum age.' },
    { q: 'How does the security deposit work?', a: 'A hold is placed on your card at handover and released after the car is checked back in. The amount is shown on each car.' },
    { q: 'Is my reservation confirmed when I send the form?', a: 'Not yet. You get a request reference straight away; the team checks the car and your documents and confirms by phone or email, usually within a few hours.' },
    { q: 'Can you deliver to the airport or my hotel?', a: 'Yes, across Miami-Dade and Broward. The delivery fee is shown before you send the request.' },
    { q: 'What insurance do I need?', a: 'Full-coverage insurance that transfers to rentals, or one of our protection packages.' },
  ],
  fleet: [
    { id: 'lamborghini-urus', make: 'Lamborghini', model: 'Urus S', year: 2024, bay: 1, model3d: '/rental/models/lamborghini-urus.glb', media: renders('lamborghini-urus'), length: 5.12, color: 'Giallo Auge', colorHex: '#f2c200',
      photos: ['/rental/photos/lamborghini-urus.jpg'], daily: 1295, weekly: 7795, hp: 657, transmission: '8-speed automatic', seats: 5, mileagePerDay: 100, deposit: 7500, minAge: 25,
      description: 'A twin-turbo V8, five seats and a Lamborghini badge: the one everyone asks for.' },
    { id: 'rolls-cullinan', make: 'Rolls-Royce', model: 'Cullinan', year: 2024, bay: 2, model3d: '/rental/models/rolls-cullinan.glb', media: renders('rolls-cullinan'), length: 5.34, color: 'Arctic White', colorHex: '#eeeeea',
      photos: ['/rental/photos/rolls-cullinan.jpg'], daily: 1695, weekly: 9995, hp: 563, transmission: '8-speed automatic', seats: 5, mileagePerDay: 100, deposit: 10000, minAge: 30, minDays: 2,
      description: 'A V12, a silent cabin and coach doors. Also with a chauffeur, for weddings and arrivals.' },
    // model3dVerified stays false: the sample model's wheels are a stand-in and it has no cabin. It turns
    // true only once the model is checked against the owner's approved photos (rental/OWNER_MEDIA.md).
    { id: 'amg-g63', make: 'Mercedes-AMG', model: 'G 63', year: 2024, bay: 3, model3d: '/rental/models/amg-g63.glb', studio: true, model3dVerified: false, media: renders('amg-g63'), length: 4.87, color: 'Obsidian Black', colorHex: '#121212',
      // photoBox: where the car sits in photos[0] (left, top, right, bottom, as shares of the photo), so the
      // photo can hold the car's place on screen until the 3D view has drawn it from the same angle
      // lens and shot: its front three-quarter view matched to that photo (2026-12-08): a 62° lens from
      // closer, at headlamp height (polar 1.54), a little more of the nose (az 0.58)
      lens: 62, shot: [0.58, 1.54],
      // its tyres, rim and outer radius in metres (275/50 R22), for the rubber's matte finish
      tyre: [0.29, 0.42],
      // its round headlamps' LED rings, lit as in the photo: centre x (mirrored) and height, ring radius and the
      // plane they sit in front of, in the model's metres (fitted to the scan's bright ring, 2026-12-08)
      lamps: [0.679, 0.993, 0.104, 2.12],
      photos: ['/rental/photos/amg-g63.jpg'], photoBox: [0.155, 0.186, 0.864, 0.871], daily: 995, weekly: 5995, hp: 577, transmission: '9-speed automatic', seats: 5, mileagePerDay: 150, deposit: 5000, minAge: 25,
      description: 'The square one: a hand-built V8 and side pipes.' },
    { id: 'mercedes-s580', make: 'Mercedes-Benz', model: 'S 580 4MATIC', year: 2024, bay: 4, model3d: '/rental/models/mercedes-s580.glb', media: renders('mercedes-s580'), length: 5.29, color: 'Selenite Grey', colorHex: '#5f6366',
      photos: ['/rental/photos/mercedes-s580.jpg'], daily: 595, weekly: 3495, hp: 496, transmission: '9-speed automatic', seats: 5, mileagePerDay: 150, deposit: 3000, minAge: 25,
      description: 'The long-wheelbase S-Class: rear seats that recline, for business trips and airport runs.' },
    { id: 'range-rover-sport', make: 'Land Rover', model: 'Range Rover Sport', year: 2024, bay: 5, model3d: '/rental/models/range-rover-sport.glb', media: renders('range-rover-sport'), length: 4.95, color: 'Charente Grey', colorHex: '#55595c',
      photos: ['/rental/photos/range-rover-sport.jpg'], daily: 495, weekly: 2895, hp: 523, transmission: '8-speed automatic', seats: 5, mileagePerDay: 150, deposit: 2500, minAge: 25,
      description: 'Quiet, high and made for luggage and long drives.' },
    { id: 'cadillac-escalade', make: 'Cadillac', model: 'Escalade', year: 2024, bay: 6, model3d: '/rental/models/cadillac-escalade.glb', media: renders('cadillac-escalade'), length: 5.38, color: 'Black Raven', colorHex: '#0d0d0f',
      photos: ['/rental/photos/cadillac-escalade.jpg'], daily: 395, weekly: 2395, hp: 420, transmission: '10-speed automatic', seats: 7, mileagePerDay: 200, deposit: 2000, minAge: 25,
      description: 'Seven seats and a V8: groups, families and events.' },
  ],
}
