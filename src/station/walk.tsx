import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { activate, barTable, dragView, equip, HAND, handOf, itemE, itemQ, releaseUse } from './balconystate'
import { HIGH_VIEW, highView, highViewReset, setHighEnabled } from './high'
import { BONG_REACH } from './bongspot'
import { aimWheel, closeWheel, commitWheel, wheelKey, wheelOpen } from './itemwheel'
import { ARCADE, CAR_SPOTS, COLLECTION, DOOR, DOOR_TRY, LIGHTS, SWITCHES, toggleLights } from './garage'
import { ARCADE_SCREEN } from './arcadecabinet'
import { arcadeInput, enterArcade, leaveArcade, useArcade, type ArcadeKey } from './garagearcade'
import { toggleVault, VAULT, VAULT_Z } from './portaldoor'
import { BONG, CONSOLE_R, FOUNDRY, GARAGE, hallToWorld, onIsland, PROJECT_PADS, SCULPTURES, SHELF, stairDrop, TABLE, wadeDepth, ZONES } from './layout'
import { canStand, CLEAN_WALK, stepWalker } from './walkphys'
import { canSit, couchSeat, SEAT_EYE, seatLook, SIT_SECONDS, sitEase } from './couchseat'
import { SCREENS, useStation } from './stationStore'

/**
 * Walk mode: the station on foot, first person. W A S D (or the arrows) to
 * move, Shift to run, the mouse to look — click to capture it, or drag.
 * You stand up behind the console. Look at the desk and E (or a click)
 * sits you back down at it; look at one of its monitors and it takes you
 * into that screen; facing a zone, it opens it. The open glass panel
 * straight ahead leads out onto the terrace, round the pool to the
 * balustrade. Talking to JARVIS works as everywhere else.
 *
 * Items, anywhere on foot, with no text on screen: Tab opens the item wheel
 * (balconystate.ts, itemwheel.ts), which only equips: cigarette, whiskey, the
 * Johnnie Walker bottle, the cart, the bong. Mouse 1 uses what is equipped; Q
 * uses the left hand's item (the whiskey), E the right hand's (bottle, smoke,
 * cart, bong), and neither takes anything out of the pocket: with the wrong
 * item or none equipped they do nothing. Both are ignored while a button,
 * menu, panel or text box has focus. What is in your hands is drawn with its
 * two hands (balcony.tsx, fphands.ts). Facing the desk, a screen or a zone,
 * E does that unless a right-hand item is equipped; Q and Tab never do.
 *
 * While walking these keys belong to walking: they're taken before the
 * app's own shortcuts (E expands panels) see them.
 */

const EYE = 1.65
/** The view's field of view on foot (the scene's own is a narrow 38, and what is in your hands would sit below the frame). */
const WALK_FOV = 66
/** How far the head tips back (rad) at the top of the bong's breath out. */
const EXHALE_TILT = 0.14
const WALK = 2.6
const RUN = 5.2
const TURN = 0.0022
const KEYS = new Set(['w', 'a', 's', 'd', 'e', 'q', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'])
/** How far off the desk and its monitors answer to what you look at. */
const SCREEN_REACH = 5
const DESK_REACH = 7

const typingIn = (e: Event) => {
  const el = e.target as HTMLElement | null
  return el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || Boolean(el?.isContentEditable)
}

/** True when something other than the room has the keyboard: a button, slider, menu, panel or text box. */
const uiHasFocus = (e: Event, canvas: HTMLElement) => {
  const own = (el: Element | null) => el !== null && el !== document.body && el !== document.documentElement && el !== canvas
  return own(e.target as Element | null) || own(document.activeElement)
}

/** At the arcade: what each key does to the game (Escape, E or Q leaves). */
const ARCADE_KEYS: Record<string, ArcadeKey> = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  enter: 'start', ' ': 'start', m: 'menu', tab: 'menu',
}
/** Where you stand to play: in front of the control deck, the screen at eye level ahead. */
const ARCADE_STAND = { x: ARCADE_SCREEN.x, z: ARCADE_SCREEN.z + 0.95 }

/** Leave the cabinet: the keys and the view go back to walking (the overlay's buttons give the keyboard back too). */
export function leaveCabinet() {
  leaveArcade()
  const el = document.activeElement as HTMLElement | null
  if (el && el !== document.body) el.blur()
}

/** Within this distance (m) of the terrace bar table, facing it, E uses it (balconystate.ts barTable). */
const BAR_REACH = 1.6

// One setting turns the bong's high off (Settings, prefs.highEffect): no count, no picture, sound or sway.
setHighEnabled(useHub.getState().prefs.highEffect !== false)
useHub.subscribe((st) => setHighEnabled(st.prefs.highEffect !== false))

export function WalkControls() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const clock = useThree((s) => s.clock)
  const scene = useThree((s) => s.scene)
  const aim = useMemo(() => ({ ray: new THREE.Raycaster(), centre: new THREE.Vector2(0, 0), hits: [] as THREE.Intersection[], targets: [] as THREE.Object3D[] }), [])
  const setEvents = useThree((s) => s.setEvents)
  const keys = useRef(new Set<string>())
  const look = useRef({ yaw: 0, pitch: -0.06 })
  // You stand up and step off the back of the platform, facing the desk: at the first free spot behind it
  // (a desk mock-up, layout.ts DESK_SOLIDS, can reach further back than the console).
  const pos = useMemo(() => {
    let z = CONSOLE_R + 0.6
    while (!canStand(0, z) && z < 12) z += 0.05
    return new THREE.Vector3(0, 0, z)
  }, [])
  const ground = useRef(0.16)
  const bob = useRef(0)
  const act = useRef<(() => void) | null>(null)
  /** The thing in front takes E and the click even with something in hand (the beaker's table). */
  const actWins = useRef(false)
  /** Sitting in the gorilla couch (couchseat.ts): `on` while seated, `k` the view's way down into the seat (0 to 1). */
  const seat = useRef({ on: false, k: 0, from: 0 })
  const seatAt = useMemo(couchSeat, [])
  /** Where you stood and looked before stepping up to the arcade: put back when you leave it. */
  const arcadeFrom = useRef<{ x: number; z: number; yaw: number; pitch: number } | null>(null)
  /** Stepping back from the arcade: a short glide from the deck towards where you stood (at most 1.2 m), not a jump. */
  const arcadeBack = useRef<{ x0: number; z0: number; yaw0: number; pitch0: number; x1: number; z1: number; yaw1: number; pitch1: number; t: number } | null>(null)

  // Development: stand anywhere, facing any way (render tests and screenshots).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __walk?: unknown }).__walk = (x: number, z: number, yaw: number, pitch = -0.06) => {
      pos.set(x, 0, z)
      look.current = { yaw, pitch }
    }
    ;(window as unknown as { __hand?: unknown }).__hand = HAND
  }, [pos])

  // On foot the view is wide, so what is in your hands is in frame; the scene's own field of view comes back after.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const was = cam.fov
    cam.fov = WALK_FOV
    cam.updateProjectionMatrix()
    return () => {
      cam.fov = was
      cam.updateProjectionMatrix()
      highViewReset()
    }
  }, [camera])

  // A chat box still focused from Talk would swallow every key on foot.
  useEffect(() => {
    const el = document.activeElement as HTMLElement | null
    if (el && el !== document.body && typingIn({ target: el } as unknown as Event)) el.blur()
  }, [])

  // Clicking things in the room is for the other modes; here E does it.
  useEffect(() => {
    setEvents({ enabled: false })
    return () => setEvents({ enabled: true })
  }, [setEvents])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typingIn(e) || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      // Playing at the arcade: every key goes to the game (the app's Space, Enter and Escape included), and
      // Escape, E or Q steps back from it.
      if (useArcade.getState().active) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (e.repeat && !k.startsWith('arrow')) return
        if (k === 'escape' || k === 'e' || k === 'q') leaveCabinet()
        else if (ARCADE_KEYS[k]) arcadeInput(ARCADE_KEYS[k])
        return
      }
      if (wheelKey(e, true)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
      if (!KEYS.has(k)) return
      if ((k === 'e' || k === 'q') && uiHasFocus(e, gl.domElement)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (k === 'e' || k === 'q') {
        if (e.repeat || wheelOpen()) return
        // Q is the left hand, E the right: each uses only what its own hand holds. E with nothing in the right hand, or at the beaker's table, does what is in front.
        if (k === 'q') itemQ()
        else if (act.current && (actWins.current || !HAND.equipped || handOf(HAND.equipped) !== 'right')) act.current()
        else itemE()
        return
      }
      keys.current.add(k)
    }
    const up = (e: KeyboardEvent) => {
      if (wheelKey(e, false)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      const k = e.key.toLowerCase()
      // Letting go of the hand's key ends a held draw (breathed out); its press was the start.
      if (k === 'e' || k === 'q') releaseUse()
      keys.current.delete(k)
    }
    const clear = () => {
      releaseUse()
      keys.current.clear()
      closeWheel()
    }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', clear)
    }
  }, [])

  useEffect(() => {
    const el = gl.domElement
    const { setWalk } = useStation.getState()
    // The first click takes the mouse; with it taken, pressing Mouse 1 uses what is equipped (a smoke is drawn
    // on for as long as it is held, and breathed out when it is let go), else does what E does at the desk or a zone.
    const capture = (e: MouseEvent) => {
      if (e.button !== 0 || useArcade.getState().active) return
      if (wheelOpen()) commitWheel()
      else if (document.pointerLockElement !== el) void Promise.resolve(el.requestPointerLock()).catch(() => {})
      else if (act.current && actWins.current) act.current()
      else if (HAND.equipped) activate()
      else act.current?.()
    }
    const changed = () => setWalk({ locked: document.pointerLockElement === el })
    const move = (e: MouseEvent) => {
      if (wheelOpen()) {
        aimWheel(e.movementX, e.movementY, false)
        return
      }
      if (useArcade.getState().active) return
      // Captured, or dragging on the room itself.
      if (document.pointerLockElement !== el && !((e.buttons & 1) && e.target === el)) return
      look.current.yaw -= e.movementX * TURN
      look.current.pitch = Math.max(-1.2, Math.min(1.2, look.current.pitch - e.movementY * TURN))
    }
    const letGo = (e: MouseEvent) => {
      if (e.button === 0) releaseUse()
    }
    el.addEventListener('mousedown', capture)
    window.addEventListener('mouseup', letGo)
    document.addEventListener('pointerlockchange', changed)
    window.addEventListener('mousemove', move)
    return () => {
      el.removeEventListener('mousedown', capture)
      window.removeEventListener('mouseup', letGo)
      releaseUse()
      document.removeEventListener('pointerlockchange', changed)
      window.removeEventListener('mousemove', move)
      if (document.pointerLockElement === el) document.exitPointerLock()
      closeWheel()
      setWalk({ hint: null, locked: false })
    }
  }, [gl])

  // Only the desk and its four monitors are tested, not the whole room;
  // found once, and again if the console is rebuilt (a graphics change).
  const lookingAt = () => {
    if (aim.targets.length < 5 || aim.targets.some((t) => !t.parent))
      aim.targets = ['screen_0', 'screen_1', 'screen_2', 'screen_3', 'desk_hit'].map((n) => scene.getObjectByName(n)).filter((t) => t !== undefined)
    aim.ray.setFromCamera(aim.centre, camera)
    aim.hits.length = 0
    for (const t of aim.targets) t.raycast(aim.ray, aim.hits)
    aim.hits.sort((a, b) => a.distance - b.distance)
    for (const h of aim.hits) {
      const screen = h.object.userData.screen as number | undefined
      if (screen !== undefined && h.distance < SCREEN_REACH) return { screen }
    }
    return aim.hits.some((h) => h.object.name === 'desk_hit' && h.distance < DESK_REACH) ? { desk: true } : null
  }

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05)
    const k = keys.current
    // At the arcade: you stand at its deck looking at the screen; leaving puts you back where you were.
    const playing = useArcade.getState().active
    if (playing && !arcadeFrom.current) {
      arcadeFrom.current = { x: pos.x, z: pos.z, ...look.current }
      arcadeBack.current = null
      k.clear()
      // The mouse is let go so the overlay's buttons can be clicked (and Escape reaches the page).
      if (document.pointerLockElement === gl.domElement) document.exitPointerLock()
    } else if (!playing && arcadeFrom.current) {
      const f = arcadeFrom.current
      const dx = f.x - pos.x
      const dz = f.z - pos.z
      const s = Math.min(1, 1.2 / Math.max(1e-6, Math.hypot(dx, dz)))
      arcadeBack.current = { x0: pos.x, z0: pos.z, yaw0: look.current.yaw, pitch0: look.current.pitch, x1: pos.x + dx * s, z1: pos.z + dz * s, yaw1: f.yaw, pitch1: f.pitch, t: 0 }
      arcadeFrom.current = null
      k.clear()
    }
    if (arcadeBack.current) {
      const b = arcadeBack.current
      b.t = Math.min(1, b.t + d / 0.7)
      const e = b.t * b.t * (3 - 2 * b.t)
      const turn = Math.atan2(Math.sin(b.yaw1 - b.yaw0), Math.cos(b.yaw1 - b.yaw0))
      pos.set(b.x0 + (b.x1 - b.x0) * e, 0, b.z0 + (b.z1 - b.z0) * e)
      look.current = { yaw: b.yaw0 + turn * e, pitch: b.pitch0 + (b.pitch1 - b.pitch0) * e }
      camera.position.set(pos.x, ground.current + EYE, pos.z)
      camera.rotation.set(look.current.pitch, look.current.yaw, 0, 'YXZ')
      if (b.t >= 1) arcadeBack.current = null
      return
    }
    if (playing) {
      const e = Math.min(1, d * 6)
      pos.x += (ARCADE_STAND.x - pos.x) * e
      pos.z += (ARCADE_STAND.z - pos.z) * e
      const pitch = Math.atan2(ARCADE_SCREEN.y - (ground.current + EYE), ARCADE_STAND.z - ARCADE_SCREEN.z)
      const turn = Math.atan2(Math.sin(-look.current.yaw), Math.cos(-look.current.yaw))
      look.current = { yaw: look.current.yaw + turn * e, pitch: look.current.pitch + (pitch - look.current.pitch) * e }
      camera.position.set(pos.x, ground.current + EYE, pos.z)
      camera.rotation.set(look.current.pitch, look.current.yaw, 0, 'YXZ')
      useStation.getState().setWalk({ hint: null })
      return
    }
    const ahead = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    const side = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
    // In the couch a move key stands you up where you were; seated, the view turns to face out into the room
    // and looks round within a comfortable range of it.
    const sat = seat.current.on
    if (sat && (ahead !== 0 || side !== 0) && !wheelOpen()) seat.current.on = false
    seat.current.k = Math.max(0, Math.min(1, seat.current.k + ((seat.current.on ? 1 : -1) * d) / SIT_SECONDS))
    if (seat.current.on) {
      // On the way down the view turns with the move, on the same slow ease; seated, it is yours within the range.
      if (seat.current.k < 1) {
        const turn = Math.atan2(Math.sin(seatAt.yaw - seat.current.from), Math.cos(seatAt.yaw - seat.current.from))
        look.current.yaw = seat.current.from + turn * sitEase(seat.current.k)
        look.current.pitch *= 1 - Math.min(1, d * 2)
      } else look.current = seatLook(seatAt.yaw, look.current.yaw, look.current.pitch)
    }
    const yaw = look.current.yaw
    const fx = -Math.sin(yaw)
    const fz = -Math.cos(yaw)
    const mx = fx * ahead + Math.cos(yaw) * side
    const mz = fz * ahead - Math.sin(yaw) * side
    const len = wheelOpen() ? 0 : Math.hypot(mx, mz)
    const running = k.has('shift')
    // Wading is slow; walls, glass, rail, pool edge, furniture and posts stop you, sliding along them (walkphys.ts).
    const wade = wadeDepth(pos.x, pos.z)
    if (len > 0 && !sat) {
      const step = (((running ? RUN : WALK) * (1 - 0.5 * (wade / SHELF.max))) * d) / len
      // Clean view (and Low graphics, which draws the room the same way) hides the work floor; walk where it stood (walkphys.ts).
      CLEAN_WALK.on = (useStation.getState().clean || useHub.getState().prefs.graphics === 'low') && useStation.getState().intro === 'done'
      const to = stepWalker(pos, mx * step, mz * step)
      pos.x = to.x
      pos.z = to.z
    }
    const fromCentre = Math.hypot(pos.x, pos.z)
    // Step up onto the island's deck and down off it.
    ground.current += ((onIsland(pos.x, pos.z) ? 0.16 : -wadeDepth(pos.x, pos.z) - stairDrop(pos.x, pos.z)) - ground.current) * Math.min(1, d * 10)
    const still = useHub.getState().prefs.reducedMotion
    bob.current += len > 0 && !still ? d * (running ? 11 : 7.5) : 0
    const sway = len > 0 && !still ? Math.sin(bob.current) * 0.022 : 0
    const e = sitEase(seat.current.k)
    camera.position.set(pos.x + (seatAt.x - pos.x) * e, ground.current + EYE + sway + (SEAT_EYE - ground.current - EYE - sway) * e, pos.z + (seatAt.z - pos.z) * e)
    // The bong's hit tips the head back as the breath goes out, and the high (high.ts) sways the view and pulses the zoom a little.
    const cam = camera as THREE.PerspectiveCamera
    highView(d, clock.elapsedTime, yaw, look.current.pitch, (cam.fov * Math.PI) / 180, cam.aspect, still)
    const tilt = still ? 0 : EXHALE_TILT * dragView().tilt
    camera.rotation.set(look.current.pitch + tilt + HIGH_VIEW.pitch, yaw + HIGH_VIEW.yaw, HIGH_VIEW.roll, 'YXZ')
    const fov = WALK_FOV * (1 + HIGH_VIEW.zoom)
    if (cam.fov !== fov) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }

    // What E does from here: whatever's in the middle of the view — one of
    // the desk's monitors, or the desk — or, near it and facing it, sit;
    // or open the zone in front.
    const st = useStation.getState()
    let hint: string | null = null
    act.current = null
    actWins.current = false
    const looked = lookingAt()
    const bdx = BONG.x - pos.x
    const bdz = BONG.z - pos.z
    const bd = Math.hypot(bdx, bdz)
    const tdx = TABLE.x - pos.x
    const tdz = TABLE.z - pos.z
    const td = Math.hypot(tdx, tdz)
    // An unlit cigarette or cigar is lit as anywhere else; the table is for the bottle, the glass and the ashtray.
    const unlit = (HAND.smoke === 'cigarette' || HAND.smoke === 'cigar') && !HAND.lit
    if (seat.current.on) {
      // Seated: what is in hand keeps working (E is the right hand's when it holds something); else E stands you up.
      hint = HAND.equipped && handOf(HAND.equipped) === 'right' ? 'W A S D  ·  stand up' : 'E  ·  stand up'
      act.current = () => void (seat.current.on = false)
    } else if (seat.current.k === 0 && canSit(pos.x, pos.z, fx, fz)) {
      hint = 'E  ·  sit'
      act.current = () => Object.assign(seat.current, { on: true, from: look.current.yaw })
    } else if (td < BAR_REACH && (tdx * fx + tdz * fz) / td > 0.6 && !unlit) {
      // The terrace bar table: E or a click pours a glass from the Johnnie Walker, sips the one in hand, or taps
      // a lit smoke's ash into the ashtray and then puts it out there (balconystate.ts barTable).
      actWins.current = true
      act.current = () => void barTable()
    } else if (bd < BONG_REACH && (bdx * fx + bdz * fz) / bd > 0.6) {
      // The bong on its side table: no words on screen, E or a click takes a hit (bongspot.tsx), whatever is in hand.
      actWins.current = true
      act.current = () => {
        if (HAND.act !== 'none') return
        if (HAND.equipped !== 'bong') equip('bong')
        activate()
      }
    } else if (looked?.screen !== undefined) {
      const mon = looked.screen
      hint = `E  ·  use the ${(st.screenSlots[mon] ?? SCREENS[mon]).name} screen`
      act.current = () => st.enterScreen(mon)
    } else if (looked?.desk || (fromCentre < CONSOLE_R + 1.1 && (-pos.x * fx - pos.z * fz) / fromCentre > 0.5)) {
      hint = 'E  ·  sit at the desk'
      act.current = () => st.setMode('talk')
    } else {
      let best = Infinity
      // The zones, the build bay (which opens Jobs), and the projects he's building (their page).
      const spots: { x: number; z: number; hint: string; go: () => void; reach?: number; plain?: boolean }[] = [
        ...[...ZONES.map((z) => ({ x: z.pos[0], z: z.pos[2], label: z.label, id: z.id })), { x: FOUNDRY[0], z: FOUNDRY[2], label: 'the build bay', id: 'jobs' as const }].map((z) => ({
          ...z,
          hint: `open ${z.label}`,
          go: () => st.select({ kind: 'zone', id: z.id, zone: z.id }),
        })),
        ...PROJECT_PADS.map((p) => ({ x: p.pos[0], z: p.pos[2], hint: `${p.label} · open it on the Projects page`, go: () => useHub.getState().setPrefs({ view: 'projects' }) })),
        // The two sculptures either side of the portal, and the garage's cars: just their names, there is nothing to open.
        ...SCULPTURES.map((c) => ({ x: c.x, z: c.z, hint: c.label, go: () => {}, reach: 3.2, plain: true })),
        ...CAR_SPOTS.map((c) => ({ x: c.x, z: c.z, hint: c.label, go: () => {}, reach: 5, plain: true })),
        // The garage's wall switches (LEDs, main lights), and its far door, which is locked and only rattles.
        ...SWITCHES.map((sw) => {
          const [x, z] = hallToWorld(sw.right, 0)
          const on = (sw.kind === 'led' ? LIGHTS.ledTo : LIGHTS.mainTo) > 0.5
          return { x, z, hint: `${sw.label} ${on ? 'off' : 'on'}`, go: () => toggleLights(sw.kind), reach: 1.7 }
        }),
        // The arcade: E steps up to it and plays (the keys go to the game until you leave).
        (() => {
          const [x, z] = hallToWorld(ARCADE.right, ARCADE.deep + 1.25)
          return { x, z, hint: 'play the arcade', go: enterArcade, reach: 1.7 }
        })(),
        // The vault door, from either side: open or shut it by hand (it won't shut on someone in the doorway).
        ...[-1, 1].map((side) => ({ x: 0, z: VAULT_Z + side * 1.6, hint: VAULT.target > 0.5 ? 'close the door' : 'open the door', go: toggleVault, reach: 1.4 })),
        (() => {
          const [x, z] = hallToWorld(DOOR.right, GARAGE.depth)
          return { x, z, hint: 'try the door', go: () => void (DOOR_TRY.at = clock.elapsedTime), reach: 4.6 }
        })(),
      ]
      for (const z of spots) {
        const dx = z.x - pos.x
        const dz = z.z - pos.z
        const dist = Math.hypot(dx, dz)
        if (dist < (z.reach ?? 3) && dist < best && (dx * fx + dz * fz) / dist > 0.5) {
          best = dist
          hint = z.plain ? z.hint : `E  ·  ${z.hint}`
          act.current = z.plain ? null : z.go
        }
      }
    }
    // At the garage's portal, while the car scans are still coming in: say so, so the stand-ins read as loading.
    const { want, have } = COLLECTION
    if (!hint && have.size < want.size && Math.abs(pos.x) < GARAGE.portal.half + 2 && pos.z > GARAGE.z0 - 6 && pos.z < GARAGE.z0 + 8)
      hint = `loading the collection  ·  ${have.size} of ${want.size}`
    st.setWalk({ hint: wheelOpen() ? null : hint })
  })
  return null
}
