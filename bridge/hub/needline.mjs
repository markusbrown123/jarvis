/**
 * The NEED lines a run writes, checked before they reach Markus's Needs list:
 *
 *   NEED: <the single action> :: <one or two sentences, with the exact link,
 *   command or words> :: <why it matters, under twenty words> [:: DO: <what JARVIS can start for him>]
 *
 * A need that only points at a file or doc ("see kit/README.md") is reworded
 * to drop the pointer; if nothing he can act on is left, or there's no exact
 * link, command or quoted words, it is rejected (the run's caller says so on
 * the activity feed). Pure.
 */

export const WHY_WORDS = 19
const FILE_EXT = 'md|mjs|cjs|js|ts|tsx|json|txt|py|html|css|sh|ya?ml|csv|pdf|toml'
const FILE_RE = new RegExp(`^[\\w.@-]+\\.(${FILE_EXT})$`, 'i')
const URL_RE = /https?:\/\/[^\s)`'"<>]+/

const words = (s) => s.trim().split(/\s+/).filter(Boolean)
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A file or folder path (never a URL or a command): not something to copy or paste. */
export function isFilePath(v) {
  v = String(v ?? '').trim()
  if (!v || /\s/.test(v) || /^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return false
  return /^(~|\.{1,2})?\/\S+$/.test(v) || /^[\w.@-]+(\/[\w.@<>{}-]+)+\/?$/.test(v) || FILE_RE.test(v)
}

const codeOf = (text) => [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1])
const pathsOf = (text) => [...new Set([...codeOf(text), ...text.split(/[\s(),;]+/).map((w) => w.replace(/[.:]+$/, ''))].filter(isFilePath))]

/** "(see `kit/README.md`)", ", as in MEETINGS.md": the clauses that only send him to a file. */
function dropPointers(text) {
  for (const p of pathsOf(text)) {
    const pointer = new RegExp(`\\s*[(,—-]?\\s*\\b(?:see|as in|as described in|as per|per|following|follow|steps in|in)\\s+\`?${escape(p)}\`?(?:\\s+section\\s+"[^"]*")?\\)?`, 'gi')
    text = text.replace(pointer, '')
  }
  return text.replace(/\s+([.,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim()
}

/** Something he can use as it stands: a link, a `command` or value, or the exact words to say. */
export const hasHandle = (text) => URL_RE.test(text) || codeOf(text).some((c) => !isFilePath(c)) || /["“][^"”]{2,}["”]/.test(text)

function trimWhy(why) {
  const w = words(why)
  if (w.length <= WHY_WORDS) return why.trim()
  const first = why.match(/^(.+?[.!?])(\s|$)/)?.[1]
  if (first && words(first).length <= WHY_WORDS) return first.trim()
  return `${w.slice(0, WHY_WORDS).join(' ').replace(/[.,;:]+$/, '')}…`
}

/** One line's fields → { need } or { rejected: reason }. */
export function checkNeed(parts, fallbackWhy) {
  const [title, what = '', ...rest] = parts.map((p) => p.trim())
  const doPart = rest.find((p) => /^DO:/i.test(p))
  const why = rest.find((p) => !/^DO:/i.test(p)) ?? ''
  if (!title) return { rejected: 'no action in the title' }
  const action = dropPointers(what)
  if (words(pathsOf(action).reduce((t, p) => t.split(p).join(' '), action).replace(/[`()]/g, ' ')).length < 4) return { rejected: 'it only points at a file; no action left' }
  if (!hasHandle(action)) return { rejected: 'no exact link, command or words to say' }
  return {
    need: {
      title: title.replace(/[.\s]+$/, '').slice(0, 140),
      what: action,
      why: why ? trimWhy(why) : fallbackWhy,
      doIt: doPart ? doPart.replace(/^DO:\s*/i, '').trim().slice(0, 800) || null : null,
    },
  }
}

/** Every NEED line in a run's output, checked. */
export function parseNeeds(output, fallbackWhy = 'The project can’t move further without it.') {
  const needs = []
  const rejected = []
  for (const [, line] of String(output ?? '').matchAll(/^\s*NEED:\s*(.+)$/gm)) {
    const r = checkNeed(line.split(/\s::\s/), fallbackWhy)
    if (r.need) needs.push(r.need)
    else rejected.push({ line: line.slice(0, 160), reason: r.rejected })
  }
  return { needs, rejected }
}
