/**
 * The multiple-choice survey the agent can put to Markus (the AskUserQuestion
 * tool), checked on the way out to the Talk card and on the way back to the
 * tool call. Pure.
 *
 * The tool wants `answers` keyed by each question's own text, one label per
 * question; several labels (multi-select) are joined with ", ". Anything he
 * types in the Other box comes back as that text.
 */

export const MAX_QUESTIONS = 4
export const MAX_OPTIONS = 4
const clip = (v, n) => String(v ?? '').trim().slice(0, n)

/** The questions as the card shows them: 1-4 of them, each with 2-4 options, in the order given (recommended first). */
export function cleanQuestions(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  for (const q of raw.slice(0, MAX_QUESTIONS)) {
    const question = clip(q?.question, 400)
    const options = (Array.isArray(q?.options) ? q.options : [])
      .map((o) => ({ label: clip(o?.label, 80), description: clip(o?.description, 240) }))
      .filter((o) => o.label)
      .slice(0, MAX_OPTIONS)
    if (!question || options.length < 2) continue
    out.push({ question, header: clip(q?.header, 24), options, multiSelect: q?.multiSelect === true })
  }
  return out
}

/** What the page sent back, one string per question; a question left blank has no answer and the whole reply is refused. */
export function cleanAnswers(questions, raw) {
  const answers = {}
  for (const q of questions) {
    const given = raw?.[q.question]
    const text = clip(Array.isArray(given) ? given.join(', ') : given, 600)
    if (!text) return null
    answers[q.question] = text
  }
  return answers
}
