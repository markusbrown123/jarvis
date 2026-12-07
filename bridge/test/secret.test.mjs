// node --test bridge/test/*.test.mjs — keys from the Keychain: the older layout (service = name), else `jarvis-secret` (service "jarvis", account = name).
// A stand-in `security` on the PATH answers, so nothing touches the real Keychain.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const bin = mkdtempSync(join(tmpdir(), 'jarvis-security-'))
writeFileSync(
  join(bin, 'security'),
  `#!/bin/sh
# find-generic-password [-a ACCOUNT] -s SERVICE -w
while [ $# -gt 0 ]; do case "$1" in -a) a="$2"; shift ;; -s) s="$2"; shift ;; esac; shift; done
case "$s/$a" in
  legacy_key/*) echo "from-service" ;;
  jarvis/NEW_KEY) echo "from-jarvis-secret" ;;
  *) exit 44 ;;
esac
`,
)
chmodSync(join(bin, 'security'), 0o755)

const script = new URL('../../bin/jarvis-secret', import.meta.url).pathname
const get = (name) => execFileSync(script, ['get', name], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()

test('jarvis-secret get: its own item, else a key saved the older way', { skip: process.platform !== 'darwin' }, () => {
  assert.equal(get('NEW_KEY'), 'from-jarvis-secret')
  assert.equal(get('legacy_key'), 'from-service')
  assert.throws(() => get('MISSING_KEY'), (e) => e.status === 1 && /jarvis-secret set MISSING_KEY/.test(e.stderr))
})

test('jarvis-secret refuses a NAME that is not a name', { skip: process.platform !== 'darwin' }, () => {
  assert.throws(() => get('a b'), (e) => e.status === 2)
  assert.throws(() => get('--help'), (e) => e.status === 2)
})

test('the bridge reads the same two places, after the environment', { skip: process.platform !== 'darwin' }, async () => {
  const saved = { PATH: process.env.PATH, KEYTEST: process.env.KEYTEST }
  process.env.PATH = `${bin}:${process.env.PATH}`
  try {
    const { secret } = await import('../hub/phone.mjs')
    assert.equal(secret('NEW_KEY', 'jarvis-whatever'), 'from-jarvis-secret')
    assert.equal(secret('KEYTEST', 'legacy_key'), 'from-service')
    assert.equal(secret('MISSING_KEY', 'missing'), null)
    process.env.KEYTEST = 'from-env'
    assert.equal(secret('KEYTEST', 'legacy_key'), 'from-env')
  } finally {
    process.env.PATH = saved.PATH
    if (saved.KEYTEST === undefined) delete process.env.KEYTEST
    else process.env.KEYTEST = saved.KEYTEST
  }
})
