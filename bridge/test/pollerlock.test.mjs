// node --test bridge/test/*.test.mjs — only one process may long-poll Telegram (pollerlock.mjs).
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

process.env.JARVIS_DATA_DIR = mkdtempSync(join(tmpdir(), 'jarvis-lock-'))
const { holdPollerLock, releasePollerLock } = await import('../hub/pollerlock.mjs')
const lock = () => join(mkdtempSync(join(tmpdir(), 'jarvis-lockfile-')), 'telegram-poller.pid')

test('a free lock is taken, and taking it again is still ours', () => {
  const f = lock()
  assert.equal(holdPollerLock(f), true)
  assert.equal(readFileSync(f, 'utf8'), String(process.pid))
  assert.equal(holdPollerLock(f), true)
  releasePollerLock(f)
  assert.equal(existsSync(f), false)
})

test('a live process holding it keeps a second bridge from polling', () => {
  const f = lock()
  writeFileSync(f, String(process.ppid))
  assert.equal(holdPollerLock(f), false)
  assert.equal(readFileSync(f, 'utf8'), String(process.ppid))
  releasePollerLock(f)
  assert.equal(existsSync(f), true, 'not ours to remove')
})

test('a lock left by a process that has gone is taken over', () => {
  const f = lock()
  const dead = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))']).stdout.toString()
  writeFileSync(f, dead)
  assert.equal(holdPollerLock(f), true)
  assert.equal(readFileSync(f, 'utf8'), String(process.pid))
})
