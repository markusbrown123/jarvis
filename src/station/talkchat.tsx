import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { hubActions, useHub } from '../hub/client'
import { ago } from '../hub/format'
import { bridgeLink } from '../config'
import { TestingToggle, cardsOf, heldNote, useDoIt, useNextCard, writeClipboard, type Card } from '../dash/NeedsFeed'
import { useStore, type SurveyQuestion } from '../store'
import { answerSurvey } from '../lib/brain'
import { typing } from './shared'
import './talkchat.css'

/* ------------------------------------------------------------ inline text */

const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|https?:\/\/[^\s)`<>]+)/g

/** **bold**, `code` and bare links; everything else is plain text. */
export function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(INLINE).map((p, n) => {
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={n}>{p.slice(2, -2)}</strong>
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={n}>{p.slice(1, -1)}</code>
        if (/^https?:\/\//.test(p)) {
          const url = p.replace(/[.,;:!?]+$/, '')
          return (
            <span key={n}>
              <a href={url} target="_blank" rel="noreferrer">
                {url}
              </a>
              {p.slice(url.length)}
            </span>
          )
        }
        return p
      })}
    </>
  )
}

/* ------------------------------------------------------------- code block */

const TIP_MS = 1800

function ShellLine({ line }: { line: string }) {
  if (/^\s*#/.test(line)) return <span className="tc-c-note">{line}</span>
  const m = /^(\s*)(\S+)(.*)$/.exec(line)
  if (!m) return <>{line}</>
  return (
    <>
      {m[1]}
      <span className="tc-c-cmd">{m[2]}</span>
      <span className="tc-c-arg">{m[3]}</span>
    </>
  )
}

/** A rounded code block with a real copy button; the tooltip flips from "Copy code" to "Copied". */
export function CopyCode({ value, label }: { value: string; label?: string }) {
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
    timer.current = window.setTimeout(() => setState('idle'), TIP_MS)
  }
  const lines = value.split('\n')
  return (
    <div className="tc-codewrap">
      {label && <div className="tc-codelabel">{label}</div>}
      <div className="tc-code">
        <pre tabIndex={0}>
          <code>
            {lines.map((l, n) => (
              <span key={n}>
                <ShellLine line={l} />
                {n < lines.length - 1 ? '\n' : ''}
              </span>
            ))}
          </code>
        </pre>
        <button type="button" className={`tc-copy ${state}`} onClick={copy} aria-label={state === 'copied' ? 'Copied' : 'Copy code'}>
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
          <span className="tc-tip" role="status">
            {state === 'copied' ? 'Copied' : state === 'failed' ? 'Select it' : 'Copy code'}
          </span>
        </button>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- markdown */

type ListItem = { text: string; code: string[] }
type Block = { t: 'p'; text: string } | { t: 'code'; text: string } | { t: 'list'; ordered: boolean; start: number; items: ListItem[] }

const FENCE = /^(\s*)```[\w-]*\s*$/
const NUMBERED = /^\s*(\d+)[.)]\s+(.*)$/
const BULLET = /^\s*[-*•]\s+(.*)$/

/** Paragraphs, numbered and bulleted lists, and fenced code (inside a list item too, as in the Claude app). */
export function parseChat(text: string): Block[] {
  const lines = text.replace(/\r/g, '').split('\n')
  const out: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) out.push({ t: 'p', text: para.join('\n') })
    para = []
  }
  const last = () => out[out.length - 1]
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fence = FENCE.exec(line)
    if (fence) {
      flush()
      const body: string[] = []
      for (i++; i < lines.length && !FENCE.test(lines[i]); i++) body.push(lines[i].startsWith(fence[1]) ? lines[i].slice(fence[1].length) : lines[i])
      const code = body.join('\n').replace(/\s+$/, '')
      const tail = last()
      if (tail?.t === 'list' && fence[1].length > 0) tail.items[tail.items.length - 1].code.push(code)
      else out.push({ t: 'code', text: code })
      continue
    }
    const num = NUMBERED.exec(line)
    const bul = num ? null : BULLET.exec(line)
    if (num || bul) {
      flush()
      const ordered = Boolean(num)
      const tail = last()
      const item = { text: (num ? num[2] : bul![1]).trim(), code: [] as string[] }
      if (tail?.t === 'list' && tail.ordered === ordered) tail.items.push(item)
      else out.push({ t: 'list', ordered, start: num ? Number(num[1]) : 1, items: [item] })
      continue
    }
    if (!line.trim()) {
      flush()
      continue
    }
    const tail = last()
    if (!para.length && tail?.t === 'list' && /^\s+\S/.test(line)) tail.items[tail.items.length - 1].text += ` ${line.trim()}`
    else para.push(line)
  }
  flush()
  return out
}

export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => parseChat(text), [text])
  return (
    <>
      {blocks.map((b, n) => {
        if (b.t === 'p')
          return (
            <p key={n}>
              {b.text.split('\n').map((l, k) => (
                <span key={k}>
                  {k > 0 && <br />}
                  <Inline text={l} />
                </span>
              ))}
            </p>
          )
        if (b.t === 'code') return <CopyCode key={n} value={b.text} />
        const List = b.ordered ? 'ol' : 'ul'
        return (
          <List key={n} start={b.ordered ? b.start : undefined}>
            {b.items.map((it, k) => (
              <li key={k}>
                <Inline text={it.text} />
                {it.code.map((c, j) => (
                  <CopyCode key={j} value={c} />
                ))}
              </li>
            ))}
          </List>
        )
      })}
    </>
  )
}

/* -------------------------------------------------------------- quiz card */

/**
 * One or more multiple-choice questions, a step at a time, in the way the
 * Claude and ChatGPT apps ask them: big option buttons (the recommended one
 * first, with its one-line description) and an Other box. A single-select
 * click answers at once; a multi-select needs Send. `onAnswer` gets every
 * answer, keyed by the question's text, after the last question.
 */
export function QuizCard({ questions, lead, busy, label, onAnswer }: { questions: SurveyQuestion[]; lead?: ReactNode; busy?: boolean; label: string; onAnswer: (answers: Record<string, string>) => void }) {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [picked, setPicked] = useState<string[]>([])
  const [other, setOther] = useState('')
  const q = questions[step]
  if (!q) return null
  const commit = (text: string) => {
    const next = { ...answers, [q.question]: text }
    setPicked([])
    setOther('')
    if (step + 1 < questions.length) {
      setAnswers(next)
      setStep(step + 1)
    } else onAnswer(next)
  }
  const toggle = (l: string) => setPicked((p) => (p.includes(l) ? p.filter((x) => x !== l) : [...p, l]))
  const typed = other.trim()
  const send = () => {
    if (q.multiSelect) {
      const all = [...picked, ...(typed ? [typed] : [])]
      if (all.length) commit(all.join(', '))
    } else if (typed) commit(typed)
  }
  return (
    <article className="tc-bubble tc-quiz" aria-label={label}>
      <div className="tc-quiz-meta">
        {q.header && <span className="tc-quiz-chip">{q.header}</span>}
        {questions.length > 1 && (
          <span>
            {step + 1} of {questions.length}
          </span>
        )}
      </div>
      {lead}
      <p className="tc-lead">
        <strong>
          <Inline text={q.question} />
        </strong>
      </p>
      <div className="tc-quiz-options" role="group" aria-label={q.question}>
        {q.options.map((o, n) => (
          <button
            key={o.label}
            type="button"
            className={`tc-opt${picked.includes(o.label) ? ' on' : ''}`}
            disabled={busy}
            aria-pressed={q.multiSelect ? picked.includes(o.label) : undefined}
            onClick={() => (q.multiSelect ? toggle(o.label) : commit(o.label))}
          >
            <span className="tc-opt-n">{n + 1}</span>
            <span className="tc-opt-text">
              <strong>{o.label}</strong>
              {o.description && <span>{o.description}</span>}
            </span>
          </button>
        ))}
      </div>
      <form
        className="tc-other"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <input
          value={other}
          disabled={busy}
          onChange={(e) => {
            typing.at = performance.now()
            setOther(e.target.value)
          }}
          placeholder="Other…"
          aria-label="Other answer"
          spellCheck={false}
          enterKeyHint="send"
        />
        <button type="submit" className="tc-btn" disabled={busy || (q.multiSelect ? !picked.length && !typed : !typed)}>
          {q.multiSelect ? 'Send' : 'Use this'}
        </button>
      </form>
    </article>
  )
}

/** The survey the agent is waiting on: the answer goes back to the tool call and into the chat as what he said. */
export function SurveyCards() {
  const survey = useStore((s) => s.surveys[0])
  if (!survey) return null
  const done = (answers: Record<string, string>) => {
    answerSurvey(survey.id, answers)
    const st = useStore.getState()
    st.dropSurvey(survey.id)
    const said = survey.questions.length === 1 ? answers[survey.questions[0].question] : survey.questions.map((q) => `${q.header || q.question}: ${answers[q.question]}`).join('\n')
    st.pushTurn({ id: `survey-${survey.id}`, role: 'user', text: said })
  }
  return <QuizCard key={survey.id} questions={survey.questions} label="A question from JARVIS" onAnswer={done} />
}

/* ------------------------------------------------------------- needs cards */

function NeedBubble({ card, canSkip }: { card: Card; canSkip: boolean }) {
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
    <article className={`tc-bubble tc-need tc-g-${card.group}`} aria-label={card.title}>
      <div className="tc-need-meta">
        <span>
          {card.project}
          {card.state !== 'open' && ` · ${card.state.replace('_', ' ')}`}
        </span>
      </div>
      <p className="tc-lead">
        <strong>{card.title}</strong>
      </p>
      {card.action && card.action !== card.title && (
        <p>
          <Inline text={card.action} />
        </p>
      )}
      {card.why && <p className="tc-check">{card.why}</p>}
      {card.snippets.map((s) => (
        <CopyCode key={s.value} value={s.value} label={s.label} />
      ))}
      {card.lastCheck && (
        <p className={`tc-check ${card.lastCheck.ok ? 'ok' : ''}`}>
          Checked {ago(card.lastCheck.at)}: {card.lastCheck.detail}
        </p>
      )}
      <div className="tc-need-buttons">
        <button type="button" className="tc-done" disabled={busy} onClick={done}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          Done
        </button>
        {canSkip && (
          <button type="button" className="tc-btn" disabled={busy} onClick={skip}>
            Skip
          </button>
        )}
        {card.doIt && (
          <button type="button" className="tc-btn" disabled={busy || offline} onClick={() => doIt(card.doIt!.request)} title={offline ? 'Start JARVIS first' : undefined}>
            {card.doIt.label}
          </button>
        )}
        {card.links.map((l) => (
          <a key={l.url} className="tc-btn" href={bridgeLink(l.url)} target="_blank" rel="noreferrer">
            {l.label} ↗
          </a>
        ))}
        {card.canCheck && (
          <button type="button" className="tc-btn" disabled={busy} onClick={check}>
            Check now
          </button>
        )}
      </div>
    </article>
  )
}

/** A decision or key the list is waiting on, as a quiz card: its options are what the buttons did before (start it, Done, snooze, Skip), and Other is a message to JARVIS about it. */
function NeedQuiz({ card, canSkip }: { card: Card; canSkip: boolean }) {
  const [busy, setBusy] = useState(false)
  const say = useHub.getState().say
  const { offline, doIt } = useDoIt()
  const sendText = useStore((s) => s.controls.sendText)
  const options = useMemo(() => {
    const out: { label: string; description: string; run: () => Promise<unknown> }[] = []
    if (card.doIt && !offline) out.push({ label: card.doIt.label, description: 'JARVIS starts it for you', run: async () => doIt(card.doIt!.request) })
    out.push({ label: 'Done', description: 'It is handled; clear it from the list', run: async () => { for (const id of card.ids) await hubActions.doneItem(id) } })
    out.push({ label: 'Later', description: 'Hold it for four hours', run: async () => { for (const id of card.ids) await hubActions.snoozeItem(id) } })
    if (canSkip) out.push({ label: 'Skip', description: 'Move on to the next step', run: () => hubActions.skipItem(card.ids[0]) })
    return out.slice(0, 4)
  }, [card, canSkip, offline, doIt])
  const question: SurveyQuestion = { question: card.title, header: card.project, multiSelect: false, options: options.map(({ label, description }) => ({ label, description })) }
  const answer = async (answers: Record<string, string>) => {
    const text = answers[card.title]
    const pick = options.find((o) => o.label === text)
    if (!pick) {
      sendText(`About "${card.title}": ${text}`)
      return
    }
    setBusy(true)
    try {
      await pick.run()
      say(pick.label === 'Done' ? 'Marked done' : pick.label)
    } catch (err) {
      say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const lead = (
    <>
      {card.action && card.action !== card.title && (
        <p>
          <Inline text={card.action} />
        </p>
      )}
      {card.why && <p className="tc-check">{card.why}</p>}
      {card.snippets.map((s) => (
        <CopyCode key={s.value} value={s.value} label={s.label} />
      ))}
      {card.lastCheck && (
        <p className={`tc-check ${card.lastCheck.ok ? 'ok' : ''}`}>
          Checked {ago(card.lastCheck.at)}: {card.lastCheck.detail}
        </p>
      )}
      {card.links.length > 0 && (
        <div className="tc-need-buttons">
          {card.links.map((l) => (
            <a key={l.url} className="tc-btn" href={bridgeLink(l.url)} target="_blank" rel="noreferrer">
              {l.label} ↗
            </a>
          ))}
        </div>
      )}
    </>
  )
  return (
    <div className={`tc-need tc-g-${card.group}`}>
      <QuizCard key={card.key} questions={[question]} lead={lead} busy={busy} label={card.title} onAnswer={answer} />
    </div>
  )
}

const NEED_SECTIONS = [
  { id: 'terminal', label: 'Terminal commands' },
  { id: 'decisions', label: 'Decisions and approvals' },
  { id: 'keys', label: 'Keys' },
] as const

const sectionOf = (c: Card): (typeof NEED_SECTIONS)[number]['id'] => (c.group === 'keys' ? 'keys' : c.snippets.length ? 'terminal' : 'decisions')

/** Every open step as a scrollable list in the bridge's order, the top one highlighted, grouped by what it takes; each with Done and Skip. */
export function NeedsMessages() {
  const items = useHub((s) => s.state?.items)
  const need = useHub((s) => s.state?.need)
  const { held, testingFinished } = useNextCard()
  const cards = useMemo(() => (need?.queue ?? []).flatMap((id) => (items?.[id] ? cardsOf([items[id]]) : [])), [items, need?.queue])
  const note = heldNote(held)
  if (!cards.length && !note && !testingFinished) return null
  const top = need?.id
  return (
    <div className="tc-needs tc-needs-list" data-tc-needs>
      {cards.length ? (
        NEED_SECTIONS.map((sec) => {
          const rows = cards.filter((c) => sectionOf(c) === sec.id)
          if (!rows.length) return null
          return (
            <section key={sec.id} className="tc-needs-sec" aria-label={sec.label}>
              <h4 className="tc-needs-h">
                {sec.label} <span>{rows.length}</span>
              </h4>
              {rows.map((c) => (
                <div key={c.key} className={c.key === top ? 'tc-need-top' : undefined}>
                  {sec.id === 'terminal' ? <NeedBubble card={c} canSkip={cards.length > 1} /> : <NeedQuiz card={c} canSkip={cards.length > 1} />}
                </div>
              ))}
            </section>
          )
        })
      ) : (
        <div className="tc-bubble">
          <p>Nothing else needs you right now.</p>
        </div>
      )}
      {(note || testingFinished) && (
        <p className="tc-needs-note">
          {note || 'Calls are showing, last.'} <TestingToggle finished={testingFinished} className="tc-btn" />
        </p>
      )}
    </div>
  )
}

/** Whether a JARVIS turn is where the needs list belongs: it read the list, or talked about it. */
export const mentionsNeeds = (t: { text: string; tools?: string[] }) =>
  (t.tools ?? []).some((x) => /hub_overview|needs_done/.test(x)) || /\bneeds? (you|markus)\b|\bwaiting on you\b|\bneeds you\b/i.test(t.text)

/* --------------------------------------------------------------- composer */

export function Composer({ onSend, offline }: { onSend: (t: string) => void; offline: boolean }): ReactNode {
  const [text, setText] = useState('')
  const muted = useStore((s) => !s.micArmed)
  const area = useRef<HTMLTextAreaElement>(null)
  const submit = () => {
    const t = text.trim()
    if (!t || offline) return
    onSend(t)
    setText('')
  }
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`
  }, [text])
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }
  return (
    <form
      className="tc-composer"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {muted && !offline && (
        <div className="tc-muted" role="status">
          Microphone muted — not listening. Type below, or press M to unmute.
        </div>
      )}
      <div className="tc-pill">
        <textarea
          ref={area}
          rows={1}
          value={text}
          onChange={(e) => {
            typing.at = performance.now()
            setText(e.target.value)
          }}
          onKeyDown={onKey}
          placeholder={offline ? 'Start JARVIS first' : 'Message JARVIS'}
          aria-label="Message JARVIS"
          spellCheck={false}
          disabled={offline}
          enterKeyHint="send"
        />
        <button type="submit" className="tc-send" disabled={!text.trim() || offline} aria-label="Send">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" />
          </svg>
        </button>
      </div>
    </form>
  )
}
