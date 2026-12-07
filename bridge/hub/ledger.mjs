/**
 * The task ledger: every request, background job and desk session Markus gives
 * is written to disk the moment it starts, so a crash or restart never drops
 * work without a trace.
 *
 * One JSON file (JARVIS_LEDGER_FILE, default <data dir>/task-ledger.json). Each
 * entry: id, kind (job | desk | request), title, request (the original brief),
 * owner, project, cwd, files touched, status (queued | running | done | died),
 * outcome, note and the time of the last update. On bridge startup recover()
 * marks every job and desk session that was still running as died; resume()
 * relaunches one with its original brief.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

export const STATUSES = ['queued', 'running', 'done', 'died']
const KINDS = ['job', 'desk', 'request']
const MAX_ENTRIES = 500
const MAX_FILES = 200
const MAX_REQUEST = 20000
const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

const DATA_DIR = process.env.JARVIS_DATA_DIR ?? join(homedir(), '.jarvis')

const text = (v, n) => String(v ?? '').slice(0, n)

export function createLedger({ file = process.env.JARVIS_LEDGER_FILE ?? join(DATA_DIR, 'task-ledger.json'), now = Date.now } = {}) {
  let entries = load()
  let recovered = false

  function load() {
    if (!existsSync(file)) return {}
    try {
      const doc = JSON.parse(readFileSync(file, 'utf8'))
      if (doc && typeof doc.entries === 'object' && !Array.isArray(doc.entries)) return doc.entries
      throw new Error('no entries object')
    } catch {
      // Never overwrite a file we can't read: set it aside so nothing is lost.
      try {
        renameSync(file, `${file}.corrupt-${now()}`)
      } catch {
        /* best effort */
      }
      return {}
    }
  }

  function save() {
    const ids = Object.keys(entries)
    if (ids.length > MAX_ENTRIES) {
      // Only finished work is ever pruned, oldest first.
      const old = ids.filter((id) => entries[id].status === 'done').sort((a, b) => entries[a].updatedAt - entries[b].updatedAt)
      for (const id of old.slice(0, ids.length - MAX_ENTRIES)) delete entries[id]
    }
    mkdirSync(dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    writeFileSync(tmp, JSON.stringify({ version: 1, entries }, null, 2))
    renameSync(tmp, file)
  }

  /** Create or update an entry. Fields not given keep their value. */
  function record(e) {
    if (!e?.id) throw new Error('A ledger entry needs an id.')
    const prev = entries[e.id]
    const at = now()
    const next = {
      kind: 'request',
      title: '',
      request: '',
      owner: 'desk',
      project: 'other',
      cwd: null,
      files: [],
      followUps: [],
      status: 'queued',
      outcome: null,
      note: null,
      resumedFrom: null,
      resumedAs: null,
      createdAt: at,
      ...prev,
      ...Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)),
      updatedAt: at,
    }
    if (!KINDS.includes(next.kind)) throw new Error(`Unknown ledger kind: ${next.kind}`)
    if (!STATUSES.includes(next.status)) throw new Error(`Unknown ledger status: ${next.status}`)
    next.title = text(next.title, 200)
    next.request = text(next.request, MAX_REQUEST)
    entries[e.id] = next
    save()
    return next
  }

  const update = (id, patch) => (entries[id] ? record({ ...patch, id }) : null)

  /** A file the work edited, noted when a tool call that edits one goes by. */
  function noteTool(id, name, input) {
    const e = entries[id]
    const path = input?.file_path ?? input?.notebook_path
    if (!e || !EDIT_TOOLS.has(name) || !path || e.files.includes(path) || e.files.length >= MAX_FILES) return
    e.files.push(String(path))
    e.updatedAt = now()
    save()
  }

  function followUp(id, message) {
    const e = entries[id]
    if (!e) return
    e.followUps = [...e.followUps, text(message, 2000)].slice(-20)
    e.updatedAt = now()
    save()
  }

  /**
   * Startup: whatever a previous bridge left running died with it. Requests
   * are standing asks, not processes, so they are left alone. Runs once.
   */
  function recover() {
    if (recovered) return []
    recovered = true
    const died = []
    for (const e of Object.values(entries)) {
      if ((e.kind === 'job' || e.kind === 'desk') && (e.status === 'running' || e.status === 'queued')) {
        e.status = 'died'
        e.outcome = 'interrupted'
        e.note = 'Was running when the bridge stopped or restarted.'
        e.updatedAt = now()
        died.push(e.id)
      }
    }
    if (died.length) save()
    return died
  }

  /** Add the starting entries that aren't there yet; entries already in the ledger keep whatever happened to them since. */
  function seed(list) {
    let n = 0
    for (const e of list) {
      if (entries[e.id]) continue
      record({ owner: 'desk', ...e })
      n++
    }
    return n
  }

  const get = (id) => entries[id] ?? null
  const list = () => Object.values(entries).sort((a, b) => b.updatedAt - a.updatedAt)
  const resumable = (e) => Boolean(e) && !e.resumedAs && (e.status === 'died' || e.status === 'queued')

  /**
   * Relaunch an entry with its original brief, plus what it had already
   * touched, so the new run checks the state of things rather than redoing it.
   */
  function resume(id, { runner, code }) {
    const e = entries[id]
    if (!e) throw Object.assign(new Error('Nothing in the ledger with that id.'), { status: 404 })
    if (!resumable(e)) throw new Error(e.resumedAs ? `Already resumed as ${e.resumedAs}.` : `Only died or queued work can be resumed (this is ${e.status}).`)
    if (!e.request.trim()) throw new Error('This entry has no brief to relaunch with.')
    const brief =
      e.request +
      `\n\n[Resumed. It was started ${new Date(e.createdAt).toISOString()} and did not finish${e.note ? ` (${e.note})` : ''}.` +
      (e.files.length ? ` Files it had touched: ${e.files.join(', ')}.` : '') +
      (e.followUps.length ? ` Follow-ups Markus gave afterwards: ${e.followUps.map((f, i) => `${i + 1}) ${f}`).join(' ')}` : '') +
      ' Check the current state (git status, git diff) and continue from there; do not redo what is already done.]'
    let started
    if (e.kind === 'job') {
      if (!runner) throw new Error('Background jobs are not available.')
      started = runner.start({ title: e.title, project: e.project, instructions: brief, cwd: e.cwd ?? null })
    } else {
      if (!code) throw new Error('The desk terminal is not available.')
      started = code.start({ project: e.project, prompt: brief })
    }
    // The new entry keeps the original wording, not the resume note, so a second resume never stacks notes.
    update(started.id, { request: e.request, resumedFrom: id, owner: e.owner })
    update(id, { resumedAs: started.id })
    return { id: started.id, kind: e.kind }
  }

  /** What JARVIS reads before saying where things stand. */
  function statusReport() {
    const all = list()
    const line = (e) => `${e.id} "${e.title}" [${e.kind}, ${e.project}${e.files.length ? `, ${e.files.length} files` : ''}]${e.note ? ` — ${e.note}` : ''}`
    const died = all.filter((e) => e.status === 'died' && !e.resumedAs)
    const running = all.filter((e) => e.status === 'running')
    const queued = all.filter((e) => e.status === 'queued')
    const lines = (list) => list.slice(0, 12).map(line).join('\n') + (list.length > 12 ? `\n… and ${list.length - 12} more` : '')
    const parts = []
    parts.push(died.length ? `DIED, not finished, Resume is on the Jobs page (${died.length}):\n${lines(died)}` : 'Nothing has died unfinished.')
    if (running.length) parts.push(`Running (${running.length}):\n${lines(running)}`)
    if (queued.length) parts.push(`Queued or not verified done (${queued.length}):\n${lines(queued)}`)
    parts.push(`${all.filter((e) => e.status === 'done').length} finished.`)
    return parts.join('\n')
  }

  return { file, record, update, noteTool, followUp, recover, seed, get, list, resumable, resume, statusReport }
}

/**
 * The bridge's ledger. Writes from the job runner and the desk terminal log a
 * failure and carry on: a full disk must not stop the work being recorded.
 */
const shared = createLedger()
const quiet = (fn) => (...args) => {
  try {
    return fn(...args)
  } catch (err) {
    console.warn('[ledger]', err.message)
    return null
  }
}
export const ledger = {
  ...shared,
  record: quiet(shared.record),
  update: quiet(shared.update),
  noteTool: quiet(shared.noteTool),
  followUp: quiet(shared.followUp),
  recover: quiet(shared.recover),
  seed: quiet(shared.seed),
}
