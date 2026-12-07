/**
 * One Telegram poller per bot.
 *
 * Telegram lets a single process long-poll getUpdates for a bot; a second one
 * gets the first's request terminated ("terminated by other getUpdates
 * request") and they take turns losing. Two bridges on the same Mac is how it
 * happens — a restart that left the old one behind. The poller takes this lock
 * before each request, so a second bridge in the same data folder waits
 * instead of fighting, and takes over if the first goes away.
 */

import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR } from './store.mjs'

const FILE = join(DATA_DIR, 'telegram-poller.pid')

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

/** True if this process holds the lock (taking it if it is free or stale). */
export function holdPollerLock(file = FILE) {
  for (let tries = 0; tries < 2; tries++) {
    try {
      writeFileSync(file, String(process.pid), { flag: 'wx' })
      process.once('exit', () => releasePollerLock(file))
      return true
    } catch (err) {
      if (err.code !== 'EEXIST') return true // can't lock at all: poll rather than go deaf
    }
    const owner = Number.parseInt(readFileSync(file, 'utf8'), 10)
    if (owner === process.pid) return true
    if (alive(owner)) return false
    try {
      unlinkSync(file)
    } catch {
      /* another process just took it over */
    }
  }
  return false
}

export function releasePollerLock(file = FILE) {
  try {
    if (Number.parseInt(readFileSync(file, 'utf8'), 10) === process.pid) unlinkSync(file)
  } catch {
    /* already gone */
  }
}
