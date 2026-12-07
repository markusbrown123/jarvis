/**
 * The one Needs item for the outbound caller: the keys the voice build needs, and where each comes from.
 * Keys go in the macOS Keychain with `jarvis-secret set NAME` and nowhere else: never a file, git or chat.
 * Nothing here dials or reads a key.
 */
export const KEYS_NEED_ID = 'caller:keys'

export const KEYS = [
  { name: 'ANTHROPIC_API_KEY', where: 'console.anthropic.com → API keys (the caller\'s brain, Claude)', link: 'https://console.anthropic.com/settings/keys' },
  { name: 'OPENAI_API_KEY', where: 'platform.openai.com → API keys (Whisper speech-to-text)', link: 'https://platform.openai.com/api-keys' },
  { name: 'ELEVENLABS_API_KEY', where: 'elevenlabs.io → profile → API keys (the caller\'s voice)', link: 'https://elevenlabs.io/app/settings/api-keys' },
  { name: 'TWILIO_ACCOUNT_SID', where: 'console.twilio.com → account dashboard (already stored if JARVIS rings you)', link: 'https://console.twilio.com' },
  { name: 'TWILIO_AUTH_TOKEN', where: 'console.twilio.com → account dashboard (already stored if JARVIS rings you)', link: 'https://console.twilio.com' },
  { name: 'CALLER_FROM_NUMBER', where: 'a second Twilio number just for calling businesses, so the line that rings you stays separate', link: 'https://console.twilio.com/us1/develop/phone-numbers/manage/search' },
]

export function callerKeysNeed() {
  return {
    id: KEYS_NEED_ID,
    source: 'jarvis',
    project: 'Outbound caller',
    title: 'Outbound caller: add 6 keys when you decide to build the voice',
    why: 'Voice, streaming and dialing cannot start without them. Nothing dials until you also approve a batch.',
    instructions: `Not needed for the text simulator. When you want the voice built, store each in the Keychain with the command "jarvis-secret set NAME":\n${KEYS.map((k) => `${k.name}: ${k.where}`).join('\n')}`,
    priority: 'P3',
    state: 'open',
    actions: [
      ...KEYS.map((k) => ({ kind: 'copy', label: `Copy: jarvis-secret set ${k.name}`, value: `jarvis-secret set ${k.name}` })),
      { kind: 'open', label: 'Open Twilio numbers', url: KEYS.at(-1).link },
      { kind: 'open', label: 'Open ElevenLabs API keys', url: KEYS[2].link },
      { kind: 'open', label: 'Open OpenAI API keys', url: KEYS[1].link },
    ],
  }
}

/** Create the item once. If Markus has marked it done or snoozed it, leave it alone. */
export function syncCallerNeeds(hub) {
  if (!hub.getItem(KEYS_NEED_ID)) hub.upsertItem(callerKeysNeed())
}
