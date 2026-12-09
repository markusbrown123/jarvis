// node --test bridge/test/showfile.test.mjs — show_file only ever opens files under the review folders.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { describe, planShowFile, WARN_BYTES } from '../hub/showfile.mjs'

const root = mkdtempSync(join(tmpdir(), 'showfile-'))
mkdirSync(join(root, 'renders/review'), { recursive: true })
mkdirSync(join(root, 'docs/review'), { recursive: true })
writeFileSync(join(root, 'renders/review/a.png'), 'x')
writeFileSync(join(root, 'renders/review/clip.mp4'), 'x')
writeFileSync(join(root, 'docs/review/notes.md'), 'x')
writeFileSync(join(root, 'secret.txt'), 'x')
symlinkSync(join(root, 'secret.txt'), join(root, 'renders/review/link.txt'))

test('a file under a review folder reveals in Finder; video opens in QuickTime', () => {
  const a = planShowFile('renders/review/a.png', root)
  assert.ok(a.ok)
  assert.deepEqual(a.args.slice(0, 1), ['-R'])
  assert.match(describe(a), /^open -R .*renders\/review\/a\.png$/)
  const v = planShowFile('renders/review/clip.mp4', root)
  assert.deepEqual(v.args.slice(0, 2), ['-a', 'QuickTime Player'])
  assert.ok(planShowFile('docs/review/notes.md', root).ok)
})

test('paths outside the review folders are refused: elsewhere, "..", absolute, symlink out', () => {
  for (const p of ['secret.txt', 'renders/review/../../secret.txt', join(root, 'secret.txt'), '/etc/hosts', 'renders/review/link.txt', 'renders', 'renders/review']) {
    assert.equal(planShowFile(p, root).ok, false, p)
  }
  assert.match(planShowFile('nope.png', root).error, /No such file/)
  assert.equal(planShowFile('', root).ok, false)
})

test('a file over 32 MiB is shown with a warning', () => {
  const big = join(root, 'renders/review/big.mov')
  writeFileSync(big, Buffer.alloc(WARN_BYTES + 1))
  const p = planShowFile('renders/review/big.mov', root)
  assert.ok(p.ok)
  assert.match(p.warning, /32 MiB/)
  assert.equal(planShowFile('renders/review/a.png', root).warning, null)
})
