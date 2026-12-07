import { create } from 'zustand'
import { useHub, type View as Page } from '../hub/client'
import type { View, ZoneId } from './layout'
import type { StationModel } from './model'

/**
 * The desk's four monitors are screens you can go into: click one and the
 * camera flies in until it fills your view, it powers on as that page, and
 * Esc (or Back) powers it off and pulls back to the chair. By mount: mon_0..3.
 */
export const SCREENS: { name: string; page: Page; what: string }[] = [
  { name: 'Business', page: 'automaton', what: 'Automaton: inquiries, proposals, client sites, leads' },
  { name: 'Work', page: 'jobs', what: 'every job, running and to review' },
  { name: 'Needs you', page: 'needs', what: 'everything waiting on you, one step at a time' },
  { name: 'Projects', page: 'projects', what: 'each project, its brief and milestones' },
]

/**
 * What a desk monitor is showing right now (monitors.tsx assigns them from the
 * live jobs): a job, the next Needs step, or one of the calm status screens.
 * `job` is set when it's a job, so a double-click can open its detail.
 */
export type ScreenSlot = { key: string; name: string; page: Page; what: string; hint: string; job: { id: string; zone: ZoneId } | null }

/**
 * The station's own state: what is selected or hovered, where the camera is
 * headed, which mode the room is in, and the recent live events the scene is
 * animating. Data itself lives in the hub; this is only how it's being looked at.
 */

export type SelKind = 'zone' | 'game' | 'stage' | 'service' | 'capability' | 'job' | 'item'
export type Sel = { kind: SelKind; id: string; zone: ZoneId }

/**
 * Something that just happened, for the scene to show once:
 * - assign: work handed out (core → zone)        - complete: a job finished
 * - fail: a job failed or a source errored        - lead: Automaton leads went up
 * - studio: the Roblox queue moved                - need: something new needs Markus
 * - voice: a turn was heard / answered
 */
export type StationEvent = { id: number; at: number; kind: 'assign' | 'complete' | 'fail' | 'lead' | 'studio' | 'need' | 'voice'; zone: ZoneId; from?: ZoneId; label?: string }

type StationStore = {
  selected: Sel | null
  hovered: Sel | null
  /** The pointer is over the desk (Command / Cinematic): a click sits you down at it. */
  deskHover: boolean
  /** A monitor you've gone into: flying in, in use (its page on screen), or flying back out. */
  screen: { mon: number; phase: 'in' | 'on' | 'out'; at: number; page?: Page } | null
  screenHover: number | null
  /** What each of the four monitors shows; they re-assign as jobs start and finish. */
  screenSlots: ScreenSlot[]
  setScreenSlots: (slots: ScreenSlot[]) => void
  /** Job ids held on a monitor by a click (by mount); null = free to re-assign. */
  pins: (string | null)[]
  /** Pins the job the monitor shows, or `id` when given; or lets the pin go. */
  togglePin: (mon: number, id?: string) => void
  /** Go into a monitor; `page` opens that page there instead of the monitor's own. */
  enterScreen: (mon: number, page?: Page) => void
  /** The camera has reached the monitor (camera.tsx): the page comes up. */
  screenArrived: () => void
  leaveScreen: () => void
  /** Back at the chair (camera.tsx). */
  screenLeft: () => void
  /** At the desk: talking to JARVIS, Claude Code (which session), or the Ideas board (which idea). */
  desk: { tab: DeskTab; session: string | null; idea: string | null; draft: { project: string; prompt: string } | null }
  setDesk: (d: Partial<StationStore['desk']>) => void
  /** The top Needs step, shown as a card in the Talk conversation (talkchat.tsx NeedsCard) until he closes it. */
  needsOpen: boolean
  openNeeds: () => void
  closeNeeds: () => void
  /**
   * Talk: sat at the desk facing JARVIS, the conversation in front of you.
   * Command: panels and labels, built for working. Cinematic: the same live
   * room, camera pulled back and drifting. Walk: on foot, first person.
   */
  mode: Mode
  /** Walk mode: what E would do here, and whether the mouse is captured for looking. */
  walk: { hint: string | null; locked: boolean }
  setWalk: (w: Partial<{ hint: string | null; locked: boolean }>) => void
  connections: boolean
  view: View
  /** Bumped to re-fly to the same view (e.g. Reset). */
  viewNonce: number
  events: StationEvent[]
  /** The live state → scene mapping, built once (see model.ts) and shared by scene and panels. */
  model: StationModel | null
  setModel: (m: StationModel) => void
  select: (s: Sel | null, focus?: boolean) => void
  hover: (s: Sel | null) => void
  setMode: (m: Mode) => void
  /**
   * Focus: the clean work layout (the chat, what is running, a slim top bar) with the room
   * hidden and not drawn. It sits on Talk, so picking any other mode leaves it.
   */
  focus: boolean
  setFocus: (on: boolean) => void
  toggleFocus: () => void
  /**
   * Clean view (C): the room, the sea and the sky kept whole and shown like a film, with only a slim
   * top bar, the chat and the Talk and Walk buttons over it (it never takes the camera). It sits
   * on Talk and Walk, so Command or Cinematic leaves it; Focus and it exclude each other.
   */
  clean: boolean
  /** True while Clean was switched on by the AFK timer (not remembered across reloads). */
  idleClean: boolean
  setClean: (on: boolean, idle?: boolean) => void
  toggleClean: () => void
  /**
   * The idle cinematic (idlecine.ts, cinema.tsx): 'on' while the UI is out and the camera runs its shots,
   * 'back' while the camera eases to where it was (the UI is already back), then 'off'. Never remembered.
   */
  idleCine: 'off' | 'on' | 'back'
  setIdleCine: (s: 'off' | 'on' | 'back') => void
  /** The idle cinematic is between two shots: the picture dips to black and back. */
  idleDip: boolean
  setIdleDip: (on: boolean) => void
  toggleConnections: () => void
  fly: (v: View) => void
  push: (e: Omit<StationEvent, 'id' | 'at'>) => void
  /** The opening flight (intro.tsx): waiting for the house to load, flying in, or over. */
  intro: 'loading' | 'flying' | 'done'
  /** The opening has come in through the glass (or is over): JARVIS says hello then, not over the sea. */
  home: boolean
  arriveHome: () => void
  /** Counts the opening's cuts, for its flash. */
  introCut: number
  cutIntro: () => void
  setIntro: (p: 'loading' | 'flying' | 'done') => void
}

let seq = 0

/** The idle cinematic has the camera (cinema.tsx), until it has eased back to where it was. */
// Markus, Dec 7: Clean only declutters. It never takes the camera; the cinematic drift is the separate Cinematic button.
export const cleanDrives = (s: StationStore) => s.idleCine !== 'off'

export type Mode = 'talk' | 'command' | 'cinematic' | 'walk'
export type DeskTab = 'talk' | 'code' | 'ideas'

// The mode is remembered between visits (and the room opens at the desk).
const MODE_KEY = 'jarvis.station.mode'
function savedMode(): Mode {
  try {
    const m = localStorage.getItem(MODE_KEY)
    // Walking is never where the room opens: you start sat at the desk.
    return m === 'command' || m === 'cinematic' ? m : 'talk'
  } catch {
    return 'talk'
  }
}

const FOCUS_KEY = 'jarvis.station.focus'
function savedFocus(): boolean {
  try {
    return localStorage.getItem(FOCUS_KEY) === '1'
  } catch {
    return false
  }
}
function saveFocus(on: boolean) {
  try {
    if (on) localStorage.setItem(FOCUS_KEY, '1')
    else localStorage.removeItem(FOCUS_KEY)
  } catch {
    /* private window: the choice lasts until the page reloads */
  }
}

const CLEAN_KEY = 'jarvis.station.clean'
function savedClean(): boolean {
  try {
    return localStorage.getItem(CLEAN_KEY) === '1'
  } catch {
    return false
  }
}
function saveClean(on: boolean) {
  try {
    if (on) localStorage.setItem(CLEAN_KEY, '1')
    else localStorage.removeItem(CLEAN_KEY)
  } catch {
    /* private window: the choice lasts until the page reloads */
  }
}

export const useStation = create<StationStore>((set, get) => ({
  selected: null,
  hovered: null,
  deskHover: false,
  screen: null,
  screenHover: null,
  screenSlots: [],
  setScreenSlots: (screenSlots) => set({ screenSlots }),
  pins: [null, null, null, null],
  togglePin: (mon, id) => {
    const { pins, screenSlots } = get()
    const job = id ? { id } : screenSlots[mon]?.job
    if (!job && !pins[mon]) return
    set({ pins: pins.map((p, i) => (i !== mon ? p : p ? null : job!.id)) })
  },
  enterScreen: (mon, page) => {
    const st = get()
    if (st.screen || !SCREENS[mon] || st.intro !== 'done') return
    // On foot: stop walking (which lets the mouse go); the flight starts from where you stood.
    if (st.mode === 'walk') st.setMode('talk')
    document.body.style.cursor = ''
    set({ screen: { mon, phase: 'in', at: performance.now(), page }, screenHover: null, deskHover: false, selected: null })
  },
  screenArrived: () => {
    const sc = get().screen
    if (sc?.phase !== 'in') return
    set({ screen: { ...sc, phase: 'on', at: performance.now() } })
    useHub.getState().setPrefs({ view: sc.page ?? (get().screenSlots[sc.mon] ?? SCREENS[sc.mon]).page, immersive: false })
  },
  leaveScreen: () => {
    const sc = get().screen
    if (!sc || sc.phase === 'out') return
    if (useHub.getState().prefs.view !== 'station') useHub.getState().setPrefs({ view: 'station' })
    // Back to the chair, whichever mode you came in from.
    if (get().mode !== 'talk') get().setMode('talk')
    set({ screen: { ...sc, phase: 'out', at: performance.now() } })
  },
  screenLeft: () => set({ screen: null }),
  desk: { tab: 'talk', session: null, idea: null, draft: null },
  setDesk: (d) => set({ desk: { ...get().desk, ...d } }),
  needsOpen: false,
  openNeeds: () => {
    if (get().mode !== 'talk') get().setMode('talk')
    set({ needsOpen: true, desk: { ...get().desk, tab: 'talk' } })
  },
  closeNeeds: () => set({ needsOpen: false }),
  mode: savedMode(),
  // Focus wins if both were somehow saved.
  focus: savedFocus(),
  setFocus: (on) => {
    if (get().focus === on) return
    if (on) {
      if (get().mode !== 'talk') get().setMode('talk')
      set({ selected: null, hovered: null, deskHover: false })
      saveClean(false)
      set({ clean: false })
    }
    saveFocus(on)
    set({ focus: on })
  },
  toggleFocus: () => get().setFocus(!get().focus),
  clean: savedClean() && !savedFocus(),
  idleClean: false,
  setClean: (on, idle = false) => {
    if (get().clean === on) return
    if (on) {
      // Walking stays as it is; anything else comes back to the chair.
      if (get().mode !== 'talk' && get().mode !== 'walk') get().setMode('talk')
      set({ selected: null, hovered: null, deskHover: false })
      if (get().focus) {
        saveFocus(false)
        set({ focus: false })
      }
    }
    // The AFK timer's Clean is not remembered: a reload comes back to the normal view.
    if (!idle) saveClean(on)
    set({ clean: on, idleClean: on && idle })
  },
  toggleClean: () => get().setClean(!get().clean),
  idleCine: 'off',
  setIdleCine: (idleCine) => set(idleCine === 'on' ? { idleCine } : { idleCine, idleDip: false }),
  idleDip: false,
  setIdleDip: (idleDip) => set({ idleDip }),
  walk: { hint: null, locked: false },
  setWalk: (w) => {
    const cur = get().walk
    if ((w.hint === undefined || w.hint === cur.hint) && (w.locked === undefined || w.locked === cur.locked)) return
    set({ walk: { ...cur, ...w } })
  },
  connections: false,
  view: 'overview',
  viewNonce: 0,
  events: [],
  model: null,
  setModel: (model) => set({ model }),
  select: (selected, focus = true) => {
    // Picking something to look at is work: details live in Command mode.
    if (selected && get().mode !== 'command') get().setMode('command')
    set({ selected })
    if (focus && selected) get().fly(selected.zone)
  },
  hover: (hovered) => {
    const h = get().hovered
    if (h?.id === hovered?.id && h?.kind === hovered?.kind) return
    set({ hovered })
  },
  setMode: (mode) => {
    try {
      localStorage.setItem(MODE_KEY, mode)
    } catch {
      /* private window: the mode just isn't remembered */
    }
    if (mode !== 'talk' && get().focus) {
      saveFocus(false)
      set({ focus: false })
    }
    if (mode !== 'talk' && mode !== 'walk' && get().clean) {
      saveClean(false)
      set({ clean: false })
    }
    set({ mode, view: 'overview', viewNonce: get().viewNonce + 1 })
  },
  toggleConnections: () => set({ connections: !get().connections }),
  fly: (view) => set({ view, viewNonce: get().viewNonce + 1 }),
  intro: 'loading',
  home: false,
  arriveHome: () => {
    if (!get().home) set({ home: true })
  },
  introCut: 0,
  cutIntro: () => set({ introCut: get().introCut + 1 }),
  setIntro: (intro) => {
    if (intro === 'done' && !get().home) set({ home: true })
    if (get().intro === intro) return
    // It always lands at the desk.
    if (intro !== 'done' && get().mode !== 'talk') set({ mode: 'talk', view: 'overview' })
    set({ intro })
  },
  push: (e) => {
    const now = performance.now()
    const keep = get().events.filter((x) => now - x.at < 8000).slice(-40)
    set({ events: [...keep, { ...e, id: ++seq, at: now }] })
  },
}))

// The render tests read the station's state from here.
if (import.meta.env.DEV) (window as unknown as { __station?: typeof useStation }).__station = useStation

/** Events of this kind for this zone that started within `ms`, newest first. */
export function recent(events: StationEvent[], ms: number, now = performance.now()) {
  return events.filter((e) => now - e.at < ms).reverse()
}
