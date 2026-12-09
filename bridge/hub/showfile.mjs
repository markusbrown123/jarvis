/**
 * Reveal a review file for Markus on his Mac: Finder for most files, QuickTime Player for video.
 * Only files under renders/review/ or docs/review/ of this repo, nothing outside them. The path is
 * resolved through symlinks first, so ".." and links out of those folders are refused.
 */
import { realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

export const REVIEW_DIRS = ['renders/review', 'docs/review']
export const WARN_BYTES = 32 * 1024 * 1024
const VIDEO = /\.(mp4|mov)$/i

const inside = (dir, file) => {
  const rel = relative(dir, file)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel) && !rel.split(sep).includes('..')
}

const mib = (n) => `${(n / 1048576).toFixed(1)} MiB`

/**
 * What would be run for this path, or why not. `{ ok: true, cmd, args, bytes, warning }` / `{ ok: false, error }`.
 * Nothing is opened here.
 */
export function planShowFile(path, root) {
  if (typeof path !== 'string' || !path.trim() || path.includes('\0')) return { ok: false, error: 'Give a file path.' }
  const base = realpathSync(root)
  const allowed = REVIEW_DIRS.flatMap((d) => {
    try {
      return [realpathSync(join(base, d))]
    } catch {
      return []
    }
  })
  let real
  try {
    real = realpathSync(resolve(base, path))
  } catch {
    return { ok: false, error: `No such file: ${path}` }
  }
  if (!allowed.some((d) => inside(d, real))) return { ok: false, error: `Refused: only files under ${REVIEW_DIRS.join(' or ')} can be shown.` }
  const st = statSync(real)
  if (!st.isFile()) return { ok: false, error: 'Refused: that is a folder, not a file.' }
  const video = VIDEO.test(real)
  return {
    ok: true,
    path: real,
    cmd: 'open',
    args: video ? ['-a', 'QuickTime Player', real] : ['-R', real],
    bytes: st.size,
    warning: st.size > WARN_BYTES ? `Large file: ${mib(st.size)} (over 32 MiB).` : null,
  }
}

/** The command as one line, for a dry run. */
export const describe = (plan) => [plan.cmd, ...plan.args.map((a) => (/[^\w./-]/.test(a) ? `"${a}"` : a))].join(' ')
