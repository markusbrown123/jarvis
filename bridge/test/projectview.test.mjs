// node --test bridge/test/projectview.test.mjs — a project's screen reads only what is on disk, and opens only its own folders.
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const tmp = mkdtempSync(join(tmpdir(), 'jarvis-pv-'))
process.env.JARVIS_DATA_DIR = join(tmp, 'data')
process.env.WALKTHROUGH_INBOX = join(tmp, 'Inbox')
mkdirSync(process.env.JARVIS_DATA_DIR)
const pv = await import('../hub/projectview.mjs')

const listing = (name, files) => {
  const dir = join(tmp, 'Inbox', name, 'walkthrough')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(tmp, 'Inbox', name, 'p01.jpg'), 'x')
  for (const f of files) writeFileSync(join(dir, f), 'x')
}

test('the Inbox lists each listing with the clips and review page it really has', () => {
  listing('elm-st', ['thumbnail.jpg', 'review.html', 'walkthrough-16x9.mp4', 'walkthrough-9x16-draft.mp4'])
  listing('bare', [])
  const { exists, listings } = pv.inbox()
  assert.equal(exists, true)
  const ridge = listings.find((l) => l.name === 'elm-st')
  assert.deepEqual(ridge.clips.map((c) => [c.label, c.draft]), [['16:9', false], ['9:16', true]])
  assert.match(ridge.review, /^\/api\/walkthroughs\/[0-9a-f]{32}\/elm-st\/review\.html$/)
  assert.match(ridge.thumb, /thumbnail\.jpg$/)
  assert.equal(ridge.photos, 1)
  const bare = listings.find((l) => l.name === 'bare')
  assert.deepEqual([bare.clips, bare.review, bare.thumb], [[], null, null])
})

test('no Inbox folder is said plainly, not invented', () => {
  assert.deepEqual(pv.inbox(join(tmp, 'nowhere')), { path: join(tmp, 'nowhere'), exists: false, listings: [] })
})

test('real estate view carries the inbox and its latest review', () => {
  const v = pv.view('realestate')
  assert.equal(v.inbox.listings.length, 2)
  assert.equal(v.latest.label, 'Review elm-st')
})

test('a project JARVIS does not build has no screen', () => {
  assert.throws(() => pv.view('roblox'), /no project screen/)
})

test('open shows the folder and the brief, and nothing outside the project', async () => {
  const calls = []
  const run = async (args) => calls.push(args)
  assert.equal((await pv.open('youtube', 'folder', null, { run })).how, 'opened')
  assert.equal((await pv.open('youtube', 'brief', null, { run })).how, 'opened')
  assert.match(calls[1][0], /bases\/youtube\/BRIEF\.md$/)
  await assert.rejects(pv.open('youtube', 'file', '/etc/hosts', { run }), /inside this project/)
  await assert.rejects(pv.open('youtube', 'file', 'relative.png', { run }), /which file/)
  await assert.rejects(pv.open('youtube', 'inbox', null, { run }), /Only real estate/)
  await assert.rejects(pv.open('youtube', 'bogus', null, { run }), /Don't know/)
  assert.equal(calls.length, 2)
})

test('a link out of the Inbox does not escape it, and a script is shown, not run', async () => {
  const calls = []
  const run = async (args) => calls.push(args)
  symlinkSync('/etc/hosts', join(tmp, 'Inbox', 'elm-st', 'leak.png'))
  await assert.rejects(pv.open('realestate', 'file', join(tmp, 'Inbox', 'elm-st', 'leak.png'), { run }), /inside this project/)
  writeFileSync(join(tmp, 'Inbox', 'elm-st', 'go.sh'), 'echo hi')
  const r = await pv.open('realestate', 'file', join(tmp, 'Inbox', 'elm-st', 'go.sh'), { run })
  assert.equal(r.how, 'shown in Finder')
  assert.equal(calls[0][0], '-R')
  assert.equal((await pv.open('realestate', 'inbox', null, { run })).how, 'opened')
})

test('each mission panel reads its own folder, brief and outputs from bases/panels.json', () => {
  const a = pv.panel('automaton')
  const p = pv.panel('premium')
  const e = pv.panel('explorer')
  assert.match(a.brief, /bases\/sites\/BRIEF\.md$/)
  assert.match(p.brief, /docs\/web-design\/DESIGN_BRIEF\.md$/)
  assert.match(e.brief, /bases\/sites\/EXPLORER\.md$/)
  assert.deepEqual([a.autopilot, p.autopilot, e.autopilot], [true, false, false])
  assert.ok(a.leads && !p.leads && !e.leads)
  assert.notDeepEqual(a.facts.map((f) => f.label), p.facts.map((f) => f.label))
  assert.ok(a.links.some((l) => /automaton\.llc/.test(l.url)))
  for (const v of [a, p, e]) for (const f of v.facts) assert.ok(f.path.startsWith('/'))
})

test('a panel that is not in the config has no screen', () => {
  assert.throws(() => pv.panel('nope'), /no panel/)
  assert.throws(() => pv.panel('__proto__'), /no panel/)
})

test('a panel opens its own folder, brief and outputs, and nothing outside them', async () => {
  const calls = []
  const run = async (args) => calls.push(args)
  assert.equal((await pv.openPanel('premium', 'brief', null, { run })).how, 'opened')
  assert.match(calls[0][0], /DESIGN_BRIEF\.md$/)
  const fact = pv.panel('premium').facts.find((f) => f.label === 'Sitegen look and copy')
  assert.equal((await pv.openPanel('premium', 'file', fact.path, { run })).how, 'shown in Finder')
  await assert.rejects(pv.openPanel('premium', 'file', '/etc/hosts', { run }), /inside this project/)
  await assert.rejects(pv.openPanel('premium', 'file', pv.panel('automaton').facts[1].path, { run }), /inside this project/)
})
