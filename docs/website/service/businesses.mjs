// The two fictional sample businesses: who they are, their hours and the visit
// windows they can be booked into. One technician or crew per window.
export const BUSINESSES = {
  brightwater: {
    id: 'brightwater',
    name: 'Brightwater Climate Co.',
    phone: '(585) 555-0142',
    tel: '+15855550142',
    tz: 'America/New_York',
    ref: 'BW',
    hours: 'Mon–Fri 7 AM–6 PM, Sat 8 AM–2 PM',
    urgent: 'no-heat',
    page: '/samples/brightwater/',
    visit: 'visit',
    // [weekday 0=Sun..6, start hour, end hour] for each arrival window
    windows: [1, 2, 3, 4, 5].flatMap((d) => [[d, 8, 10], [d, 10, 12], [d, 12, 14], [d, 14, 16]]).concat([[6, 8, 10], [6, 10, 12]]),
    fields: {
      issue: { label: 'What you need', options: { 'no-heat': 'No heat', 'no-cooling': 'No cooling', replace: 'Replace a system', maintenance: 'Maintenance', other: 'Something else' } },
      zip: { label: 'ZIP code', pattern: /^\d{5}$/ },
    },
  },
  tallpine: {
    id: 'tallpine',
    name: 'Tallpine Roofing & Exteriors',
    phone: '(303) 555-0177',
    tel: '+13035550177',
    tz: 'America/Denver',
    ref: 'TP',
    hours: 'Mon–Fri 7 AM–5 PM, Sat 8 AM–noon',
    page: '/samples/tallpine/',
    visit: 'inspection',
    windows: [1, 2, 3, 4, 5].flatMap((d) => [[d, 8, 9], [d, 10, 11], [d, 13, 14], [d, 15, 16]]).concat([[6, 8, 9], [6, 10, 11]]),
    fields: {
      address: { label: 'Property', min: 3, max: 160 },
      concern: { label: 'Concern', options: { 'Hail or wind damage': 'Hail or wind damage', 'A leak': 'A leak', 'A repair': 'A repair', 'A replacement quote': 'A replacement quote', 'Something else': 'Something else' } },
      preference: { label: 'Preferred time', optional: true, options: { any: 'Any time', mornings: 'Weekday mornings', afternoons: 'Weekday afternoons', saturday: 'Saturday' } },
      claim: { label: 'Insurance claim', optional: true, options: { filed: 'Claim already filed', 'not-yet': 'Not filed yet', unsure: 'Not sure yet' } },
    },
  },
}
