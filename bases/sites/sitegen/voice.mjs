/**
 * What the page says, in one of three voices (plain, neighborly, precise) and in words that fit
 * the trade. Headlines speak to the customer's situation; none of it claims anything about the
 * business that its Google listing doesn't show (no "fast", "best", "family-owned", years, awards).
 * `{in}` becomes " in Hamilton Township" (or nothing), `{city}` the town (or "your area").
 */
const H = (plain, neighborly, precise) => ({ plain, neighborly, precise })
const TRADE = {
  realestate: {
    head: H('Homes{in}.', 'Find the place that feels like yours{in}.', 'Residential real estate, bought and sold{in}.'),
    lead: H('Buying, selling or renting: call, and tell us what you are looking for.', 'Whether it is a first apartment or the last move, start with a conversation.', 'Buying, selling, leasing and valuations, with each step explained.'),
    close: H('Ready to look at homes{in}?', 'Ready to see it in person?', 'Tell us what you are looking for.'),
  },
  hvac: {
    head: H('Heating and cooling{in}.', 'Keep your home comfortable, all year{in}.', 'Furnaces, boilers and air conditioning, installed and serviced{in}.'),
    lead: H("Furnace, boiler or AC: call, tell us what's going on, and we'll come take a look.", "From the first cold night to the first heat wave, give us a call.", 'Repair, replacement and seasonal maintenance for heating and cooling systems of every kind.'),
    close: H('Need heating or cooling work{in}?', 'Too hot, too cold, or just not right?', 'Describe what the system is doing and we take it from there.'),
  },
  roofing: {
    head: H('Roof repair and replacement{in}.', 'A solid roof over your family{in}.', 'Roofs repaired, replaced and inspected{in}.'),
    lead: H('Leak, storm damage or an old roof: call, and we\'ll come take a look.', 'Whether it\'s one missing shingle or the whole roof, start with a call.', 'Shingle, flat and low-slope roofing, flashing, gutters and inspections, with photos of what we find.'),
    close: H('Roof problem{in}?', 'Spotted a stain on the ceiling?', 'Tell us what you\'re seeing up there.'),
  },
  plumbing: {
    head: H('Plumbing{in}.', 'When the water won\'t behave{in}.', 'Leaks, drains, heaters and fixtures{in}.'),
    lead: H('Leaks, clogs, water heaters and new fixtures: call and tell us what\'s happening.', 'Dripping tap or flooded basement, you can call us.', 'Leak repair, drain clearing, water heater service and fixture installation, from small repairs to remodel work.'),
    close: H('Plumbing problem{in}?', 'Water where it shouldn\'t be?', 'Tell us what the pipes are doing.'),
  },
  electrical: {
    head: H('Electrical work{in}.', 'Power where you need it{in}.', 'Repairs, panel upgrades and new circuits{in}.'),
    lead: H('Dead outlet, tripping breaker or a new circuit: call and we\'ll sort it out.', 'Lights flickering or a panel that\'s showing its age? Give us a call.', 'Troubleshooting, panel upgrades, lighting, EV chargers and generators.'),
    close: H('Electrical problem{in}?', 'Breaker keeps tripping?', 'Describe the fault and where it happens.'),
  },
  paving: {
    head: H('Paving and sealcoating{in}.', 'A driveway you\'re happy to pull into{in}.', 'Asphalt paving, sealcoating and line striping{in}.'),
    lead: H('Driveways, parking lots and sealcoating: call for a look and a price.', 'New driveway or a tired one that needs a refresh, start with a call.', 'New asphalt, crack filling, sealcoating and striping for driveways and commercial lots.'),
    close: H('Need paving{in}?', 'Driveway looking worn?', 'Tell us the size and the surface.'),
  },
  remodeling: {
    head: H('Remodeling{in}.', 'Make the house work for how you live{in}.', 'Kitchens, bathrooms, basements and additions{in}.'),
    lead: H('Kitchen, bath, basement or addition: call and tell us what you have in mind.', 'You know what you want the space to be. Let\'s talk about getting there.', 'Remodels planned from layout to finish, from a single room to an addition.'),
    close: H('Planning a remodel{in}?', 'Dreaming up a new kitchen?', 'Tell us about the room and the plan.'),
  },
  landscaping: {
    head: H('Landscaping{in}.', 'Outdoor space you\'ll want to spend time in{in}.', 'Lawn care, planting and hardscaping{in}.'),
    lead: H('Lawn care, planting, patios and cleanups: call and tell us about your yard.', 'Your yard can be a favorite room of the house. Let\'s talk about it.', 'Maintenance, design, installation and seasonal cleanups for residential and commercial properties.'),
    close: H('Ready to do something with the yard?', 'Ready to get more out of the yard?', 'Tell us about the property.'),
  },
  tree: {
    head: H('Tree service{in}.', 'Trees taken care of, safely{in}.', 'Tree removal, pruning and stump grinding{in}.'),
    lead: H('Removal, trimming, storm cleanup and stumps: call and tell us about the tree.', 'A tree that worries you is worth a call.', 'Removals, pruning, stump grinding and storm cleanup, including tight spaces.'),
    close: H('Tree trouble{in}?', 'Worried about a tree?', 'Describe the tree and where it stands.'),
  },
  concrete: {
    head: H('Concrete work{in}.', 'Driveways, patios and steps, poured{in}.', 'Slabs, patios, walks and steps{in}.'),
    lead: H('Driveways, patios, walkways and repairs: call and tell us what you need poured.', 'Whether it\'s a new patio or a cracked step, start with a call.', 'Flatwork, steps, foundations and repairs for homes and businesses.'),
    close: H('Need concrete work{in}?', 'Got a cracked slab or a new patio in mind?', 'Tell us the size and the site.'),
  },
  fencing: {
    head: H('Fencing{in}.', 'Good fences, good neighbors{in}.', 'Fence installation and repair{in}.'),
    lead: H('Wood, vinyl, chain link and gates: call and tell us about your yard.', 'Privacy, a place for the dog, or a gate that closes: let\'s talk.', 'Installation and repair of wood, vinyl, aluminum and chain-link fences and gates.'),
    close: H('Need a fence{in}?', 'Fence down or a new one needed?', 'Tell us the length and the style.'),
  },
  garagedoor: {
    head: H('Garage doors{in}.', 'Get the garage door moving again{in}.', 'Garage door repair, openers and replacement{in}.'),
    lead: H('Stuck, noisy or off its track: call and tell us what the door is doing.', 'When the door won\'t cooperate, you\'ve got someone to call.', 'Springs, tracks, openers, panels and full replacements.'),
    close: H('Garage door trouble{in}?', 'Door won\'t open or close?', 'Describe what the door is doing.'),
  },
  pest: {
    head: H('Pest control{in}.', 'Get your home back to yourself{in}.', 'Inspection, treatment and prevention{in}.'),
    lead: H('Ants, mice, wasps or something else: call and tell us what you\'re seeing.', 'Pests are stressful. A call is a good first step.', 'Inspection, targeted treatment and prevention for homes and businesses.'),
    close: H('Seeing pests{in}?', 'Found something in the house?', 'Tell us what you found and where.'),
  },
  painting: {
    head: H('House painting{in}.', 'Colour that makes the house feel like yours{in}.', 'Interior and exterior painting{in}.'),
    lead: H('Inside or out: call and tell us what needs painting.', 'A fresh coat changes how a home feels. Let\'s talk about yours.', 'Prep, priming and painting for interiors, exteriors, trim and cabinets.'),
    close: H('Ready for a fresh coat{in}?', 'Thinking about new colours?', 'Tell us the rooms or the house.'),
  },
  pressure: {
    head: H('Pressure washing{in}.', 'See the difference a wash makes{in}.', 'Pressure and soft washing for siding, decks and drives{in}.'),
    lead: H('Siding, decks, driveways and walks: call and tell us what needs cleaning.', 'Dirt, algae and mildew can come off. Give us a call.', 'Pressure washing and soft washing for homes and commercial surfaces.'),
    close: H('Need something cleaned{in}?', 'Ready to get the dirt off?', 'Tell us the surface and the size.'),
  },
  cleaning: {
    head: H('Cleaning{in}.', 'Come home to a clean house{in}.', 'Home and office cleaning{in}.'),
    lead: H('One-time or regular cleaning: call and tell us about the space.', 'You\'ve got better things to do with your weekend. Let\'s talk.', 'Regular, deep and move-out cleaning for homes and offices.'),
    close: H('Need a clean{in}?', 'Want your weekends back?', 'Tell us the space and how often.'),
  },
  other: {
    head: H('{noun}{in}.', 'Here to help with {noun}{in}.', '{noun}{in}.'),
    lead: H('Call and tell us what you need.', 'Tell us what you need and we\'ll take it from there.', 'Call or send a few details about the job.'),
    close: H('Need {noun}{in}?', 'Give us a call.', 'Tell us about the job.'),
  },
}

const WORDS = {
  plain: { services: 'What we do', process: 'How it works', reviews: 'What customers say', area: 'Where we work' },
  neighborly: { services: 'How we can help', process: 'What happens when you call', reviews: 'What people say', area: 'Around here' },
  precise: { services: 'Services', process: 'From first call to finished job', reviews: 'Rated on Google', area: 'Service area' },
}
const STEPS = {
  plain: [['Call or send a few details.', "Tell us what's going on and where."], ['We look at the job and price it.', 'You know the cost before any work starts.'], ['The work gets done.', 'On the day we agreed, and we clean up after.']],
  neighborly: [['Give us a ring.', 'Tell us what\'s happening, and where you are.'], ['We come take a look.', 'You\'ll hear the price before we start anything.'], ['We do the work.', 'On the day we said, and we leave it tidy.']],
  precise: [['Describe the problem.', 'By phone or with the form.'], ['Assessment and written price.', 'Scope and cost are agreed before work begins.'], ['Work completed.', 'Scheduled with you, site left clean.']],
}

const fill = (t, m) => t.replace(/\{in\}/g, m.city ? ` in ${m.city}` : '').replace(/\{city\}/g, m.city || 'your area').replace(/\{noun\}/g, m.noun.charAt(0).toUpperCase() + m.noun.slice(1))

const REAL_ESTATE_STEPS = {
  plain: [['Tell us what you want.', 'Buying, selling or renting, and where.'], ['We show you what fits.', 'Homes, prices and the next steps explained.'], ['We stay with you to the keys.', 'Offers, paperwork and the closing, step by step.']],
  neighborly: [['Tell us about your plans.', 'What you want, where, and when.'], ['We go and look together.', 'Tours, answers and honest advice.'], ['Then we see it through.', 'From the offer to getting the keys.']],
  precise: [['Brief.', 'Your goals, area and timing.'], ['Shortlist and viewings.', 'Listings, floor plans and tours arranged.'], ['Offer to closing.', 'Negotiation, paperwork and handover managed.']],
}

export function voice(m, look) {
  const t = TRADE[m.trade] ?? TRADE.other
  const v = look.voice
  return {
    head: m.headline ?? fill(t.head[v], m),
    lead: m.tagline ? m.tagline : fill(t.lead[v], m),
    close: fill(t.close[v], m),
    words: WORDS[v],
    steps: m.trade === 'realestate' ? REAL_ESTATE_STEPS[v] : STEPS[v],
  }
}
