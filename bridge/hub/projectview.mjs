/**
 * What a project's own screen shows beyond the brief: its latest outputs, and
 * for real estate the walkthrough clips in the Inbox, for Automaton the open
 * lead batch. Read-only: every figure is a file or a record that exists, and
 * the one action here, open(), only asks the Mac to show a folder, the brief
 * or a file that sits inside the project's own folders. Nothing is sent,
 * posted or deployed from this module.
 */
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { extname, isAbsolute, join, relative } from 'node:path'
import * as leadengine from './leadengine.mjs'
import { BUILT, baseDir } from './streams.mjs'
import * as walkthroughs from './walkthroughs.mjs'
import { isBlocked } from './blocked.mjs'

const KINDS = {
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.webp': 'image',
  '.gif': 'image',
  '.mp4': 'video',
  '.mov': 'video',
  '.webm': 'video',
  '.html': 'page',
  '.pdf': 'doc',
  '.md': 'doc',
  '.txt': 'doc',
  '.csv': 'doc',
  '.json': 'doc',
  '.mp3': 'audio',
  '.wav': 'audio',
}
const SKIP = new Set(['node_modules', '__pycache__'])
const SHOWN = 8
const LISTINGS = 12

/** The newest files under a folder (a few levels down), only kinds worth looking at. */
export function recent(dir, { depth = 3, n = SHOWN } = {}) {
  const found = []
  const walk = (d, level) => {
    let names
    try {
      names = readdirSync(d)
    } catch {
      return
    }
    for (const name of names) {
      if (name.startsWith('.') || SKIP.has(name)) continue
      const full = join(d, name)
      let info
      try {
        info = statSync(full)
      } catch {
        continue
      }
      if (info.isDirectory()) {
        if (level < depth) walk(full, level + 1)
      } else if (KINDS[extname(name).toLowerCase()]) found.push({ name, path: full, kind: KINDS[extname(name).toLowerCase()], at: info.mtimeMs, size: info.size })
    }
  }
  walk(dir, 1)
  return found.filter((f) => !isBlocked(f.path)).sort((a, b) => b.at - a.at).slice(0, n)
}

/** The Inbox's listing folders with the clips each has made, newest first. */
export function inbox(root = walkthroughs.INBOX) {
  if (!existsSync(root)) return { path: root, exists: false, listings: [] }
  const listings = []
  for (const name of readdirSync(root)) {
    if (name.startsWith('.') || isBlocked(name)) continue
    const dir = join(root, name)
    let info
    try {
      info = statSync(dir)
    } catch {
      continue
    }
    if (!info.isDirectory()) continue
    const out = join(dir, 'walkthrough')
    const has = (f) => existsSync(join(out, f))
    const clips = []
    for (const [label, size] of [['16:9', '16x9'], ['9:16', '9x16']]) {
      if (has(`walkthrough-${size}.mp4`)) clips.push({ label, draft: false, url: walkthroughs.fileUrl(name, `walkthrough-${size}.mp4`) })
      else if (has(`walkthrough-${size}-draft.mp4`)) clips.push({ label, draft: true, url: walkthroughs.fileUrl(name, `walkthrough-${size}-draft.mp4`) })
    }
    let photos = 0
    try {
      photos = readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).length
    } catch {
      /* unreadable: shown as none */
    }
    let at = info.mtimeMs
    for (const f of ['review.html', 'thumbnail.jpg']) if (has(f)) at = Math.max(at, statSync(join(out, f)).mtimeMs)
    listings.push({ name, photos, clips, thumb: has('thumbnail.jpg') ? walkthroughs.fileUrl(name, 'thumbnail.jpg') : null, review: has('review.html') ? walkthroughs.reviewUrl(name) : null, at })
  }
  listings.sort((a, b) => b.at - a.at)
  return { path: root, exists: true, listings: listings.slice(0, LISTINGS) }
}

/** One project's live screen data. Throws for a project JARVIS doesn't build. */
export function view(project) {
  if (!BUILT.includes(project)) throw new Error(`${project} has no project screen.`)
  const dir = baseDir(project)
  const outputs = recent(join(dir, 'out'))
  const out = { project, folder: dir, brief: join(dir, 'BRIEF.md'), outputs, latest: null }
  if (project === 'realestate') {
    out.inbox = inbox()
    const made = out.inbox.listings.find((l) => l.review)
    out.latest = made ? { label: `Review ${made.name}`, url: made.review } : null
  } else if (project === 'automaton') {
    out.leads = leadengine.batchRows()
    const p = out.leads.batch?.rows.find((r) => r.preview)
    out.latest = p ? { label: `Preview ${p.name}`, url: p.preview } : null
  }
  if (!out.latest && outputs[0]) out.latest = { label: outputs[0].name, path: outputs[0].path }
  return out
}

const defaultRun = (args) =>
  new Promise((resolve, reject) => {
    const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open'
    execFile(cmd, process.platform === 'darwin' ? args : args.filter((a) => a !== '-R'), (err) => (err ? reject(err) : resolve()))
  })

const inside = (root, real) => {
  const rel = relative(root, real)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * Show a project's folder, brief, Inbox or one of its files on the Mac. A path
 * must sit inside the project's own folders (after symlinks are resolved); a
 * file opens in its app only if it's a picture, video, page or document,
 * anything else (a script) is shown in Finder instead of run.
 */
export async function open(project, what, path, { run = defaultRun } = {}) {
  if (!BUILT.includes(project)) throw new Error(`${project} has no folder to open.`)
  const dir = baseDir(project)
  const roots = [dir, ...(project === 'realestate' ? [walkthroughs.INBOX] : [])].filter((r) => existsSync(r)).map((r) => realpathSync(r))
  let target
  if (what === 'folder') target = dir
  else if (what === 'brief') target = join(dir, 'BRIEF.md')
  else if (what === 'inbox') {
    if (project !== 'realestate') throw new Error('Only real estate has an Inbox.')
    target = walkthroughs.INBOX
  } else if (what === 'file') {
    if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('Say which file.')
    target = path
  } else throw new Error(`Don't know how to open "${what}".`)
  let real
  try {
    real = realpathSync(target)
  } catch {
    throw new Error(`${what === 'inbox' ? 'The Inbox' : 'That'} isn't there yet.`)
  }
  if (!roots.some((r) => inside(r, real))) throw new Error("That isn't inside this project's folders.")
  if (isBlocked(real) || isBlocked(String(path ?? ''))) throw new Error('On hold until tomorrow.')
  const isDir = statSync(real).isDirectory()
  const plain = !isDir && Boolean(KINDS[extname(real).toLowerCase()])
  await run(isDir || plain ? [real] : ['-R', real])
  return { opened: real, how: isDir || plain ? 'opened' : 'shown in Finder' }
}
