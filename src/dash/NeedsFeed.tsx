import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { hubActions, useHub } from '../hub/client'
import { ago } from '../hub/format'
import { noteCopied } from '../lib/sendguard'
import type { Item } from '../hub/types'
import { useStore } from '../store'
import { bridgeLink } from '../config'
import './needsfeed.css'

export type Group = 'calls' | 'bookings' | 'saving' | 'golive' | 'keys' | 'photos' | 'other' | 'paused'

export const GROUP: Record<Group, { rank: number; label: string }> = {
  calls: { rank: 0, label: 'Call due' },
  bookings: { rank: 1, label: 'Blocks bookings' },
  saving: { rank: 2, label: 'Blocks saving' },
  golive: { rank: 3, label: 'Go live' },
  keys: { rank: 4, label: 'Key' },
  photos: { rank: 5, label: 'Client photos' },
  other: { rank: 6, label: 'Needs you' },
  paused: { rank: 7, label: 'Paused' },
}

const RULES: [Group, RegExp][] = [
  ['calls', /\bcalls?\b/],
  ['bookings', /cal\.com|\bbookings?\b|calendar/],
  ['saving', /\bmerge\b|pull request|\bpr\b|jarvis\/|\bworktree\b/],
  ['golive', /go[- ]live|\blive\b|deploy|netlify|publish|\bdns\b|\bdomain\b/],
  ['keys', /\bkeys?\b|keychain|api[_ ]?key|token|secret|credential/],
  ['photos', /\bphotos?\b|\bimages?\b|reference/],
]

/** Title (and id) decide first, so a clause deep in the "why" doesn't pull a card into the wrong group. */
function groupOf(i: Item): Group {
  if (i.project === 'youtube' || i.project === 'influencer') return 'paused'
  const head = `${i.title} ${i.id}`.toLowerCase()
  const all = `${head} ${i.why ?? ''} ${i.instructions ?? ''}`.toLowerCase()
  for (const text of [head, all]) for (const [g, re] of RULES) if (re.test(text)) return g
  return 'other'
}

const VIDEO_KEY = /higgsfield|\bfal\b|runway/i

export type Card = {
  key: string
  ids: string[]
  group: Group
  title: string
  action: string
  why: string
  snippets: { label?: string; value: string }[]
  links: { label: string; url: string }[]
  doIt: { label: string; request: string } | null
  canCheck: boolean
  project: string
  priority: Item['priority']
  state: Item['state']
  createdAt: number
  lastCheck?: Item['lastCheck']
}

/** What he has to do, in at most two sentences (a dot inside a link or file name doesn't end one). */
const twoSentences = (s: string) => (s.match(/^[\s\S]+?[.!?](?=\s|$)(?:\s+[\s\S]+?[.!?](?=\s|$))?/)?.[0] ?? s).trim()

/** A file or folder path: never something to copy or paste (the same test as bridge/hub/needline.mjs). */
const isFilePath = (v: string) => {
  v = v.trim()
  if (!v || /\s/.test(v) || /^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return false
  return (
    /^(~|\.{1,2})?\/\S+$/.test(v) ||
    /^[\w.@-]+(\/[\w.@<>{}-]+)+\/?$/.test(v) ||
    /^[\w.@-]+\.(md|mjs|cjs|js|ts|tsx|json|txt|py|html|css|sh|ya?ml|csv|pdf|toml)$/i.test(v)
  )
}

/** The legacy "why" every run-written need carried; it says nothing. */
const BOILERPLATE_WHY = /^JARVIS is building .* without you\.$/

const urlsIn = (text: string) => [...text.matchAll(/https?:\/\/[^\s)`'"<>]+/g)].map((m) => m[0].replace(/[.,;:!?]+$/, ''))

/** Things he has to paste: copy actions and `backticked` commands or values; never a file path, and a link gets an Open button instead. */
function snippetsOf(i: Item) {
  const out: { label?: string; value: string }[] = []
  const add = (value: string, label?: string) => {
    value = value.trim()
    if (value.length >= 3 && value.length <= 400 && !isFilePath(value) && !/^https?:\/\//.test(value) && !out.some((o) => o.value === value)) out.push({ label, value })
  }
  for (const a of i.actions ?? []) if (a.kind === 'copy') add(a.value, a.label)
  for (const m of (i.instructions ?? '').matchAll(/`([^`\n]+)`/g)) add(m[1])
  return out
}

/** Open buttons: the item's own, then any link written in what he has to do. */
function linksOf(i: Item) {
  const out: { label: string; url: string }[] = []
  const add = (label: string, url: string) => out.some((o) => o.url === url) || out.push({ label, url })
  for (const a of i.actions ?? []) if (a.kind === 'open') add(a.label, a.url)
  for (const url of urlsIn(i.instructions ?? '')) add(`Open ${new URL(url).host}`, url)
  return out
}

function cardOf(i: Item): Card {
  const ask = (i.actions ?? []).find((a) => a.kind === 'ask')
  return {
    key: i.id,
    ids: [i.id],
    group: groupOf(i),
    title: i.title,
    action: twoSentences(i.instructions || i.why || ''),
    why: i.why && !BOILERPLATE_WHY.test(i.why) && i.why !== i.instructions ? i.why : '',
    snippets: snippetsOf(i),
    links: linksOf(i),
    doIt: ask?.kind === 'ask' ? { label: ask.label, request: ask.value } : null,
    canCheck: (i.actions ?? []).some((a) => a.kind === 'check'),
    project: i.project,
    priority: i.priority,
    state: i.state,
    createdAt: i.createdAt,
    lastCheck: i.lastCheck,
  }
}

/** Higgsfield, fal and Runway each ask for a key; one card covers them, and Done clears all of them. */
function mergeVideoKeys(cards: Card[], items: Item[]): Card[] {
  const byId = new Map(items.map((i) => [i.id, i]))
  const keys = cards.filter((c) => c.group === 'keys' && VIDEO_KEY.test(`${c.title} ${byId.get(c.ids[0])?.why ?? ''}`))
  if (keys.length < 2) return cards
  const first = keys[0]
  const merged: Card = {
    ...first,
    key: `keys:${keys.map((k) => k.key).join('+')}`,
    ids: keys.flatMap((k) => k.ids),
    title: 'Add a video-generation key (Higgsfield, fal or Runway)',
    action: first.action,
    why: first.why,
    snippets: keys.flatMap((k) => k.snippets).filter((s, n, all) => all.findIndex((o) => o.value === s.value) === n),
    links: keys.flatMap((k) => k.links).filter((l, n, all) => all.findIndex((o) => o.url === l.url) === n),
    doIt: keys.find((k) => k.doIt)?.doIt ?? null,
    canCheck: keys.some((k) => k.canCheck),
    createdAt: Math.min(...keys.map((k) => k.createdAt)),
  }
  const drop = new Set(keys)
  const out: Card[] = []
  for (const c of cards) {
    if (c === first) out.push(merged)
    else if (!drop.has(c)) out.push(c)
  }
  return out
}

export function cardsOf(items: Item[]): Card[] {
  const cards = mergeVideoKeys(items.map(cardOf), items)
  const prio = { P1: 0, P2: 1, P3: 2 }
  return cards
    .map((c, n) => ({ c, n }))
    .sort((a, b) => GROUP[a.c.group].rank - GROUP[b.c.group].rank || prio[a.c.priority] - prio[b.c.priority] || a.n - b.n)
    .map((x) => x.c)
}

/** Plain text with `inline code` shown as code. */
function Prose({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`\n]+`)/g).map((p, n) => (p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <code key={n}>{p.slice(1, -1)}</code> : p))}
    </>
  )
}

export async function writeClipboard(text: string) {
  noteCopied(text)
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    // navigator.clipboard is missing off https/localhost (the tailnet name over http); fall back to a selection copy.
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) throw new Error('copy failed')
}

function CodeBlock({ value, label }: { value: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)
  const copy = async () => {
    try {
      await writeClipboard(value)
      setState('copied')
    } catch {
      setState('failed')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 1800)
  }
  return (
    <div className="nf-code">
      <div className="nf-code-bar">
        <span className="nf-code-label">{label ?? 'Paste this'}</span>
        <button type="button" className={`nf-copy ${state}`} onClick={copy} aria-label={`Copy ${label ?? 'text'}`}>
          {state === 'copied' ? (
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden>
              <rect x="9" y="9" width="11" height="11" rx="2.5" />
              <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
            </svg>
          )}
          <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Select it' : 'Copy'}</span>
        </button>
      </div>
      <pre tabIndex={0}>
        <code>{value}</code>
      </pre>
    </div>
  )
}

/** "Do it for me": the card's request goes to JARVIS as if Markus had said it. */
export function useDoIt() {
  const send = useStore((s) => s.controls.sendText)
  const offline = useStore((s) => s.phase) === 'offline'
  return {
    offline,
    doIt: (request: string) => {
      send(request)
      useHub.getState().say('Sent to JARVIS')
    },
  }
}

function NeedCard({ card, onAsk, asking, canSkip }: { card: Card; onAsk: (c: Card) => void; asking: boolean; canSkip: boolean }) {
  const [busy, setBusy] = useState(false)
  const say = useHub.getState().say
  const { offline, doIt } = useDoIt()
  const done = async () => {
    setBusy(true)
    try {
      for (const id of card.ids) await hubActions.doneItem(id)
      say('Marked done')
    } catch (err) {
      say((err as Error).message)
      setBusy(false)
    }
  }
  const check = async () => {
    setBusy(true)
    try {
      const r = (await hubActions.checkItem(card.ids[0])) as { result?: { detail?: string } }
      say(r?.result?.detail ?? 'Checked')
    } catch (err) {
      say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const skip = async () => {
    setBusy(true)
    try {
      await hubActions.skipItem(card.ids[0])
      say('Skipped')
    } catch (err) {
      say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <article className={`nf-card nf-${card.group}`} tabIndex={0} data-nf-card aria-label={card.title}>
      <div className="nf-meta">
        <span className="nf-tag">
          {card.project}
          {card.state !== 'open' && ` · ${card.state.replace('_', ' ')}`}
        </span>
      </div>
      <h3 className="nf-title">{card.title}</h3>
      {card.action && card.action !== card.title && (
        <p className="nf-action">
          <Prose text={card.action} />
        </p>
      )}
      {card.why && <p className="nf-why">{card.why}</p>}
      {card.snippets.map((s) => (
        <CodeBlock key={s.value} value={s.value} label={s.label} />
      ))}
      {card.lastCheck && (
        <p className={`nf-check ${card.lastCheck.ok ? 'ok' : ''}`}>
          Checked {ago(card.lastCheck.at)}: {card.lastCheck.detail}
        </p>
      )}
      <div className="nf-buttons">
        <button type="button" className="nf-done" disabled={busy} onClick={done}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          Done
        </button>
        {canSkip && (
          <button type="button" className="nf-btn" disabled={busy} onClick={skip}>
            Skip
          </button>
        )}
        {card.doIt && (
          <button type="button" className="nf-btn nf-doit" disabled={busy || offline} onClick={() => doIt(card.doIt!.request)} title={offline ? 'Start JARVIS first' : undefined}>
            {card.doIt.label}
          </button>
        )}
        {card.links.map((l) => (
          <a key={l.url} className="nf-btn" href={bridgeLink(l.url)} target="_blank" rel="noreferrer">
            {l.label} ↗
          </a>
        ))}
        {card.canCheck && (
          <button type="button" className="nf-btn" disabled={busy} onClick={check}>
            Check now
          </button>
        )}
        <button type="button" className={`nf-btn nf-ask ${asking ? 'on' : ''}`} onClick={() => onAsk(card)} aria-pressed={asking}>
          Ask JARVIS
        </button>
      </div>
    </article>
  )
}

function Composer({ about, clear, inputRef }: { about: Card | null; clear: () => void; inputRef: RefObject<HTMLInputElement | null> }) {
  const [text, setText] = useState('')
  const phase = useStore((s) => s.phase)
  const send = useStore((s) => s.controls.sendText)
  const offline = phase === 'offline'
  const submit = () => {
    const t = text.trim()
    if (!t || offline) return
    send(about ? `About the need "${about.title}": ${t}` : t)
    useHub.getState().say('Sent to JARVIS')
    setText('')
    clear()
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (about) clear()
      else e.currentTarget.blur()
    }
  }
  return (
    <form
      className="nf-composer"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {about && (
        <button type="button" className="nf-about" onClick={clear} title="Stop replying about this" aria-label={`Replying about ${about.title}. Remove`}>
          <span>About: {about.title}</span>
          <span aria-hidden>×</span>
        </button>
      )}
      <div className="nf-pill">
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder={offline ? 'Start JARVIS first' : about ? 'Reply about this need…' : 'Ask JARVIS about your needs…'}
          disabled={offline}
          aria-label="Ask JARVIS"
          enterKeyHint="send"
        />
        <button type="submit" className="nf-send" disabled={!text.trim() || offline} aria-label="Send">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" />
          </svg>
        </button>
      </div>
    </form>
  )
}

/** What is held back, in a few words: calls until testing is finished, keys and payments until a run is blocked on them. */
export function heldNote(held: { calls: number; keys: number }): string {
  const parts = [
    held.calls ? `${held.calls} ${held.calls === 1 ? 'call' : 'calls'} held until testing is finished` : '',
    held.keys ? `${held.keys} ${held.keys === 1 ? 'key or payment' : 'keys or payments'} held until a run needs ${held.keys === 1 ? 'it' : 'them'}` : '',
  ].filter(Boolean)
  return parts.join(' · ')
}

/** The one next step, from the bridge's ranking (needsfocus.mjs). Null when nothing is waiting. */
export function useNextCard(): { card: Card | null; waiting: number; held: { calls: number; keys: number }; testingFinished: boolean } {
  const items = useHub((x) => x.state?.items)
  const need = useHub((x) => x.state?.need)
  const item = need?.id ? items?.[need.id] : undefined
  const card = useMemo(() => (item ? cardsOf([item])[0] : null), [item])
  return { card, waiting: need?.waiting ?? 0, held: need?.held ?? { calls: 0, keys: 0 }, testingFinished: need?.testingFinished ?? false }
}

/** Calls to businesses stay hidden until he says testing is finished; this is that word, and taking it back. */
export function TestingToggle({ finished, className }: { finished: boolean; className: string }) {
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try {
      await hubActions.testingFinished(!finished)
    } catch (err) {
      useHub.getState().say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" className={className} disabled={busy} onClick={toggle}>
      {finished ? 'Hide calls again' : 'Testing is finished'}
    </button>
  )
}

/** Needs Markus, one step at a time: the single next step, with Done and Skip. */
export function NeedsFeed({ footer, className = '' }: { footer?: ReactNode; className?: string }) {
  const { card, waiting, held, testingFinished } = useNextCard()
  const [about, setAbout] = useState<Card | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const ask = (c: Card) => {
    setAbout((cur) => (cur?.key === c.key ? null : c))
    input.current?.focus()
  }
  const note = heldNote(held)
  return (
    <section className={`nf ${className}`} aria-label="Needs Markus">
      <div className="nf-feed">
        {!card && (
          <div className="nf-card nf-empty">
            <h3 className="nf-title">Nothing needs you right now</h3>
            <p className="nf-action">When JARVIS gets stuck on something only you can do, it shows up here.</p>
          </div>
        )}
        {card && (
          <>
            <p className="nf-count">{waiting === 1 ? 'Your next step' : `Your next step · ${waiting} waiting`}</p>
            <NeedCard key={card.key} card={card} onAsk={ask} asking={about?.key === card.key} canSkip={waiting > 1} />
          </>
        )}
        {(note || testingFinished) && (
          <p className="nf-held">
            {note || 'Calls are showing, last.'}{' '}
            <TestingToggle finished={testingFinished} className="nf-btn" />
          </p>
        )}
        {footer}
      </div>
      <Composer about={about} clear={() => setAbout(null)} inputRef={input} />
    </section>
  )
}
