/** The three packages. PACKAGES.md explains them; the proposal and (later) the closer read this. Prices are not here: they are Markus's. */
export const TIERS = {
  site: {
    label: 'Site',
    line: 'A website made for your business that gets the phone ringing.',
    includes: [
      'A custom design for your trade and town, built for phones first',
      'Tap-to-call on every page and a contact form that sends enquiries to you',
      'Copy written from what your own listing shows; nothing claimed that you cannot back up',
      'Local search basics: business details search engines read, service pages, privacy and terms',
      'Hosting with HTTPS on your own domain',
      'Unlimited changes before launch; you pay only after you approve the preview',
    ],
    notIncluded: ['A chat assistant', 'Online booking', 'Follow-up on enquiries', 'Writing reviews or running your Google profile'],
  },
  bot: {
    label: 'Site + Assistant & Booking',
    line: 'A site that also answers visitors and books calls at any hour.',
    includes: [
      'Everything in Site',
      'A chat assistant that answers from facts you approve (services, area, hours, price ranges you choose), says it is an AI, and takes a name and number when it cannot answer',
      'It never promises a price, time or result that is not in your approved facts, and always offers a person',
      'Booking on the site, straight into your own calendar (Cal.com, free); confirmations and reschedules handled by the calendar',
      'Every enquiry and booking kept in one place, so none is lost',
    ],
    notIncluded: ['Drafted replies to enquiries', 'Reminders before booked calls', 'Replacing your phone: the assistant sits beside it, never in front of it'],
  },
  followup: {
    label: 'Site + Assistant, Booking & Follow-up',
    line: 'A site that answers, books, and makes sure every enquiry and booked call gets followed up.',
    includes: [
      'Everything in Site + Assistant & Booking',
      'A reply drafted for each new enquiry and booking, in your voice, from your approved facts',
      'A reminder drafted the day before each booked call, with the join link and the time in the customer\'s zone',
      'Nothing is sent until you approve it: one tap, then it goes out from you',
    ],
    notIncluded: ['Anything sent automatically without your approval', 'Texting or calling customers for you', 'Review requests and reputation work (a later add-on, not built)'],
  },
}
export const TIER_KEYS = Object.keys(TIERS)
