import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor, Sparkles } from '@react-three/drei'
import { Bloom, ChromaticAberration, DepthOfField, EffectComposer, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, EffectPass, SMAAPreset, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { useHub, type Graphics } from '../hub/client'
import { useStore } from '../store'
import { ZoneLight } from './floor'
import { Clusters } from './clusters'
import { ProjectPads } from './projectpads'
import { Foundry } from './foundry'
import { Drones } from './drones'
import { Robot } from './robot'
import { Hologram } from './hologram'
import { FloorWorks } from './floorworks'
import { Console } from './console'
import { Lair } from './lair'
import { Outside } from './outside'
import { HouseEnvironment } from './environment'
import { patchHouseLight, ROOM, SKY_BASE } from './houselight'
import { naturalGain } from '../lib/roomlight'
import { setSkyTime, SKY, SKY_STATE, updateSky, WEATHER } from './sky'
import { easeWeather, startWeather, tryWeather } from './weather'
import { Rain } from './rain'
import { BarTable, HandProps } from './balcony'
import { HighFx } from './highfx'
import { BongSpot } from './bongspot'
import { Terrace } from './terrace'
import { HouseDress } from './housedress'
import { ContactShadows } from './contactshade'
import { Starlight } from './starlight'
import { WalkControls } from './walk'
import { TimeScale } from './timescale'
import { Links } from './links'
import { CameraRig, Controls, ScreenFlight, TalkFraming } from './camera'
import { CleanCamera } from './cinema'
import { LabelProjector } from './labels'
import { IntroFlight } from './intro'
import { Estate, Grounds } from './estate'
import { Garage } from './garageroom'
import { WallArt } from './wallart'
import { RealArt } from './art'
import { useStation } from './stationStore'
import { renderStats, useRenderCap, useTabHidden } from './renderbudget'
import { AdaptiveQuality, NoMirror, ReflectionThrottle, ShadowThrottle } from './perf'

/**
 * The station: a glass house on a sea cliff (lair.tsx), under the real sky
 * for this moment — sun, moon, stars and clouds — over a live sea with boats
 * on it (outside.tsx, sky.ts, boats.tsx). On its black marble stage: the
 * command console (console.tsx), the six systems on their pads, the
 * pathways between them, the build bay (foundry.tsx), the drones that fly
 * its deliveries from docks in the floor (drones.tsx) and the plates round
 * the console that move with his voice (floorworks.tsx). The house's own
 * light is baked in Blender with Cycles and coloured live; the sun or moon
 * shines in through the glass (houselight.ts); everything live is lit for
 * real (PBR, reflections of the room and sky, a shadow map, mirror
 * reflections in the stone) and finished with bloom, depth of field in
 * Talk, and ambient occlusion on Ultra.
 *
 * Everything that moves or glows is driven by live state through the
 * station model (model.ts); see docs/STATION.md for the full mapping.
 *
 * Quality is chosen in Settings (or on the station's top bar): Low is cheap,
 * High adds shadows and floor reflections, Ultra adds soft shadows, ambient
 * occlusion, 4096 shadow maps, full-resolution reflections, film grain and
 * lens fringing. A performance monitor steps the resolution down if frames
 * start dropping, and a guard steps quality down if a frame comes out blank.
 */

const QUALITY: Record<
  Graphics,
  { maxDpr: number; shadows: boolean; map: number; reflector: number; ao: boolean; soft: boolean; dust: number; msaa: number; lens: boolean; env: number; rain: number }
> = {
  low: { maxDpr: 1, shadows: false, map: 0, reflector: 0, ao: false, soft: false, dust: 0, msaa: 0, lens: false, env: 64, rain: 3000 },
  high: { maxDpr: 1.5, shadows: true, map: 2048, reflector: 512, ao: false, soft: false, dust: 60, msaa: 0, lens: false, env: 128, rain: 6000 },
  ultra: { maxDpr: 2, shadows: true, map: 4096, reflector: 1024, ao: true, soft: true, dust: 120, msaa: 4, lens: true, env: 256, rain: 10000 },
}

patchHouseLight()

/**
 * The key light: the sun by day, the moon by night, from where they really
 * are (sky.ts), shining in only where the house lets it (houselight.ts).
 * It's the one shadow-caster.
 */
const FLASH = new THREE.Color(0.8, 0.85, 1)

function KeyLight({ q }: { q: (typeof QUALITY)[Graphics] }) {
  const ref = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    const l = ref.current
    if (!l) return
    const k = SKY_STATE.key
    l.position.copy(k.dir).multiplyScalar(40)
    l.color.copy(k.color)
    // The sun and the moon are natural light: Daylight and the blinds scale them, and at night the master level does too.
    const nat = naturalGain(SKY.uNight.value)
    l.intensity = k.intensity * nat
    // Lightning lights everything for an instant.
    if (SKY.uFlash.value > 0) {
      l.color.lerp(FLASH, Math.min(1, SKY.uFlash.value))
      l.intensity += SKY.uFlash.value * 2.5
    }
  })
  return (
    <directionalLight
      ref={ref}
      castShadow={q.shadows}
      shadow-mapSize={[q.map || 512, q.map || 512]}
      shadow-bias={-0.0002}
      shadow-normalBias={0.03}
      shadow-radius={q.soft ? 4 : 2}
      shadow-camera-left={-11}
      shadow-camera-right={11}
      shadow-camera-top={11}
      shadow-camera-bottom={-11}
      shadow-camera-near={5}
      shadow-camera-far={80}
    />
  )
}

/**
 * Keeps the sky on the clock: works out the sun and moon every few seconds,
 * and how the house's lights and the sky's light share the room — the warm
 * lights carry the house at night and soften by day.
 */
/** The coolest the room's sky light ever gets (the lightmaps' blue). */
const ROOM_COOL = new THREE.Color(0.1, 0.14, 0.22)

function applySky() {
  updateSky()
  // Indoors the eye adjusts too: daylight through the glass fills the room.
  // The sky's own light goes near zero at night and under thick cloud; the room keeps a cool base so it never reads as unlit.
  const sky = SKY_BASE.copy(SKY_STATE.ambient).multiplyScalar(3.5)
  sky.setRGB(Math.max(sky.r, ROOM_COOL.r), Math.max(sky.g, ROOM_COOL.g), Math.max(sky.b, ROOM_COOL.b))
  const day = Math.min(1, Math.max(0, (SKY_STATE.sunAlt + 4) / 14))
  ROOM.roomWarm.value.setRGB(1, 0.74, 0.5).multiplyScalar(1.4 - 0.5 * day)
}

function SkyDriver() {
  const last = useRef(-1e9)
  // The real weather where Markus is (and his real location for the sun).
  useEffect(() => startWeather(() => (last.current = -1e9)), [])
  useFrame((st, dt) => {
    easeWeather(dt, st.clock.elapsedTime)
    if (st.clock.elapsedTime - last.current < 5) return
    last.current = st.clock.elapsedTime
    applySky()
  })
  return null
}

if (import.meta.env.DEV) {
  // Look at another time of day: __sky.at('2026-10-23T18:05'), __sky.at(null) for now.
  ;(window as unknown as { __sky: object }).__sky = {
    at: (t: string | null) => {
      setSkyTime(t)
      applySky()
      return { sunAlt: SKY_STATE.sunAlt, moonAlt: SKY_STATE.moonAlt }
    },
    // Try weather: __sky.weather({ rain: 0.8, cloud: 1, storm: true }), and it eases in.
    weather: (w: Partial<typeof WEATHER>, now = false) => {
      tryWeather(w)
      if (now) {
        SKY.uCloud.value = WEATHER.cloud
        SKY.uRain.value = WEATHER.rain
        SKY.uSnow.value = WEATHER.snow
        SKY.uWet.value = WEATHER.rain > 0 ? 1 : 0
        SKY.uFog.value = Math.max(WEATHER.fog, WEATHER.rain * 0.5)
      }
      applySky()
      return { ...WEATHER }
    },
  }
}

const LOWER = { ultra: 'high', high: 'low', low: null } as const

/** Drop one quality level, once, and say why. */
function stepDown(from: Graphics, why: string) {
  const lower = LOWER[from]
  if (!lower || useHub.getState().prefs.graphics !== from) return
  useHub.getState().setPrefs({ graphics: lower })
  useHub.getState().say(`${why} — station switched to ${lower} quality`)
}

/**
 * Some graphics stacks fail silently at high settings: no error, just an
 * empty frame. A few frames in, look at what was actually drawn (after
 * post-processing, hence priority 2) and step down if it's blank.
 */
function BlankGuard({ graphics }: { graphics: Graphics }) {
  const n = useRef(0)
  useEffect(() => {
    n.current = 0
  }, [graphics])
  useFrame((state) => {
    // Not while the house is still loading: on a slow connection those first frames are honestly dark, and
    // judging them dropped the station to Low (where no car scans load) before anything had arrived.
    if (useStation.getState().intro === 'loading') return
    n.current++
    if (graphics === 'low' || (n.current !== 24 && n.current !== 90)) return
    const gl = state.gl.getContext()
    const W = gl.drawingBufferWidth
    const H = gl.drawingBufferHeight
    const px = new Uint8Array(4)
    // Blank means nothing drawn at all: a 5 x 5 grid over the whole frame, every point black. (Seven points
    // under a brightness floor also caught honest night frames, a dark floor or desk, and stepped Ultra to High
    // to Low within seconds of landing, saved, so every later visit opened on Low.)
    let lit = 0
    for (let i = 0; i < 25; i++) {
      gl.readPixels(Math.floor(W * (0.1 + 0.2 * (i % 5))), Math.floor(H * (0.1 + 0.2 * Math.floor(i / 5))), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      if (Math.max(px[0], px[1], px[2]) > 3) lit++
    }
    if (lit === 0) stepDown(graphics, 'This Mac drew a blank frame at that setting')
  }, 2)
  return null
}

/** Counts the frames the room really draws (the Settings health readout), and draws them at `cap` a second when asked to, keeping the animation clock running through the change. */
function RenderGovernor({ cap, paused }: { cap: number; paused: boolean }) {
  const advance = useThree((s) => s.advance)
  const get = useThree((s) => s.get)
  const elapsed = useRef(0)
  const resume = useRef(false)
  useFrame((state) => {
    renderStats.frames++
    if (resume.current) {
      resume.current = false
      state.clock.elapsedTime = elapsed.current
    }
    elapsed.current = state.clock.elapsedTime
  })
  useEffect(() => {
    let last = performance.now()
    let frames = 0
    const t = setInterval(() => {
      const now = performance.now()
      renderStats.fps = Math.round(((renderStats.frames - frames) * 1000) / (now - last))
      frames = renderStats.frames
      last = now
    }, 1000)
    renderStats.drawing = !paused
    return () => {
      clearInterval(t)
      renderStats.drawing = false
      renderStats.fps = 0
    }
  }, [paused])
  useEffect(() => {
    renderStats.cap = paused ? 0 : cap
    if (!cap || paused) return
    const from = elapsed.current
    const began = performance.now()
    let raf = 0
    let prev = 0
    let first = true
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop)
      if (t - prev < 1000 / cap - 4) return
      prev = t
      const at = from + (t - began) / 1000
      // Switching the frame loop resets the animation clock; put it back so nothing jumps.
      if (first) get().clock.elapsedTime = at - 1 / cap
      first = false
      advance(at)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      renderStats.cap = 0
      resume.current = true
    }
  }, [cap, paused, advance, get])
  return null
}

/** Development only: lets the render test see that frames are being drawn, and what each one costs. */
function FrameProbe() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const get = useThree((s) => s.get)
  useEffect(() => {
    gl.info.autoReset = false
    ;(window as unknown as { __three?: object }).__three = { gl, scene, camera, THREE, get }
  }, [gl, scene, camera, get])
  useFrame(() => {
    const w = window as unknown as { __stationFrames?: number; __gl?: { calls: number; triangles: number } }
    w.__stationFrames = (w.__stationFrames ?? 0) + 1
    w.__gl = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
    gl.info.reset()
  })
  return null
}

/**
 * If a model or its textures can't be loaded (a file missing after an
 * update), the rest of the station still draws, and JARVIS says why.
 */
class ConsoleGuard extends Component<{ what: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: Error) {
    useHub.getState().say(`The station's ${this.props.what} couldn't load (${err.message}) — run git pull in ~/jarvis`)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * Finishing: ambient occlusion (Ultra), bloom on the lights, and in Talk
 * mode on High and Ultra a gentle depth of field — the desk, the room and
 * the view sharp, only the far horizon softening.
 */
function Post({ q, dof, inside }: { q: (typeof QUALITY)[Graphics]; dof: boolean; inside: boolean }) {
  // Dithered output: the dark ceiling, the night sky through the glass and
  // the vignette are long gentle gradients, and in 8 bits they step into bands.
  const composer = useRef<{ passes: unknown[] } | null>(null)
  useEffect(() => {
    for (const p of composer.current?.passes ?? []) if (p instanceof EffectPass && !p.dithering) p.dithering = true
  })
  return (
    <EffectComposer ref={composer as never} multisampling={q.msaa} enableNormalPass={false}>
      <>{q.ao && inside && <N8AO aoRadius={1.2} distanceFalloff={1} intensity={2.4} quality="medium" halfRes />}</>
      <>{dof && <DepthOfField worldFocusDistance={6} worldFocusRange={14} bokehScale={1.2} resolutionScale={0.5} />}</>
      {/* A tight bloom: a downlight or a strip keeps its shape against a dark wall, with a soft edge rather than a blob. */}
      <Bloom intensity={q.ao ? 0.8 : 0.65} luminanceThreshold={1.3} luminanceSmoothing={0.25} mipmapBlur radius={0.5} />
      <>{q.lens && <ChromaticAberration offset={new THREE.Vector2(0.00045, 0.0006)} radialModulation modulationOffset={0.35} />}</>
      {/* Light: the corners of the room and the art at the frame's edge stay readable. */}
      <Vignette eskil={false} offset={0.3} darkness={0.45} />
      {/* Film grain, faint: it scales with brightness, and any stronger
          fizzes on white surfaces (the roof from the air was all sparkle). */}
      <>{q.lens && inside && <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.1} />}</>
      {/* The bong's high (high.ts): nothing, and no cost beyond one compare, until a few hits have been taken. */}
      <HighFx />
      <ToneMapping mode={ToneMappingMode.AGX} />
      {/* SMAA's high preset over its default: cleaner steps on the ceiling's rings, the rail and the glass frames while you turn
          (4× MSAA on High measured 15-20% more GPU time in the gallery and the garage for little more). */}
      <>{q.msaa === 0 && <SMAA preset={SMAAPreset.HIGH} />}</>
    </EffectComposer>
  )
}

export function StationScene({ graphics }: { graphics: Graphics }) {
  const q = QUALITY[graphics]
  const mode = useStation((s) => s.mode)
  const intro = useStation((s) => s.intro !== 'done')
  const [dpr, setDpr] = useState(Math.min(q.maxDpr, window.devicePixelRatio || 1))
  useEffect(() => setDpr(Math.min(QUALITY[graphics].maxDpr, window.devicePixelRatio || 1)), [graphics])
  // Nothing to draw behind the power-up screen. (Rendering on demand there
  // instead breaks the first-frame environment and shadow setup.)
  const asleep = useStore((s) => s.phase === 'offline')
  // While one of the desk's screens is up as your page, the room isn't
  // seen: stop drawing it (it carries on the moment you come back out).
  const screenUp = useStation((s) => s.screen?.phase === 'on')
  // Focus hides the room: once it has had a moment to draw its first frames, stop drawing it.
  const focusing = useStation((s) => s.focus && s.intro === 'done')
  // Clean view keeps the room and the view but takes the screens, cards, pads and holograms out of them.
  // Low graphics always draws the room that way (the panels keep their normal layout); the cars stay.
  const clean = useStation((s) => (s.clean || graphics === 'low') && s.intro === 'done')
  const [focusSettled, setFocusSettled] = useState(false)
  // Shed cost in steps while frames run slow (perf.tsx); 0 is the full look.
  const [shed, setShed] = useState(0)
  const hidden = useTabHidden()
  useEffect(() => {
    if (!focusing) return setFocusSettled(false)
    const t = setTimeout(() => setFocusSettled(true), 1500)
    return () => clearTimeout(t)
  }, [focusing])
  const paused = screenUp || focusSettled || hidden
  const cap = useRenderCap()
  if (asleep) return null
  return (
    // One renderer for every graphics level: a change of level is made in place, not by building a new canvas,
    // so the room, the cars and where you stand stay on screen. React Three Fiber updates the shadow map's type
    // when `shadows` changes, the post-processing chain rebuilds itself for a new multisampling, and what loads
    // per level keeps its current version until the new one is in (garagemats.ts, garagecars.tsx).
    <Canvas
      className="station-canvas"
      // PCF by name: the "soft" default is deprecated and three.js falls back to it anyway.
      shadows={q.shadows ? 'percentage' : false}
      frameloop={paused || cap ? 'never' : 'always'}
      dpr={cap || shed >= 2 ? Math.min(dpr, 1) : dpr}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ position: [0, 9.6, 15.2], fov: 38, near: 0.12, far: 4000 }}
      onPointerMissed={() => useStation.getState().select(null, false)}
      onCreated={({ gl }) => {
        // If the graphics card drops the context (too much for it, or a
        // driver reset), step down a quality level instead of sitting black.
        gl.domElement.addEventListener(
          'webglcontextlost',
          (e) => {
            e.preventDefault()
            stepDown(useHub.getState().prefs.graphics, 'The graphics card reset')
          },
          { once: true },
        )
      }}
    >
      <PerformanceMonitor
        flipflops={3}
        onDecline={() => setDpr((d) => Math.max(1, Math.round((d - 0.25) * 4) / 4))}
        onIncline={() => setDpr((d) => Math.min(q.maxDpr, Math.min(window.devicePixelRatio || 1, d + 0.25)))}
        onFallback={() => setDpr(1)}
      />
      <color attach="background" args={['#04060c']} />
      <SkyDriver />
      {/* What metal, stone and glass reflect: the room, and the sky through the glass. */}
      <HouseEnvironment size={q.env} />
      <RenderGovernor cap={cap} paused={paused} />
      {import.meta.env.DEV && <FrameProbe />}
      <BlankGuard graphics={graphics} />
      <AdaptiveQuality active={!cap && !paused} onLevel={setShed} />
      <ShadowThrottle />
      <ReflectionThrottle />
      <KeyLight q={q} />
      <Outside graphics={graphics} />
      {/* The room and the console stream in their models and textures; what's ready draws meanwhile. */}
      <ConsoleGuard what="room">
        <Suspense fallback={null}>
          <Lair graphics={graphics} reflector={q.reflector} />
        </Suspense>
      </ConsoleGuard>
      <ConsoleGuard what="estate">
        <Suspense fallback={null}>
          <Estate graphics={graphics} />
        </Suspense>
      </ConsoleGuard>
      <Grounds />
      {/* The garage behind the house: behind the camera from the desk, so nothing of it is drawn there. */}
      <ConsoleGuard what="garage">
        <Suspense fallback={null}>
          <Garage graphics={graphics} />
        </Suspense>
      </ConsoleGuard>
      {!clean && <ZoneLight />}
      <ConsoleGuard what="centre console">
        <Suspense fallback={null}>
          <Console graphics={graphics} />
        </Suspense>
      </ConsoleGuard>
      {/* The busy props below stay out of the floor mirrors (perf.tsx NoMirror). */}
      <NoMirror>
        {/* JARVIS himself, projected over the desk. */}
        {!clean && (
          <ConsoleGuard what="hologram">
            <Hologram />
          </ConsoleGuard>
        )}
        {!clean && <Links />}
        {!clean && <Clusters />}
        {!clean && (
          <ConsoleGuard what="project pads">
            <ProjectPads />
          </ConsoleGuard>
        )}
        {!clean && <Foundry />}
        {/* Hidden, not unmounted, in Clean view: the drones and Dum-E keep their place and pose for when it ends. */}
        <group visible={!clean}>
          <ConsoleGuard what="drones">
            <Suspense fallback={null}>
              <Drones />
            </Suspense>
          </ConsoleGuard>
          <ConsoleGuard what="robot">
            <Suspense fallback={null}>
              <Robot />
            </Suspense>
          </ConsoleGuard>
          <FloorWorks />
        </group>
      </NoMirror>
      {/* Dust hanging in the light. */}
      {q.dust > 0 && <Sparkles key={q.dust} count={q.dust} scale={[18, 4, 16]} position={[0, 2.3, -2]} size={1.2} speed={0.08} opacity={0.18} color="#cdd8ff" noise={1} />}
      <Rain count={q.rain} />
      <BarTable />
      <BongSpot />
      <Terrace />
      <HouseDress />
      <ContactShadows />
      <Starlight />
      <ConsoleGuard what="wall art">
        <WallArt graphics={graphics} />
      </ConsoleGuard>
      <ConsoleGuard what="real art">
        <RealArt />
      </ConsoleGuard>
      {mode === 'walk' && (
        <>
          <WalkControls />
          <TimeScale />
          <HandProps />
        </>
      )}
      <Controls />
      <CameraRig />
      <CleanCamera />
      <TalkFraming />
      <ScreenFlight />
      <IntroFlight />
      <LabelProjector />
      {/* Ambient occlusion and grain only once in the house: occlusion works
          from the depth buffer, which is coarse at the fly-in's distances
          (the view reaches 4 km) and adds nothing out there. */}
      <Post q={q} dof={mode === 'talk' && graphics !== 'low' && !intro && shed === 0} inside={!intro} />
    </Canvas>
  )
}

