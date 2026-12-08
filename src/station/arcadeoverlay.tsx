import { arcadeInput, useArcade, type ArcadeKey } from './garagearcade'
import { leaveCabinet } from './walk'

/**
 * While you play at the garage's cabinet: the game, its score and the controls, as buttons for a mouse or a
 * finger (the keyboard does the same: arrows or W A S D steer, Enter or Space starts, M or Tab is the menu,
 * Escape leaves). Shown only at the cabinet.
 */
export function ArcadeOverlay() {
  const active = useArcade((s) => s.active)
  const game = useArcade((s) => s.game)
  const phase = useArcade((s) => s.phase)
  const score = useArcade((s) => s.score)
  if (!active) return null
  const press = (k: ArcadeKey) => (e: React.PointerEvent) => {
    e.preventDefault()
    arcadeInput(k)
  }
  const pad = (k: ArcadeKey, label: string, glyph: string) => (
    <button type="button" className={`st-arcade-key st-arcade-${k}`} aria-label={label} onPointerDown={press(k)}>
      {glyph}
    </button>
  )
  return (
    <div className="st-arcade" role="group" aria-label="Arcade controls">
      <p className="st-arcade-status" aria-live="polite">
        {game} · {phase === 'menu' ? 'choose a game' : phase === 'play' ? `score ${score}` : `game over · ${score}`}
      </p>
      <div className="st-arcade-pad">
        {pad('up', 'Up', '▲')}
        {pad('left', 'Left', '◀')}
        {pad('down', 'Down', '▼')}
        {pad('right', 'Right', '▶')}
      </div>
      <div className="st-arcade-actions">
        <button type="button" className="st-arcade-btn" onPointerDown={press('start')}>
          Start
        </button>
        <button type="button" className="st-arcade-btn" onPointerDown={press('menu')}>
          Menu
        </button>
        <button type="button" className="st-arcade-btn st-arcade-leave" onClick={leaveCabinet}>
          Leave <kbd>Esc</kbd>
        </button>
      </div>
    </div>
  )
}
