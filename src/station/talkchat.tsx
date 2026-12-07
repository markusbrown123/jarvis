import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useDoIt, useNextCard, writeClipboard } from '../dash/NeedsFeed'
import { hubActions, useHub } from '../hub/client'
import { useStore, type SurveyQuestion } from '../store'
import { answerSurvey } from '../lib/brain'
import { loadDraft, saveDraft } from '../lib/chatmemory'
import { typing } from './shared'
import { useStation } from './stationStore'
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
      <div className={`tc-quiz-options${q.multiSelect ? ' multi' : ''}${picked.length ? ' picked' : ''}`} role="group" aria-label={q.question}>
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

/* -------------------------------------------------------------- needs card */

/**
 * The top Needs step as a card in the conversation (opened by the Needs
 * buttons, closed by its ×): Done and Skip, any one-click choices the step
 * carries, and a line to reply about it. It follows the hub live, so Done or
 * Skip brings the next step in place; with nothing waiting it says so.
 */
export function NeedsCard() {
  const open = useStation((s) => s.needsOpen)
  const close = useStation((s) => s.closeNeeds)
  const { card, waiting } = useNextCard()
  const choices = useHub((x) => (x.state?.need?.id ? x.state.items[x.state.need.id]?.actions : undefined))
  const send = useStore((s) => s.controls.sendText)
  const { offline, doIt } = useDoIt()
  const [busy, setBusy] = useState(false)
  const [reply, setReply] = useState('')
  if (!open) return null
  const say = useHub.getState().say
  const run = async (act: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try {
      await act()
      say(ok)
    } catch (err) {
      say((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const asks = (choices ?? []).filter((a) => a.kind === 'ask')
  const submit = () => {
    const t = reply.trim()
    if (!t || offline || !card) return
    send(`About the need "${card.title}": ${t}`)
    useHub.getState().say('Sent to JARVIS')
    setReply('')
  }
  return (
    <article className="tc-bubble tc-quiz tc-need" aria-label={card ? 'Needs Markus' : 'Nothing needs you'}>
      <div className="tc-quiz-meta">
        <span className="tc-quiz-chip">{card ? 'Needs you' : 'All clear'}</span>
        {card && waiting > 1 && <span>{waiting} waiting</span>}
        <button type="button" className="tc-need-x" onClick={close} aria-label="Close">
          ×
        </button>
      </div>
      {!card ? (
        <p className="tc-lead">
          <strong>Nothing needs you</strong>
        </p>
      ) : (
        <>
          <p className="tc-lead">
            <strong>{card.title}</strong>
          </p>
          {card.action && card.action !== card.title && (
            <p className="tc-need-detail" title={card.action}>
              <Inline text={card.action} />
            </p>
          )}
          {asks.length > 0 && (
            <div className="tc-quiz-options" role="group" aria-label="Choices">
              {asks.map((a) => (
                <button key={a.label} type="button" className="tc-opt" disabled={busy || offline} onClick={() => doIt(a.value)}>
                  <span className="tc-opt-text">
                    <strong>{a.label}</strong>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="tc-need-buttons">
            <button type="button" className="tc-btn tc-need-done" disabled={busy} onClick={() => run(async () => { for (const id of card.ids) await hubActions.doneItem(id) }, 'Marked done')}>
              Done
            </button>
            <button type="button" className="tc-btn" disabled={busy || waiting < 2} title={waiting < 2 ? 'This is the only step waiting' : undefined} onClick={() => run(() => hubActions.skipItem(card.ids[0]), 'Skipped')}>
              Skip
            </button>
          </div>
          <form
            className="tc-other"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <input
              value={reply}
              disabled={offline}
              onChange={(e) => {
                typing.at = performance.now()
                setReply(e.target.value)
              }}
              placeholder={offline ? 'Start JARVIS first' : 'Reply about this…'}
              aria-label="Reply about this step"
              spellCheck={false}
              enterKeyHint="send"
            />
            <button type="submit" className="tc-btn" disabled={offline || !reply.trim()}>
              Send
            </button>
          </form>
        </>
      )}
    </article>
  )
}

/* --------------------------------------------------------------- composer */

const editable = (el: EventTarget | null): boolean => {
  const e = el as HTMLElement | null
  return Boolean(e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable || e.closest?.('dialog, [role="dialog"]')))
}

export function Composer({ onSend, onSendNow, offline }: { onSend: (t: string) => void; onSendNow: (t: string) => void; offline: boolean }): ReactNode {
  const [text, setText] = useState(loadDraft)
  const muted = useStore((s) => !s.micArmed)
  const wispr = useStore((s) => s.wispr)
  const speaking = useStore((s) => s.phase === 'speaking')
  const area = useRef<HTMLTextAreaElement>(null)
  const submit = () => {
    const t = text.trim()
    if (!t || offline) return
    onSend(t)
    setText('')
  }
  const sendNow = () => {
    const t = text.trim()
    if (!t || offline || !speaking) return
    onSendNow(t)
    setText('')
  }
  const restored = useRef(text)
  useEffect(() => {
    if (text !== restored.current) saveDraft(text)
    restored.current = text
  }, [text])
  const caretToEnd = useRef(false)
  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`
    if (caretToEnd.current) {
      caretToEnd.current = false
      el.setSelectionRange(text.length, text.length)
    }
  }, [text])
  // Typing or pasting with no text box focused lands in this one, so a dictation tool (Wispr Flow) works without a click.
  // It only fills the box: nothing is sent, unmuted or interrupted, and other inputs, chords and Space (push to talk) are left alone.
  useEffect(() => {
    if (offline) return
    const claim = (add: string) => {
      area.current?.focus()
      caretToEnd.current = true
      setText((t) => t + add)
    }
    const free = (e: Event) => !e.defaultPrevented && !editable(e.target) && !document.pointerLockElement && !useStation.getState().screen && useStation.getState().mode !== 'walk'
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1 || e.key === ' ' || !free(e)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      typing.at = performance.now()
      claim(e.key)
    }
    const onPaste = (e: ClipboardEvent) => {
      if (useStore.getState().wispr || !free(e)) return
      const pasted = e.clipboardData?.getData('text/plain') ?? ''
      if (!pasted) return
      e.preventDefault()
      typing.at = performance.now()
      claim(pasted)
    }
    window.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('paste', onPaste)
    }
  }, [offline])
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (speaking) sendNow()
      else submit()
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
          {wispr
            ? 'Wispr Flow mode — microphone off. Paste text to talk; turn Wispr Flow off to listen again.'
            : 'Microphone muted — not listening. Type below, or press M to unmute.'}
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
        <div className="tc-actions">
          <button type="button" className="tc-sendnow" disabled={!text.trim() || offline || !speaking} onClick={sendNow} title="Stop his voice and send this now">
            Send now
          </button>
          <button type="submit" className="tc-send" disabled={!text.trim() || offline} aria-label="Send">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" />
            </svg>
          </button>
        </div>
      </div>
    </form>
  )
}
