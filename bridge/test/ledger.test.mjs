// node --test bridge/test/ledger.test.mjs — the task ledger: requests, jobs and desk sessions written to disk, died on restart, resumed with their brief.
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createLedger, STATUSES } from '../hub/ledger.mjs'
import { SEED } from '../hub/ledger-seed.mjs'

const fresh = () => {
  const dir = mkdtempSync(join(tmpdir(), 'jarvis-ledger-'))
  return { dir, file: join(dir, 'task-ledger.json') }
}

test('entries are on disk the moment they are recorded and survive a reload', () => {
  const { file } = fresh()
  const a = createLedger({ file })
  a.record({ id: 'jarvis:1', kind: 'job', title: 'Read the brief', request: 'Read the brief and report.', owner: 'jarvis', project: 'sites', status: 'running' })
  const b = createLedger({ file })
  assert.equal(b.get('jarvis:1').request, 'Read the brief and report.')
  assert.equal(b.get('jarvis:1').status, 'running')
  assert.ok(b.get('jarvis:1').updatedAt >= b.get('jarvis:1').createdAt)
})

test('a bad status or kind is refused instead of stored', () => {
  const l = createLedger({ file: fresh().file })
  assert.throws(() => l.record({ id: 'x', status: 'finished' }), /status/)
  assert.throws(() => l.record({ id: 'x', kind: 'weird' }), /kind/)
  assert.throws(() => l.record({}), /id/)
})

test('startup marks running jobs and desk sessions died, once, and leaves requests and finished work alone', () => {
  const { file } = fresh()
  const a = createLedger({ file })
  a.record({ id: 'j1', kind: 'job', title: 'J', request: 'r', status: 'running' })
  a.record({ id: 'c1', kind: 'desk', title: 'C', request: 'r', status: 'running' })
  a.record({ id: 'j2', kind: 'job', title: 'J2', request: 'r', status: 'done', outcome: 'completed' })
  a.record({ id: 'q1', kind: 'request', title: 'Q', request: 'r', status: 'queued' })

  const b = createLedger({ file })
  assert.deepEqual(b.recover().sort(), ['c1', 'j1'])
  assert.equal(b.get('j1').status, 'died')
  assert.equal(b.get('c1').status, 'died')
  assert.equal(b.get('j1').outcome, 'interrupted')
  assert.equal(b.get('j2').status, 'done')
  assert.equal(b.get('q1').status, 'queued')

  // Work started after startup is not touched by a second call.
  b.record({ id: 'j3', kind: 'job', title: 'J3', request: 'r', status: 'running' })
  assert.deepEqual(b.recover(), [])
  assert.equal(b.get('j3').status, 'running')
  // And the died state is on disk for the next process.
  assert.equal(createLedger({ file }).get('j1').status, 'died')
})

test('Resume relaunches a died job with its original brief, the files it touched and the project folder', () => {
  const l = createLedger({ file: fresh().file })
  l.record({ id: 'j1', kind: 'job', title: 'Audit the sites', request: 'Audit every site and list the broken links.', project: 'sites', cwd: '/work/sites', status: 'running' })
  l.noteTool('j1', 'Edit', { file_path: '/work/sites/a.html' })
  l.recover()
  l.record({ id: 'j1', status: 'running' })
  l.update('j1', { status: 'died', note: 'Was running when the bridge stopped or restarted.' })

  const calls = []
  const runner = {
    start(args) {
      calls.push(args)
      l.record({ id: 'jarvis:new', kind: 'job', title: args.title, request: args.instructions, status: 'running' })
      return { id: 'jarvis:new', cwd: args.cwd }
    },
  }
  const r = l.resume('j1', { runner, code: null })
  assert.equal(r.id, 'jarvis:new')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].title, 'Audit the sites')
  assert.equal(calls[0].project, 'sites')
  assert.equal(calls[0].cwd, '/work/sites')
  assert.ok(calls[0].instructions.startsWith('Audit every site and list the broken links.'))
  assert.match(calls[0].instructions, /\/work\/sites\/a\.html/)
  assert.match(calls[0].instructions, /do not redo/)
  // The new entry keeps the original wording, and the old one points at it.
  assert.equal(l.get('jarvis:new').request, 'Audit every site and list the broken links.')
  assert.equal(l.get('jarvis:new').resumedFrom, 'j1')
  assert.equal(l.get('j1').resumedAs, 'jarvis:new')
  // A second click does not start a second copy.
  assert.throws(() => l.resume('j1', { runner, code: null }), /Already resumed/)
  assert.equal(calls.length, 1)
})

test('Resume of a desk session starts a new desk session; finished or running work cannot be resumed', () => {
  const l = createLedger({ file: fresh().file })
  l.record({ id: 'c1', kind: 'desk', title: 'Fix layout', request: 'Fix the layout.', project: 'jarvis', status: 'died' })
  l.record({ id: 'c2', kind: 'desk', title: 'Done one', request: 'x', status: 'done' })
  l.record({ id: 'c3', kind: 'desk', title: 'Live one', request: 'x', status: 'running' })
  const code = {
    start: ({ project, prompt }) => {
      assert.equal(project, 'jarvis')
      assert.ok(prompt.startsWith('Fix the layout.'))
      l.record({ id: 'code-new', kind: 'desk', title: 'Fix layout', request: prompt, status: 'running' })
      return { id: 'code-new' }
    },
  }
  assert.equal(l.resume('c1', { runner: null, code }).id, 'code-new')
  assert.equal(l.get('code-new').request, 'Fix the layout.')
  assert.throws(() => l.resume('c2', { runner: null, code }), /Only died or queued/)
  assert.throws(() => l.resume('c3', { runner: null, code }), /Only died or queued/)
  assert.throws(() => l.resume('nope', { runner: null, code }), /Nothing in the ledger/)
})

test('a failed relaunch leaves the entry resumable', () => {
  const l = createLedger({ file: fresh().file })
  l.record({ id: 'j1', kind: 'job', title: 'J', request: 'do it', status: 'died' })
  const runner = {
    start() {
      throw new Error('2 background jobs are already running')
    },
  }
  assert.throws(() => l.resume('j1', { runner, code: null }), /already running/)
  assert.equal(l.get('j1').resumedAs, null)
  assert.equal(l.resumable(l.get('j1')), true)
})

test('only edits are noted as files touched, each once', () => {
  const l = createLedger({ file: fresh().file })
  l.record({ id: 'j1', kind: 'job', title: 'J', request: 'r', status: 'running' })
  l.noteTool('j1', 'Read', { file_path: '/a' })
  l.noteTool('j1', 'Edit', { file_path: '/a' })
  l.noteTool('j1', 'Write', { file_path: '/a' })
  l.noteTool('j1', 'Write', { file_path: '/b' })
  l.noteTool('j1', 'Bash', { command: 'ls' })
  l.noteTool('missing', 'Edit', { file_path: '/c' })
  assert.deepEqual(l.get('j1').files, ['/a', '/b'])
})

test('a ledger file that cannot be read is set aside, never overwritten', () => {
  const { dir, file } = fresh()
  writeFileSync(file, '{ not json')
  const l = createLedger({ file })
  assert.deepEqual(l.list(), [])
  l.record({ id: 'j1', kind: 'job', title: 'J', request: 'r', status: 'running' })
  const aside = readdirSync(dir).filter((f) => f.includes('.corrupt-'))
  assert.equal(aside.length, 1)
  assert.equal(readFileSync(join(dir, aside[0]), 'utf8'), '{ not json')
})

test('the Dec 7 seed is valid, unique, and seeding twice changes nothing', () => {
  assert.equal(new Set(SEED.map((e) => e.id)).size, SEED.length)
  for (const e of SEED) {
    assert.ok(e.title && e.request, e.id)
    assert.ok(STATUSES.includes(e.status ?? 'queued'), e.id)
  }
  const l = createLedger({ file: fresh().file })
  assert.equal(l.seed(SEED), SEED.length)
  l.update('seed:2026-12-07:sliding-door', { status: 'done', outcome: 'completed' })
  assert.equal(l.seed(SEED), 0)
  assert.equal(l.get('seed:2026-12-07:sliding-door').status, 'done')
  // Everything he listed is there, the session by its own id.
  const titles = l.list().map((e) => e.title).join(' | ')
  for (const want of ['E and Q', 'Tab', 'Johnnie Walker', 'Cart', 'hands', 'bong', 'Banned-listing', 'auto-restart', 'Music sync', 'Monitors', 'Quiz', 'Send now', 'Option', '8 vehicles', 'Night traffic', 'pool collision', 'Sliding door', 'Layout fix']) {
    assert.match(titles, new RegExp(want, 'i'), want)
  }
  assert.equal(l.get('code-mxcvqnkw').kind, 'desk')
})

test('the seed does not claim uncommitted or untraced work is done', () => {
  const byId = Object.fromEntries(SEED.map((e) => [e.id, e]))
  for (const slug of ['johnnie-walker', 'foot-e-q', 'tab-wheel', 'cart', 'bong', 'balcony-pool-collision', 'sliding-door', 'option-key']) {
    assert.notEqual(byId[`seed:2026-12-07:${slug}`].status ?? 'queued', 'done', slug)
  }
})

test('the status report names what died and what is not verified done', () => {
  const l = createLedger({ file: fresh().file })
  l.seed(SEED)
  l.record({ id: 'j1', kind: 'job', title: 'Audit the sites', request: 'r', status: 'died', note: 'Was running when the bridge stopped or restarted.' })
  const report = l.statusReport()
  assert.match(report, /DIED/)
  assert.match(report, /Audit the sites/)
  assert.match(report, /Layout fix/)
  assert.match(report, /Johnnie Walker/)
  assert.match(report, /not verified done/i)
  l.resume('j1', { runner: { start: () => ({ id: 'jarvis:z' }) }, code: null })
  assert.doesNotMatch(l.statusReport(), /Audit the sites/)
})
