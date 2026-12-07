import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { writeClipboard } from '../dash/NeedsFeed'
import './copycard.css'

const COPIED_MS = 2000

const SHELL = new Set(['bash', 'sh', 'zsh', 'shell', 'console', 'terminal', 'cmd', 'command', 'powershell'])

/** The header label for a fence's language tag: `prompt` and the shell family get their own words. */
export function copyLabel(lang: string): string {
  const l = lang.toLowerCase()
  if (l === 'prompt') return 'Prompt'
  if (SHELL.has(l)) return 'Command'
  return l || 'Code'
}

function ShellLine({ line }: { line: string }) {
  if (/^\s*#/.test(line)) return <span className="cc-note">{line}</span>
  const m = /^(\s*)(\S+)(.*)$/.exec(line)
  if (!m) return <>{line}</>
  return (
    <>
      {m[1]}
      <span className="cc-cmd">{m[2]}</span>
      <span className="cc-arg">{m[3]}</span>
    </>
  )
}

/** A titled card holding text to paste elsewhere: wrapping body with its own scroll, and a Copy button that copies the exact text. */
export function CopyCard({ text, label, shell }: { text: string; label: string; shell?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await writeClipboard(text)
      setState('copied')
    } catch {
      setState('failed')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), COPIED_MS)
  }
  const lines = text.split('\n')
  return (
    <div className="cc">
      <div className="cc-head">
        <span className="cc-label">{label}</span>
        <button type="button" className={`cc-copy ${state}`} onClick={copy} aria-label={state === 'copied' ? 'Copied' : `Copy ${label}`}>
          <svg viewBox="0 0 24 24" aria-hidden>
            {state === 'copied' ? (
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            ) : (
              <>
                <rect x="9" y="9" width="11" height="11" rx="2.5" />
                <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
              </>
            )}
          </svg>
          <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Select it' : 'Copy'}</span>
        </button>
      </div>
      <pre className="cc-body" tabIndex={0}>
        <code>
          {shell
            ? lines.map((l, n) => (
                <span key={n}>
                  <ShellLine line={l} />
                  {n < lines.length - 1 ? '\n' : ''}
                </span>
              ))
            : text}
        </code>
      </pre>
    </div>
  )
}

/** The text of a sanitised `.hud-copy` element, with line breaks kept as they were written. */
function rawText(el: HTMLElement): string {
  const copy = el.cloneNode(true) as HTMLElement
  copy.querySelectorAll('br').forEach((br) => br.replaceWith('\n'))
  copy.querySelectorAll('p, li, tr').forEach((b) => b.append('\n'))
  return (copy.textContent ?? '').replace(/^\n+|\s+$/g, '')
}

type Slot = { el: HTMLElement; text: string; title: string }

/**
 * Turns every `.hud-copy` the sanitiser let through into a CopyCard. The markup
 * stays inert (no handlers survive sanitising); the card is mounted by React
 * into the placeholder, so its click handler is React's, not the model's.
 */
export function useCopyCards(root: RefObject<HTMLElement | null>, html: string): ReactNode {
  const [slots, setSlots] = useState<Slot[]>([])
  const seen = useRef(new WeakMap<HTMLElement, { text: string; title: string }>())
  useEffect(() => {
    const found: Slot[] = []
    root.current?.querySelectorAll<HTMLElement>('.hud-copy').forEach((el) => {
      let info = seen.current.get(el)
      if (!info) {
        info = { text: rawText(el), title: (el.getAttribute('data-title') ?? '').trim() }
        seen.current.set(el, info)
        el.textContent = ''
      }
      if (info.text) found.push({ el, ...info })
    })
    setSlots(found)
  }, [root, html])
  return slots.map((s, n) => createPortal(<CopyCard text={s.text} label={s.title || 'Copy'} />, s.el, `cc${n}`))
}
