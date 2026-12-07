/**
 * A second opinion from Markus's ChatGPT, through the OpenAI Codex CLI.
 *
 * Codex runs non-interactively (`codex exec`) in its read-only sandbox, in an
 * empty scratch folder, with a trimmed environment and no approvals, so it can
 * answer but not change files or reach anything of ours. Sign-in is Markus's own
 * (`codex login`); nothing here reads, writes or stores a key or a login.
 */

import { execFile, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as hub from './store.mjs'

export const LOGIN_COMMAND = 'codex login'
export const MAX_ROUNDS = 3
const ROUND_TIMEOUT_MS = 150000
const MAX_ANSWER = 6000
const NEED_ID = 'jarvis:codex-login'

const PATH = `${process.env.PATH ?? ''}:/opt/homebrew/bin:/usr/local/bin`
const ENV = { PATH, HOME: process.env.HOME ?? '', LANG: process.env.LANG ?? 'en_US.UTF-8', ...(process.env.CODEX_HOME ? { CODEX_HOME: process.env.CODEX_HOME } : {}) }

const RULES = `You are giving a second opinion to JARVIS, Markus's assistant, who will weigh it against his own view.
Answer from reasoning alone: do not run commands, read files or browse. You cannot and must not send, post, deploy, pay or trade anything.
Be direct: your recommendation first, the two or three reasons that decide it, the biggest risk. Under 250 words.`

/** `ready`, `not-signed-in`, or `missing` (codex is not installed). */
export function loginState() {
  return new Promise((done) => {
    execFile('codex', ['login', 'status'], { env: ENV, timeout: 15000, encoding: 'utf8' }, (err, stdout, stderr) => {
      if (err?.code === 'ENOENT') return done('missing')
      done(/logged in using chatgpt/i.test(`${stdout}\n${stderr}`) ? 'ready' : 'not-signed-in')
    })
  })
}

function needLogin() {
  hub.upsertItem({
    id: NEED_ID,
    source: 'jarvis',
    project: 'jarvis',
    title: 'Sign Codex in to your ChatGPT so JARVIS can ask it for a second opinion',
    why: 'consult_chatgpt runs the OpenAI Codex CLI, which is installed but not signed in to ChatGPT. Only you can sign in; JARVIS never handles the login.',
    instructions: `In Terminal run: ${LOGIN_COMMAND} — choose "Sign in with ChatGPT" and finish in the browser.`,
    verify: { kind: 'source', note: 'Clears the next time JARVIS consults ChatGPT successfully.' },
    resumes: 'JARVIS can ask ChatGPT for a second opinion before decisions.',
    priority: 'P3',
    actions: [{ kind: 'copy', label: 'Copy command', value: LOGIN_COMMAND }],
  })
}

function codexExec(prompt, cwd) {
  return new Promise((done) => {
    const args = ['exec', '--sandbox', 'read-only', '--ephemeral', '--skip-git-repo-check', '--color', 'never', '--cd', cwd, '-c', 'approval_policy="never"', '-']
    const child = spawn('codex', args, { cwd, env: ENV, stdio: ['pipe', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, ROUND_TIMEOUT_MS)
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err = (err + d).slice(-2000)))
    child.on('error', (e) => {
      clearTimeout(timer)
      done({ ok: false, why: e.code === 'ENOENT' ? 'codex is not installed' : e.message })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (timedOut) return done({ ok: false, why: `no answer within ${ROUND_TIMEOUT_MS / 1000} seconds` })
      if (code !== 0 || !out.trim()) return done({ ok: false, why: /\b401\b|unauthori[sz]ed|log ?in/i.test(err) ? 'not signed in' : `codex exited ${code}` })
      done({ ok: true, text: out.trim() })
    })
    child.stdin.end(prompt)
  })
}

/** Ask ChatGPT; extra rounds make it challenge its own previous answer. Returns text for JARVIS. */
export async function consult({ question, context, rounds = 1 }) {
  const state = await loginState()
  if (state === 'missing') return 'The Codex CLI is not installed on this Mac (brew install codex), so ChatGPT cannot be consulted.'
  if (state !== 'ready') {
    needLogin()
    return `ChatGPT is not signed in yet. I put "Sign Codex in to ChatGPT" on Markus's Needs list; he runs \`${LOGIN_COMMAND}\` himself. Carry on with your own view and say so.`
  }
  const dir = mkdtempSync(join(tmpdir(), 'jarvis-consult-'))
  try {
    const n = Math.min(Math.max(Math.floor(rounds) || 1, 1), MAX_ROUNDS)
    const base = `${RULES}\n\nQuestion:\n${question}${context ? `\n\nContext:\n${context}` : ''}`
    const answers = []
    for (let i = 0; i < n; i++) {
      const prompt = i === 0 ? base : `${base}\n\nYour previous answer:\n${answers[i - 1]}\n\nChallenge it: what is wrong, missing or too optimistic? Then give your final recommendation.`
      const r = await codexExec(prompt, dir)
      if (!r.ok) {
        if (r.why === 'not signed in') needLogin()
        if (!answers.length) return `ChatGPT did not answer: ${r.why}. Carry on with your own view and say so.`
        break
      }
      answers.push(r.text.slice(0, MAX_ANSWER))
    }
    if (hub.getItem(NEED_ID) && hub.getItem(NEED_ID).state !== 'resolved') hub.upsertItem({ id: NEED_ID, state: 'resolved' }, { fromSource: false })
    return answers.length === 1 ? answers[0] : answers.map((a, i) => `Round ${i + 1}:\n${a}`).join('\n\n')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
