/**
 * The premium client template's sample client (public/studio/, studio/sample/site.json): Hollis Ward, a fictional
 * architecture and build studio. It exists so the template's inquiry form posts somewhere real in local tests; a
 * real client's site gets its own record (lib/clients.mjs, through the admin function) and its own `inquiry.site`.
 * No origins are listed, so outside local dev only the kit's own deploy can post to it.
 */
import site from '../studio/sample/site.json' with { type: 'json' }

export default {
  id: 'studio-sample',
  name: `${site.brand.name} (sample)`,
  origins: [],
  accent: site.theme.palette.accent,
  greeting: `Hi, this is a sample site for ${site.brand.name}. Ask about the services or how a project runs.`,
  suggestions: ['What do you build?', 'How does a project run?'],
  booking: { label: 'Book a call' },
  contact: {},
  reminder: { call: 'first call', covers: 'We talk through the site and what you would like to build.', bring: 'An address or a rough location helps.' },
  thanks: site.inquiry?.copy?.okBody ?? "Thanks, we've got your details and will be in touch.",
  facts: `${site.brand.name} is a FICTIONAL sample studio used to show Automaton's website template. Say so if asked. Services: ${site.services.map((s) => `${s.name}: ${s.summary}`).join(' ')}`,
}
