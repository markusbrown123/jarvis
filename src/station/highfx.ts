import { Uniform, Vector2 } from 'three'
import { BlendFunction, Effect } from 'postprocessing'
import { wrapEffect } from '@react-three/postprocessing'
import { HIGH_VIEW, highLevel } from './high'

/**
 * The high's picture (high.ts): a little more colour, a warm cast, a soft glow round the bright parts and a faint
 * echo trailing behind a turn. Six taps for the glow and two for the echo, and nothing at all (one compare) when
 * the level is zero. It runs before the tone mapping, in the same pass, so it adds no pass of its own.
 */
const FRAG = /* glsl */ `
  uniform float uK;
  uniform vec2 uEcho;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    if (uK < 0.002) {
      outputColor = inputColor;
      return;
    }
    vec3 c = inputColor.rgb;
    vec3 e1 = texture2D(inputBuffer, uv + uEcho).rgb;
    vec3 e2 = texture2D(inputBuffer, uv + uEcho * 2.0).rgb;
    c = mix(c, e1 * 0.6 + e2 * 0.4, 0.22 * uK);
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472 + 0.4;
      vec3 s = texture2D(inputBuffer, uv + vec2(cos(a), sin(a)) * 0.011).rgb;
      glow += max(s - 0.9, 0.0);
    }
    c += glow * (0.5 / 6.0) * uK;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 1.0 + 0.3 * uK);
    c *= mix(vec3(1.0), vec3(1.07, 1.0, 0.9), 0.8 * uK);
    outputColor = vec4(c, inputColor.a);
  }
`

class HighFxEffect extends Effect {
  constructor() {
    super('HighFxEffect', FRAG, { blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, Uniform>([['uK', new Uniform(0)], ['uEcho', new Uniform(new Vector2())]]) })
  }

  update() {
    this.uniforms.get('uK')!.value = highLevel()
    ;(this.uniforms.get('uEcho')!.value as Vector2).set(HIGH_VIEW.echoX, HIGH_VIEW.echoY)
  }
}

export const HighFx = wrapEffect(HighFxEffect)
