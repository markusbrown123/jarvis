import { useEffect, useRef } from 'react'
import { useHub } from '../hub/client'
import { isCardText } from '../lib/sendguard'
import { useStore } from '../store'
import { useStation } from './stationStore'

/**
 * Wispr Flow mode. Markus dictates with Wispr Flow, which pastes the text;
 * when "Hey Jarvis" doesn't catch, this takes the paste instead. While it is
 * on, a fresh paste (⌘V) into the Talk chat input is sent to JARVIS at once,
 * the way "Send now" does it: his voice is cut, the message goes as a normal
 * typed turn, so it is logged and remembered.
 *
 * The microphone is fully off for as long as it is on: the same release as the
 * M key (stream closed, recogniser stopped), so neither ambient audio nor the
 * wake word can reach JARVIS. Turning it off listens again.
 *
 * The clipboard itself is never read: not on focus, not on toggle, not on a
 * timer. Whatever is sitting there (a job or error card he copied) is not a
 * message, and text the page copied or a card shows is ignored even if pasted.
 */

const COMPOSER = '.tc-composer textarea'

const editable = (el: EventTarget | null): boolean => {
  const e = el as HTMLElement | null
  return Boolean(e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable))
}

/** The "Wispr Flow" button for the top bar, and a tiny mic icon beside it (its tooltip says the state). */
export function WisprFlow() {
  const on = useStore((s) => s.wispr)
  const micArmed = useStore((s) => s.micArmed)

  useEffect(() => {
    if (!on) return

    const onPaste = (e: ClipboardEvent) => {
      const area = document.querySelector(COMPOSER)
      if (editable(e.target) && e.target !== area) return
      const text = (e.clipboardData?.getData('text/plain') ?? '').trim()
      if (!text) return
      e.preventDefault()
      const st = useStore.getState()
      if (st.phase === 'offline') return
      if (isCardText(text, useHub.getState().state?.jobs, st.error)) return
      st.controls.sendNow(text)
    }

    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [on])

  // Turning Wispr Flow off puts the mic back as it was: it never unmutes a muted JARVIS.
  const wasArmed = useRef(false)
  const setOn = (next: boolean) => {
    const st = useStore.getState()
    if (next) wasArmed.current = st.micArmed
    st.setWispr(next)
    st.controls.setMicArmed(next ? false : wasArmed.current)
  }

  const toggle = () => {
    if (on) {
      setOn(false)
      return
    }
    const st = useStation.getState()
    if (st.mode !== 'talk') st.setMode('talk')
    st.setDesk({ tab: 'talk' })
    setOn(true)
    window.setTimeout(() => document.querySelector<HTMLTextAreaElement>(COMPOSER)?.focus(), 80)
  }

  // Leaving the station ends the paste listener, so it must not leave the mic off.
  useEffect(
    () => () => {
      if (useStore.getState().wispr) setOn(false)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  // Wispr Flow mode holds the mic off, so the button only reports it there.
  const toggleMic = () => {
    const st = useStore.getState()
    if (st.wispr) return
    st.controls.setMicArmed(!st.micArmed)
  }
  const micTitle = on
    ? 'Microphone off: only pasted text is heard (turn Wispr Flow off to listen)'
    : micArmed
      ? 'Microphone live: say "Hey Jarvis". Click, M or Ctrl+M mutes it'
      : 'Muted: click, press M (outside a text box) or Ctrl+M (anywhere) to turn the microphone on'

  return (
    <>
      <button className={`st-wispr${on ? ' on' : ''}`} onClick={toggle} aria-pressed={on} title={on ? 'Wispr Flow is on — click to turn it off' : 'Wispr Flow: send what you paste straight to JARVIS, no wake word'}>
        Wispr Flow
      </button>
      <span className={`st-mic${on ? ' wispr' : micArmed ? ' live' : ''}`} title={micTitle}>
        <button type="button" className="st-mic-btn" onClick={toggleMic} aria-pressed={micArmed} aria-disabled={on} aria-label={micTitle}>
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="6" y="1.8" width="4" height="7" rx="2" />
            <path d="M3.8 7.6a4.2 4.2 0 0 0 8.4 0M8 11.8v2.4" />
            {!micArmed && <path d="M2.5 2.5l11 11" />}
          </svg>
        </button>
      </span>
      {on && (
        <span className="st-wispr-live" role="status" aria-label="Wispr Flow mode" title="Wispr Flow mode: microphone off. Paste text to talk; turn Wispr Flow off to listen again.">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="8" cy="8" r="6.2" />
            <path d="M5.4 6.4h.01M10.6 6.4h.01" strokeWidth="1.8" />
            <path d="M5.6 10.4h4.8" />
            <path d="M8 10.4V13.6" strokeWidth="1.5" />
          </svg>
        </span>
      )}
    </>
  )
}
