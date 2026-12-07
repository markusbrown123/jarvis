import { Uniform } from 'three'
import { BlendFunction, Effect } from 'postprocessing'
import { wrapEffect } from '@react-three/postprocessing'

/**
 * Clean view's colour grade: a split tone, shadows pushed to teal and highlights to warm amber, a
 * touch more contrast and a little less colour, the look of a night-time trailer. Runs after the
 * tone mapping, on what will be shown. Inside the garage its shadows lean blue and violet, to
 * match the LEDs.
 */
const FRAG = /* glsl */ `
  uniform float uGarage;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 c = inputColor.rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    vec3 teal = vec3(0.80, 1.00, 1.06);
    vec3 warm = vec3(1.10, 1.00, 0.88);
    vec3 tint = mix(teal, warm, smoothstep(0.12, 0.78, l));
    c *= mix(vec3(1.0), tint, 0.85);
    c *= mix(vec3(1.0), vec3(0.9, 0.95, 1.14), uGarage * (1.0 - smoothstep(0.15, 0.7, l)));
    c = mix(vec3(l), c, 0.92);
    c = clamp((c - 0.5) * 1.07 + 0.5, 0.0, 1.0);
    outputColor = vec4(c, inputColor.a);
  }
`

/** How far the camera is inside the garage, 0..1 (garageroom.tsx eases it). */
export const GRADE = { garage: 0 }

class CineGradeEffect extends Effect {
  constructor() {
    super('CineGradeEffect', FRAG, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([['uGarage', new Uniform(0)]]) })
  }

  update() {
    this.uniforms.get('uGarage')!.value = GRADE.garage
  }
}

export const CineGrade = wrapEffect(CineGradeEffect)

/** What the depth of field focuses on, set by each shot (cinema.tsx) and read by the post-processing (StationScene.tsx Post). */
export const CINE = { focus: 12, range: 24 }
