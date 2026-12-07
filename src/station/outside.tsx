import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useHub } from '../hub/client'
import { Aircraft } from './aircraft'
import { Boats } from './boats'
import { ShoreSpray } from './shorespray'
import { MAX_BOATS, SWELL, TRAIL, WAKES, WAVES_GLSL } from './wakes'
import { HOUSE } from './layout'
import { ATMOSPHERE_GLSL, SKY, SKY_COMMON, SKY_STATE, skyMaterial } from './sky'
import { Coast } from './coast'
import { SHORE_GLSL } from './coastland'
import { BREAK_GLSL } from './shorebreak'
import type { Graphics } from '../hub/client'

/**
 * What's outside the glass: the real sky over the sea, for this moment.
 *
 * The sky's colour comes from scattering sunlight (and moonlight) through
 * the atmosphere (sky.ts), worked out into a small table whenever the sun
 * moves; on top of it the sun's disc, the moon with its real phase lit from
 * the sun's side, the stars and a faint Milky Way turned to the right
 * sidereal time, and drifting clouds lit from the sun — white at noon, gold
 * and then pink at sunset, grey-blue in twilight.
 *
 * The sea far below works out its own waves per pixel and reflects that
 * sky and those clouds: the sun's glitter path by day, the moon's by night,
 * surf breaking white round the foot of the cliffs, boats' wakes and their
 * lights after dark (boats.tsx). The land round the bay is coast.tsx.
 */

const lutVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const lutFrag = /* glsl */ `
${ATMOSPHERE_GLSL}
uniform vec3 uSun;
uniform vec3 uMoon;
uniform float uSunI;
uniform float uMoonI;
uniform float uMoonLit;
uniform float uExposure;
uniform float uNight;
varying vec2 vUv;
void main() {
  float az = (vUv.x - 0.5) * 2.0 * PI;
  float y = vUv.y * vUv.y;
  float c = sqrt(max(1.0 - y * y, 0.0));
  vec3 d = vec3(cos(az) * c, max(y, 0.002), sin(az) * c);
  vec3 col = atmosphere(d, uSun, uSunI) + atmosphere(d, uMoon, uMoonI * uMoonLit);
  // Airglow and starlight: the sky's never quite black.
  col = col * uExposure + vec3(0.0016, 0.0028, 0.0065) * uNight;
  gl_FragColor = vec4(col, 1.0);
}`

const seaVert = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const seaFrag = /* glsl */ `
${SKY_COMMON}
${SHORE_GLSL}
#define BOATS ${MAX_BOATS}
uniform float uWaves;
uniform vec4 uBoats[BOATS];
uniform vec4 uBoatDim[BOATS];
uniform vec4 uBoatLights[16];
uniform vec3 uBoatLightCol[16];
uniform vec4 uTrail[BOATS * ${TRAIL}];
uniform vec4 uTrailBox[BOATS];
varying vec3 vWorld;

// The swell and the chop over it (wakes.ts WAVES, the same table boats.tsx
// rides) as surface slopes and a height; rougher in wind. World space, the
// sea's own clock: nothing on the water moves it.
${WAVES_GLSL}
vec2 slope(vec2 p, float t, float detail, float rough, float fp, out float hgt) {
  vec2 s = vec2(0.0);
  hgt = 0.0;
  for (int i = 0; i < WAVE_N; i++) {
    vec4 w = WAVE[i];
    float k = w.z;
    float ph = dot(w.xy, p) * k - t * sqrt(9.8 * k) * uWaves + WAVE_PH[i];
    // Sharper crests than a sine: slopes bunch at the tops of waves.
    float sn = sin(ph);
    float c = cos(ph);
    // A wave a pixel can't resolve is left out, not aliased into stripes.
    float g = (i < ${SWELL.count} ? ${SWELL.gain.toFixed(2)} : detail) * rough * (1.0 - smoothstep(0.9, 2.2, k * fp));
    // (The long swell lifts the sea more than it tilts it: full-strength slopes
    // tipped whole wave backs past the horizon into blotches.)
    s += w.xy * (w.w * k * 1.5 * g) * c * (1.0 + 0.6 * sn) * (i < ${SWELL.count} ? 0.6 : 1.0);
    hgt += w.w * 1.5 * g * (sn + 0.3 * sn * sn);
  }
  return s;
}

// Fine ripples on the waves: octaves at scales that never line up (each
// 1.93 times the last, each turned and drifting its own way), every one
// faded out once a pixel spans more than half of it, so nothing tiles or
// bands and the far water goes smooth instead of shimmering.
vec2 ripples(vec2 p, float t, float fp) {
  vec2 s = vec2(0.0);
  float k = 0.7;
  float a = 0.13;
  for (int i = 0; i < 5; i++) {
    float vis = 1.0 - smoothstep(0.3, 0.8, k * fp);
    if (vis > 0.002) {
      float fi = float(i);
      s += (vec2(vnoise(p * k + t * (0.3 + 0.11 * fi)), vnoise(p * k + 5.2 - t * (0.25 + 0.07 * fi))) - 0.5) * a * vis;
    }
    p = mat2(0.675, 0.738, -0.738, 0.675) * p + 11.3;
    k *= 1.93;
    a *= 0.55;
  }
  return s;
}

// Where the cliff meets the water, round the house (lair.py's cliff_edge).
float cliffFoot(vec2 p) {
  float a = atan(-p.y, p.x);
  float da = abs(atan(sin(a - PI * 0.5), cos(a - PI * 0.5)));
  float t = clamp((da - 1.658) / 0.96, 0.0, 1.0);
  return 24.4 + 40.0 * t * t * (3.0 - 2.0 * t) + 5.2;
}

${BREAK_GLSL}
// How far out to sea a point is from the waterline (negative under the land).
float shoreDist(vec2 p) {
  return min(length(p) - cliffFoot(p), -coastShore(p) - 1.0);
}

void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float detail = 1.0 - smoothstep(60.0, 450.0, dist);
  float wind = length(uWind);
  float rough = clamp(0.75 + wind * 0.05 + uRain * 0.25, 0.7, 1.6);
  // How much water one pixel covers (long and thin at a low angle).
  float fp = dist * 0.0009 / max(V.y, 0.05);
  float hgt;
  // At a low angle the far side of each wave hides behind the near one, so the slopes the eye can follow flatten out with the angle as well as the distance.
  vec2 s = slope(vWorld.xz, uTime, detail, rough, fp, hgt) * mix(1.0, 0.35, smoothstep(120.0, 900.0, dist)) * mix(0.45, 1.0, smoothstep(0.04, 0.4, V.y));
  float steepSwell = length(s);
  // Close up: ripples riding on the waves; rain only roughens them (rough above).
  float near = 1.0 - smoothstep(25.0, 220.0, dist);
  s += ripples(vWorld.xz, uTime, fp) * near * (1.0 + 0.5 * uRain);

  // Wakes, laid along the path each boat has already travelled (boats.tsx
  // fills uTrail from its own route, in world space): narrow and churned at
  // the stern, spreading and fading behind; the V of the bow waves opening
  // out from it. A stretch of wake stays where it was made and only fades,
  // so a turn leaves the old curve behind while the new wake follows the new
  // course. Jet skis' wakes are short-lived and dim: water, not white beams.
  float foam = 0.0;
  vec2 wp = vWorld.xz;
  for (int i = 0; i < BOATS; i++) {
    vec4 box = uTrailBox[i];
    if (box.w < 0.5 || length(wp - box.xy) > box.z) continue;
    vec4 dim = uBoatDim[i];
    float L = dim.x;
    float B = dim.y;
    bool ski = dim.z > 0.5;
    float bd = 1e6;
    float bs = 0.0;
    float ba = 0.0;
    float side = 1.0;
    vec2 tang = vec2(1.0, 0.0);
    for (int j = 0; j < ${TRAIL} - 1; j++) {
      vec4 ta = uTrail[i * ${TRAIL} + j];
      vec4 tb = uTrail[i * ${TRAIL} + j + 1];
      vec2 ab = tb.xy - ta.xy;
      float l2 = max(dot(ab, ab), 1e-4);
      float h = clamp(dot(wp - ta.xy, ab) / l2, 0.0, 1.0);
      vec2 q = ta.xy + ab * h;
      float d = length(wp - q);
      if (d < bd) {
        bd = d;
        bs = mix(ta.z, tb.z, h);
        ba = mix(ta.w, tb.w, h);
        side = sign(ab.x * (wp.y - q.y) - ab.y * (wp.x - q.x));
        tang = -ab / sqrt(l2);
      }
    }
    float sb = bs - L * 0.35;
    float tau = ski ? 4.5 : 12.0;
    float fade = exp(-ba / tau);
    float fresh = 0.3 + 0.7 * exp(-ba / (ski ? 1.0 : 3.0));
    float w = B * 0.42 + max(sb, 0.0) * (ski ? 0.03 : 0.045) + ba * 0.12;
    float n = vnoise(wp * 0.45 + vec2(uTime * 0.3, 0.0)) * 0.6 + vnoise(wp * 1.4 - uTime * 0.5) * 0.4;
    float trail = exp(-pow(bd / w, 2.0)) * smoothstep(-0.05 * L, 0.5 * L, sb);
    float arm = bd - max(sb, 0.0) * 0.354;
    float arms = exp(-pow(arm / (0.35 + max(sb, 0.0) * 0.02), 2.0)) * smoothstep(0.2 * L, 1.5 * L, sb) * exp(-ba / (tau * 1.5));
    float wk = ski ? 0.5 : 0.65;
    foam += (trail * (0.55 + 0.7 * n) * fade * fresh + arms * 0.45 * n) * wk;
    // The V's walls tilt the surface; small waves run across the wake, fixed where they were made.
    s += vec2(-tang.y, tang.x) * side * arms * 0.14 + tang * cos(sb * 0.9) * 0.05 * (trail * fade + arms);
    // The bow wave, at the hull itself.
    vec4 bb = uBoats[i];
    float bow = exp(-pow(length(wp - bb.xy - vec2(cos(bb.z), sin(bb.z)) * L * 0.45) / B, 2.0));
    foam += bow * (ski ? 0.45 : 0.6);
  }

  // The shore: how far out to sea this point is from the waterline, round the
  // foot of the house's cliffs and along the bay's rocks (ragged, not drawn
  // with a compass), and which way the shore lies from here.
  float shore = shoreDist(wp);
  vec2 toShore = -normalize(vec2(shoreDist(wp + vec2(1.0, 0.0)) - shore, shoreDist(wp + vec2(0.0, 1.0)) - shore) + 1e-5);
  float surf = 0.0;
  float d = shore + (vnoise(wp * 0.045) - 0.5) * 6.0 + (vnoise(wp * 0.2) - 0.5) * 2.0;
  if (d < 40.0) {
    // Sets of waves reach the rocks one stretch of shore after another, each
    // stretch on its own clock and each set its own strength (shorebreak.ts:
    // the same timing throws the spray up the rock face).
    float cyc = uTime * uWaves / BREAK_P + breakOffset(wp);
    float nset = floor(cyc);
    float u = cyc - nset;
    float since = u * BREAK_P;
    float S = breakStrength(nset, wp);
    // The incoming wave steepens and whitens over the last stretch before it hits.
    float crestAt = (1.0 - u) * BREAK_P * BREAK_V;
    // Thin lines a pixel can't hold shimmer and flash at a distance: there they fade into the soft patch below.
    float thin = 1.0 - smoothstep(0.6, 2.5, fp);
    float incoming = exp(-pow((d - crestAt) / (0.7 + 0.12 * crestAt), 2.0)) * (1.0 - smoothstep(3.0, 16.0, crestAt)) * S * thin;
    s += toShore * incoming * 0.22 * smoothstep(0.0, 3.0, d);
    // Impact: a burst of white against the rock, then a thin wash that spreads
    // out along the edge, drains back and fades before the next set.
    float splash = exp(-since * 1.6) * exp(-max(d, 0.0) / 3.0) * S * mix(0.5, 1.0, thin);
    float reach = (3.0 + 12.0 * S) * sin(3.14159 * clamp(since / 7.0, 0.0, 1.0));
    float lace = vnoise(wp * 0.9 + vec2(since * 0.3, 0.0)) * 0.6 + vnoise(wp * 2.7 - since * 0.2) * 0.4;
    // Far off the lace can't be resolved: there it is just a soft patch.
    lace = mix(smoothstep(0.38, 0.72, lace), 0.5, smoothstep(0.4, 2.0, fp));
    float wash = (1.0 - smoothstep(reach - 1.5, reach + 2.0, d)) * exp(-since / 5.0) * (0.35 + 0.65 * lace) * S * 1.1;
    // And always a thin line of foam clinging to the rock.
    float cling = exp(-max(d + 1.0, 0.0) / 2.2) * (0.35 + 0.3 * vnoise(wp * 0.7 + uTime * 0.2));
    surf = max(max(splash * 1.4, wash), cling) + incoming * 0.6;
    foam += surf;
  }

  // Soft foam only on the crests where they steepen and break (more in wind,
  // a few even in a calm): broken up by noise turned off the grid, faded out
  // with distance, never laid in lines.
  float steep = length(s);
  float hn = hgt / (rough * ${(1.5 * SWELL.gain * 2.2).toFixed(2)});
  float breaking = smoothstep(0.2, 0.42, steepSwell) * (0.3 + 0.7 * smoothstep(2.0, 9.0, length(uWind)));
  float crest = smoothstep(0.5, 0.95, hn);
  vec2 fq = mat2(0.8, 0.6, -0.6, 0.8) * vWorld.xz;
  float patchy = vnoise(fq * 0.21 + uTime * uWaves * 0.3) * 0.6 + vnoise(fq * 0.67 - uTime * uWaves * 0.5 + 3.7) * 0.4;
  float crestFoam = (breaking * (0.25 + 0.75 * patchy) + crest * smoothstep(0.5, 0.9, patchy) * 0.6) * detail * (1.0 - smoothstep(2.0, 8.0, fp));

  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  vec3 R = reflect(-V, N);
  // A facet tipped away from the camera reflects the next waves, not the
  // sky: it goes dark below (folding it back up drew a rim of the hazy
  // horizon round every wave, sand-coloured speckle all over the sea).
  float upward = R.y;
  R.y = max(R.y, 0.0) + 0.002;
  // Clouds' shadows drift across the water.
  float shade = 1.0 - 0.75 * cloudShadow(vWorld);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec4 cr = clouds(R, 3);
  // (Clouds low over the horizon smear out in the reflection rather than
  // breaking into speckles.)
  vec3 refl = mix(skyLut(R), cr.rgb, cr.a * 0.35 * smoothstep(0.06, 0.32, R.y));
  // The water itself: dark blue-green, lit by the sky; greener in the
  // shallows by the rocks, and through the backs of waves facing the sun.
  vec3 skyUp = skyLut(vec3(0.0, 1.0, 0.0));
  vec3 body = vec3(0.008, 0.04, 0.07) * (skyUp * 1.6 + uSunColor * 0.12 * shade);
  body += vec3(0.02, 0.09, 0.08) * exp(-max(shore, 0.0) / 14.0) * (skyUp + uSunColor * 0.2 * shade);
  // Sunlight through the backs of the waves: turquoise in the crests.
  body += vec3(0.0, 0.09, 0.075) * uSunColor * 0.22 * shade * smoothstep(0.05, 0.3, steep) * max(dot(normalize(vec3(-V.x, 0.0, -V.z)), -uSun), 0.2) * detail;
  // The swell shows in the water's own colour: lighter on the crests, darker in the troughs.
  body *= 1.0 + 0.2 * clamp(hn * 1.6, -1.0, 1.0);
  refl = mix(body * 1.4, refl, smoothstep(-0.4, 0.12, upward));
  vec3 c = mix(body, refl, fres);
  // The sun's glitter path by day, the moon's by night.
  float g = max(dot(R, uSun), 0.0);
  c += uSunColor * (pow(g, 2400.0) * 120.0 + pow(g, 160.0) * 1.4) * (1.0 - cr.a * 0.8) * shade;
  float gm = max(dot(R, uMoon), 0.0);
  c += uMoonColor * (pow(gm, 1600.0) * 10.0 + pow(gm, 110.0) * 0.12 + pow(gm, 24.0) * 0.025) * (1.0 - cr.a * 0.8);
  // Sparkle: tiny facets (pixel-sized, so they scale with distance) tip into the
  // sky for a moment and glint, here and gone across the whole sea.
  // (Smooth noise, turned off the world's axes: a hashed grid of cells drew
  // its own lines across the sea.)
  float cs = max(0.5, fp * 3.0);
  vec2 cell = mat2(0.8, 0.6, -0.6, 0.8) * vWorld.xz / cs;
  float h0 = vnoise(cell);
  float tw = pow(0.5 + 0.5 * sin(uTime * uWaves * (1.5 + 2.5 * h0) + h0 * 61.0), 22.0);
  vec2 tilt = (vec2(vnoise(cell + 7.1), vnoise(cell + 3.7)) - 0.5) * 0.34;
  vec3 R2 = reflect(-V, normalize(N + vec3(tilt.x, 0.0, tilt.y)));
  R2.y = max(R2.y, 0.0) + 0.002;
  float sparkle = tw * (0.15 + smoothstep(0.05, 0.25, steep)) * 0.35 * (1.0 - smoothstep(200.0, 1200.0, dist)) * (1.0 - cr.a * 0.7);
  c += (skyLut(R2) * 0.5 + uSunColor * pow(max(dot(R2, uSun), 0.0), 500.0) * 12.0 + uMoonColor * pow(max(dot(R2, uMoon), 0.0), 400.0) * 1.5) * sparkle * shade;
  // Boats' lights, glinting on the water after dark.
  for (int i = 0; i < 16; i++) {
    vec4 L = uBoatLights[i];
    if (L.w < 0.5) continue;
    vec3 toL = L.xyz - vWorld;
    float gl = max(dot(R, normalize(toL)), 0.0);
    // A light's glints fade with its distance from the water: a column under the boat, not specks at your feet.
    float lnear = 1.0 / (1.0 + dot(toL, toL) / 14400.0);
    c += uBoatLightCol[i] * (pow(gl, 2500.0) * 3.0 + pow(gl, 600.0) * 0.04) * lnear;
  }
  vec3 foamCol = skyUp * 1.6 + uSunColor * 0.5 * max(uSun.y, 0.0) * shade + uMoonColor * 0.05 + vec3(0.012, 0.016, 0.022) * uNight;
  // Breaking white water is brighter than the sea's thin foam: it faces the whole sky and the sun.
  c = mix(c, foamCol * mix(1.0, 1.25, clamp(surf, 0.0, 1.0)), clamp(foam, 0.0, 1.0) * 0.88);
  c = mix(c, foamCol, smoothstep(0.0, 1.0, crestFoam) * 0.4);
  // Into the haze at the horizon.
  vec3 haze = skyLut(normalize(vec3(-V.x, 0.01, -V.z)));
  c = mix(c, haze, smoothstep(260.0 * (1.0 - 0.8 * uFog), 1900.0 * (1.0 - 0.55 * uFog), dist) * mix(0.75, 1.0, uFog));
  c += vec3(0.6, 0.65, 0.85) * uFlash * 0.12;
  // A touch of dither, so a smooth dark gradient isn't quantised into bands.
  c += (hash12(gl_FragCoord.xy) - 0.5) * 0.004;
  gl_FragColor = vec4(c, 1.0);
}`

/**
 * The sky table: the atmosphere's colour in every direction, recomputed
 * (into a 128×64 texture) whenever the sky moves on.
 */
function SkyTable() {
  const gl = useThree((s) => s.gl)
  const pass = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(128, 64, { type: THREE.HalfFloatType, depthBuffer: false })
    target.texture.wrapS = THREE.RepeatWrapping
    // Smooth between the table's rows: stepped, the sky and every reflection of it band.
    target.texture.minFilter = THREE.LinearFilter
    target.texture.magFilter = THREE.LinearFilter
    target.texture.generateMipmaps = false
    const material = new THREE.ShaderMaterial({
      vertexShader: lutVert,
      fragmentShader: lutFrag,
      uniforms: { uSun: SKY.uSun, uMoon: SKY.uMoon, uSunI: SKY.uSunI, uMoonI: SKY.uMoonI, uMoonLit: { value: 0.5 }, uExposure: SKY.uExposure, uNight: SKY.uNight },
      depthTest: false,
      depthWrite: false,
    })
    const scene = new THREE.Scene()
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))
    SKY.uLut.value = target.texture
    return { target, material, scene, camera: new THREE.OrthographicCamera(), drawn: -1 }
  }, [])
  useFrame(() => {
    if (pass.drawn === SKY_STATE.version) return
    pass.drawn = SKY_STATE.version
    pass.material.uniforms.uMoonLit.value = SKY_STATE.moonLit
    const prev = gl.getRenderTarget()
    gl.setRenderTarget(pass.target)
    gl.render(pass.scene, pass.camera)
    gl.setRenderTarget(prev)
  })
  return null
}

export function Outside({ graphics }: { graphics: Graphics }) {
  const sky = useMemo(() => skyMaterial(true), [])
  const uniforms = useMemo(() => ({ ...SKY, ...WAKES, uWaves: { value: 1 } }), [])
  const sea = useMemo(() => new THREE.ShaderMaterial({ vertexShader: seaVert, fragmentShader: seaFrag, uniforms }), [uniforms])
  useFrame((st) => {
    const still = useHub.getState().prefs.reducedMotion
    SKY.uTime.value = st.clock.elapsedTime
    uniforms.uWaves.value = still ? 0 : 1
  })
  return (
    <group>
      <SkyTable />
      <mesh material={sky} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[1500, 48, 24]} />
      </mesh>
      <mesh material={sea} rotation-x={-Math.PI / 2} position-y={HOUSE.sea} renderOrder={-9}>
        <planeGeometry args={[4400, 4400, 1, 1]} />
      </mesh>
      <Coast graphics={graphics} />
      <Boats />
      <ShoreSpray />
      <Aircraft />
    </group>
  )
}
