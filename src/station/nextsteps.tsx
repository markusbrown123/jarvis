import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { hubActions, useHub } from '../hub/client'
import { ago } from '../hub/format'
import { bridgeLink } from '../config'
import { GROUP, TestingToggle, cardsOf, heldNote, useDoIt, useNextCard, writeClipboard, type Card } from '../dash/NeedsFeed'
import { useStore } from '../store'
import { Inline } from './talkchat'
import { typing } from './shared'

/**
 * The next steps, as a numbered list of cards in the bridge's order (the same
 * queue `hub_overview` counts). A step with a command shows it in a Terminal
 * block with Copy; a decision shows its choices as buttons, the recommended
 * one first, the way Claude asks a question. Done, Skip and the rest act at once.
 */

type Choice = { label: string; hint: string; run: () => Promise<unknown>; said: string }

function useStep(card: Card, canSkip: boolean) {
  const [busy, setBusy] = useState(false)
  const say = useHub.getState().say
  const { offline, doIt } = useDoIt()
  const sendText = useStore((s) => s.controls.sendText)
  const attempt = async (run: () => Promise<unknown>, said: string) => {
    setBusy(true)
    try {
      await run()
      if (said) say(said)
    } catch (err) {
      say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const choices = useMemo(() => {
    const out: Choice[] = []
    if (card.doIt && !offline) out.push({ label: card.doIt.label, hint: 'JARVIS starts it for you', run: async () => doIt(card.doIt!.request), said: '' })
    out.push({ label: 'Done', hint: 'It is handled; clear it from the list', run: async () => { for (const id of card.ids) await hubActions.doneItem(id) }, said: 'Marked done' })
    out.push({ label: 'Later', hint: 'Hold it for four hours', run: async () => { for (const id of card.ids) await hubActions.snoozeItem(id) }, said: 'Held for four hours' })
    if (canSkip) out.push({ label: 'Skip', hint: 'Move on to the next step', run: () => hubActions.skipItem(card.ids[0]), said: 'Skipped' })
    return out
  }, [card, canSkip, offline, doIt])
  const check = () =>
    attempt(async () => {
      const r = (await hubActions.checkItem(card.ids[0])) as { result?: { detail?: string } }
      say(r?.result?.detail ?? 'Checked')
    }, '')
  const other = (text: string) => sendText(`About "${card.title}": ${text}`)
  return { busy, offline, doIt, choices, attempt, check, other }
}

function Command({ value }: { value: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await writeClipboard(value)
      setState('copied')
    } catch {
      setState('failed')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 2000)
  }
  return (
    <div className="ns-cmd">
      <div className="ns-cmd-bar">
        <span>Terminal</span>
        <button type="button" className={`ns-copy ${state}`} onClick={copy} aria-label="Copy command">
          <svg viewBox="0 0 24 24" aria-hidden>
            {state === 'copied' ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" /></>}
          </svg>
          <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Select it' : 'Copy'}</span>
        </button>
      </div>
      <pre tabIndex={0}>
        <code>{value}</code>
      </pre>
    </div>
  )
}

function Other({ busy, onSend }: { busy: boolean; onSend: (t: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form
      className="ns-other"
      onSubmit={(e) => {
        e.preventDefault()
        const t = text.trim()
        if (!t) return
        onSend(t)
        setText('')
      }}
    >
      <input
        value={text}
        disabled={busy}
        onChange={(e) => {
          typing.at = performance.now()
          setText(e.target.value)
        }}
        placeholder="Something else…"
        aria-label="Tell JARVIS something else about this step"
        spellCheck={false}
        enterKeyHint="send"
      />
      <button type="submit" className="ns-btn" disabled={busy || !text.trim()}>
        Send
      </button>
    </form>
  )
}

function Step({ card, n, top, canSkip }: { card: Card; n: number; top: boolean; canSkip: boolean }) {
  const { busy, offline, doIt, choices, attempt, check, other } = useStep(card, canSkip)
  const isCommand = card.snippets.length > 0
  const meta = [card.project, GROUP[card.group].label, card.state !== 'open' ? card.state.replace('_', ' ') : ''].filter(Boolean).join(' · ')
  const extras: ReactNode = (
    <>
      {card.links.map((l) => (
        <a key={l.url} className="ns-btn" href={bridgeLink(l.url)} target="_blank" rel="noreferrer">
          {l.label} ↗
        </a>
      ))}
      {card.canCheck && (
        <button type="button" className="ns-btn" disabled={busy} onClick={check}>
          Check now
        </button>
      )}
    </>
  )
  return (
    <article className={`ns-card${top ? ' top' : ''}`} aria-label={card.title}>
      <header className="ns-head">
        <span className="ns-n" aria-hidden>
          {n}
        </span>
        <div className="ns-label">
          <h3 title={card.title}>{card.title}</h3>
          <p>{meta}</p>
        </div>
      </header>
      {card.action && card.action !== card.title && (
        <p className="ns-text">
          <Inline text={card.action} />
        </p>
      )}
      {card.why && <p className="ns-why">{card.why}</p>}
      {card.snippets.map((s) => (
        <Command key={s.value} value={s.value} />
      ))}
      {card.lastCheck && (
        <p className={`ns-why${card.lastCheck.ok ? ' ok' : ''}`}>
          Checked {ago(card.lastCheck.at)}: {card.lastCheck.detail}
        </p>
      )}
      {isCommand ? (
        <div className="ns-actions">
          {card.doIt && (
            <button type="button" className="ns-btn" disabled={busy || offline} onClick={() => attempt(async () => doIt(card.doIt!.request), '')} title={offline ? 'Start JARVIS first' : undefined}>
              {card.doIt.label}
            </button>
          )}
          {choices
            .filter((c) => c.label === 'Done' || c.label === 'Skip')
            .map((c) => (
              <button key={c.label} type="button" className={`ns-btn${c.label === 'Done' ? ' primary' : ''}`} disabled={busy} onClick={() => attempt(c.run, c.said)}>
                {c.label}
              </button>
            ))}
          {extras}
        </div>
      ) : (
        <>
          <div className="ns-options" role="group" aria-label={card.title}>
            {choices.map((c, i) => (
              <button key={c.label} type="button" className="ns-opt" disabled={busy} onClick={() => attempt(c.run, c.said)}>
                <span>
                  {c.label}
                  {i === 0 && <em> Recommended</em>}
                </span>
                <small>{c.hint}</small>
              </button>
            ))}
          </div>
          {(card.links.length > 0 || card.canCheck) && <div className="ns-actions">{extras}</div>}
          <Other busy={busy} onSend={other} />
        </>
      )}
    </article>
  )
}

export function NextSteps() {
  const items = useHub((s) => s.state?.items)
  const need = useHub((s) => s.state?.need)
  const { held, testingFinished } = useNextCard()
  const cards = useMemo(() => (need?.queue ?? []).flatMap((id) => (items?.[id] ? cardsOf([items[id]]) : [])), [items, need?.queue])
  const note = heldNote(held)
  if (!cards.length && !note && !testingFinished) return null
  return (
    <div className="ns" data-next-steps>
      {cards.length ? (
        <ol className="ns-list">
          {cards.map((c, i) => (
            <li key={c.key}>
              <Step card={c} n={i + 1} top={c.key === need?.id} canSkip={cards.length > 1} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="ns-empty">Nothing else needs you right now.</p>
      )}
      {(note || testingFinished) && (
        <p className="ns-note">
          {note || 'Calls are showing, last.'} <TestingToggle finished={testingFinished} className="ns-btn" />
        </p>
      )}
    </div>
  )
}
