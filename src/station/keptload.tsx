import { Component, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'

/**
 * useLoader for a texture set that changes with the graphics level, without a gap on screen. The first set
 * suspends as usual. When `urls` changes, the set already drawn stays in use while the new one loads in a
 * hidden child (`warm`, which the caller renders anywhere in its tree); once that is in, the next render swaps
 * to it from the loader's cache. If the new set fails to load, the current one simply stays.
 */
export function useKeptTextures(urls: string[]): { tex: THREE.Texture[]; warm: ReactNode } {
  const key = urls.join('\n')
  const [drawn, setDrawn] = useState(key)
  const tex = useLoader(THREE.TextureLoader, drawn.split('\n'))
  const warm =
    drawn === key ? null : (
      <Quiet key={key}>
        <Suspense fallback={null}>
          <Warm urls={urls} onReady={() => setDrawn(key)} />
        </Suspense>
      </Quiet>
    )
  return { tex, warm }
}

function Warm({ urls, onReady }: { urls: string[]; onReady: () => void }) {
  useLoader(THREE.TextureLoader, urls)
  useEffect(onReady, [onReady])
  return null
}

/** A failed set renders nothing; the one on screen stays. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
