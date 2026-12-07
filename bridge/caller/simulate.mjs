#!/usr/bin/env node
/**
 * node bridge/caller/simulate.mjs [--persona busy-owner] [--live] [--out dir]
 *
 * Default is an offline demo with canned lines: free, no network. --live plays both sides with
 * Claude Haiku and needs ANTHROPIC_API_KEY; it is paid (a few cents a call). Nothing ever dials.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { PERSONAS, anthropicLlm, scriptedLlm, simulateCall } from './simulator.mjs'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i < 0 ? fallback : (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1])
}

export const SAMPLE_LEAD = { id: 'sim_1', name: 'Rivera Roofing', trade: 'roofing', city: 'Trenton', state: 'NJ', phone: '+16095550111', reviews: 30, rating: 4.7, site: { status: 'none' } }

const DEMO = {
  caller: ['Oh hey, thanks for picking up. I know you\'re busy, so quick one. We make websites for roofers, and I saw you don\'t have one yet. We put together a rough idea for yours. Mind if I text you the link?', 'Sure, no problem. Is this the best number to text, or do you want it by email?', 'Perfect, I\'ll send it right after this. Thanks a lot. [END]'],
  lead: ['Yeah this is Rivera. Who is this?', 'Uh, I guess. Is it free?', 'Text is fine, this number.'],
  judge: '{"outcome":"interested","note":"Agreed to get the link by text at the number we called.","callback_at":null,"follow_up":"Hi, thanks for taking the call. Here is the rough site idea we made for Rivera Roofing: [preview link]. No obligation, tell me what you think."}',
}

const persona = PERSONAS.find((p) => p.id === arg('persona', 'curious-yes')) ?? PERSONAS[1]
let callerLlm, leadLlm, judgeLlm
if (arg('live', false)) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('--live needs ANTHROPIC_API_KEY. Nothing was run.')
    process.exit(1)
  }
  callerLlm = leadLlm = judgeLlm = anthropicLlm()
} else {
  callerLlm = scriptedLlm(DEMO.caller)
  leadLlm = scriptedLlm(DEMO.lead)
  judgeLlm = scriptedLlm([DEMO.judge])
}

const sim = await simulateCall({ lead: SAMPLE_LEAD, persona, callerLlm, leadLlm, judgeLlm })
const dir = arg('out', join(process.env.JARVIS_DATA_DIR ?? join(homedir(), '.jarvis'), 'caller-sims'))
mkdirSync(dir, { recursive: true })
const base = join(dir, `${sim.lead.id}-${sim.persona}`)
writeFileSync(`${base}.json`, JSON.stringify(sim, null, 2))
writeFileSync(`${base}.md`, `# Simulated call: ${sim.lead.name} (${sim.persona})\n\n${sim.transcript}\n\n## Outcome (leads_outcome)\n\n${JSON.stringify(sim.leads_outcome)}\n\n## Drafted follow-up (not sent)\n\n${sim.drafted_follow_up ?? '(none)'}\n`)
console.log(sim.transcript)
console.log(`\nleads_outcome: ${JSON.stringify(sim.leads_outcome)}\nsaved: ${base}.md`)
