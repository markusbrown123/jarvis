import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { useStation } from './stationStore'

/**
 * Wispr Flow mode. Markus dictates with Wispr Flow, which copies text and
 * pastes it; when "Hey Jarvis" doesn't catch, this takes the text instead.
 * While it is on, a paste (⌘V) or text newly copied to the clipboard is sent
 * to JARVIS at once, the way "Send now" does it: his voice is cut, the
 * message goes as a normal typed turn, so it is logged and remembered.
 */

const COMPOSER = '.tc-composer textarea'
const POLL_MS = 900
const SAME_WINDOW_MS = 8000

const editable = (el: EventTarget | null): boolean => {
  const e = el as HTMLElement | null
  return Boolean(e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable))
}

async function readClipboard(): Promise<string | null> {
  try {
    return (await navigator.clipboard.readText()).trim()
  } catch {
    return null
  }
}

/** The "Wispr Flow" button for the top bar, and the "listening" note beside it. */
export function WisprFlow() {
  const [on, setOn] = useState(false)
  const [pasteOnly, setPasteOnly] = useState(false)
  const last = useRef({ text: '', at: 0 })
  const seen = useRef<string | null>(null)

  useEffect(() => {
    if (!on) return
    let alive = true

    const deliver = (raw: string) => {
      const text = raw.trim()
      const now = Date.now()
      if (!text) return
      // A copy and the paste that follows it are one message.
      if (text === last.current.text && now - last.current.at < SAME_WINDOW_MS) return
      if (useStore.getState().phase === 'offline') return
      last.current = { text, at: now }
      seen.current = text
      useStore.getState().controls.sendNow(text)
    }

    const onPaste = (e: ClipboardEvent) => {
      const area = document.querySelector(COMPOSER)
      if (editable(e.target) && e.target !== area) return
      const text = e.clipboardData?.getData('text/plain') ?? ''
      if (!text.trim()) return
      e.preventDefault()
      deliver(text)
    }

    const check = async () => {
      if (!document.hasFocus() || document.visibilityState !== 'visible') return
      const text = await readClipboard()
      if (!alive) return
      if (text === null) {
        setPasteOnly(true)
        return
      }
      setPasteOnly(false)
      if (text && text !== seen.current) deliver(text)
      seen.current = text
    }

    void readClipboard().then((text) => {
      if (alive) seen.current = text
    })
    document.addEventListener('paste', onPaste)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(() => void check(), POLL_MS)
    return () => {
      alive = false
      document.removeEventListener('paste', onPaste)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
      window.clearInterval(timer)
    }
  }, [on])

  const toggle = () => {
    if (on) {
      setOn(false)
      return
    }
    setPasteOnly(false)
    const st = useStation.getState()
    if (st.mode !== 'talk') st.setMode('talk')
    st.setDesk({ tab: 'talk' })
    setOn(true)
    window.setTimeout(() => document.querySelector<HTMLTextAreaElement>(COMPOSER)?.focus(), 80)
  }

  return (
    <>
      <button className={`st-wispr${on ? ' on' : ''}`} onClick={toggle} aria-pressed={on} title={on ? 'Wispr Flow is on — click to turn it off' : 'Wispr Flow: send what you paste or copy straight to JARVIS, no wake word'}>
        Wispr Flow
      </button>
      {on && (
        <span className="st-wispr-live" role="status" title={pasteOnly ? 'The browser blocked reading the clipboard — paste with ⌘V' : 'A paste or a copy is sent at once'}>
          <i />
          Wispr Flow listening{pasteOnly ? ' · paste only' : ''}
        </span>
      )}
    </>
  )
}
