import { useEffect, useRef, useState } from 'react'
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
 * message. Text the page copied or a card shows is not sent on its own, but it is never dropped
 * silently: it is held with a visible "Send anyway" / "Discard" prompt.
 */

const COMPOSER = '.tc-composer textarea'

const editable = (el: EventTarget | null): boolean => {
  const e = el as HTMLElement | null
  return Boolean(e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable))
}

/** The "Wispr Flow" button for the top bar, and the "listening" note beside it. */
export function WisprFlow() {
  const on = useStore((s) => s.wispr)
  const micArmed = useStore((s) => s.micArmed)
  /** A paste that matches copied or card text: held for his say, never sent or dropped on its own. */
  const [held, setHeld] = useState<string | null>(null)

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
      if (isCardText(text, useHub.getState().state?.jobs, st.error)) {
        setHeld(text)
        return
      }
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

  return (
    <>
      <button className={`st-wispr${on ? ' on' : ''}`} onClick={toggle} aria-pressed={on} title={on ? 'Wispr Flow is on — click to turn it off' : 'Wispr Flow: send what you paste straight to JARVIS, no wake word'}>
        Wispr Flow
      </button>
      <span className={`st-mic${on ? ' wispr' : micArmed ? ' live' : ''}`} role="status" title={on ? 'Microphone off: only pasted text is heard' : micArmed ? 'Microphone live: say "Hey Jarvis"' : 'Microphone off: press M to turn it on'}>
        <i />
        {on ? 'Wispr mode' : micArmed ? 'Mic live' : 'Mic off'}
      </span>
      {held && (
        <span className="st-wispr-held" role="alert">
          <span className="st-wispr-held-text" title={held}>
            Held, looks like text from a card: “{held.length > 90 ? `${held.slice(0, 89)}…` : held}”
          </span>
          <button
            type="button"
            onClick={() => {
              useStore.getState().controls.sendNow(held)
              setHeld(null)
            }}
          >
            Send anyway
          </button>
          <button type="button" onClick={() => setHeld(null)}>
            Discard
          </button>
        </span>
      )}
      {on && (
        <span className="st-wispr-live" role="status" title="A fresh paste is sent at once; the clipboard is never read">
          <i />
          Wispr Flow listening
        </span>
      )}
    </>
  )
}
