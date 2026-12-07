import { useState } from 'react'
import { elapsed } from '../hub/format'
import { FOCUS_LABEL, STATE_WORD, type FeedRow } from './feed'
import { openRow, useFeed } from './usefeed'
import './livefeed.css'

/** The live activity feed (feed.ts): one line per job or session on the current focus. */

function Row({ row, compact }: { row: FeedRow; compact?: boolean }) {
  const detail = [row.stage, row.last].filter(Boolean)
  return (
    <button type="button" className={`feed-row s-${row.state}${compact ? ' compact' : ''}`} onClick={() => openRow(row)} title={[row.name, ...detail].join('\n')}>
      <i className="feed-dot" />
      <span className="feed-main">
        <span className="feed-name">
          <b>{FOCUS_LABEL[row.focus]}</b> {row.name}
        </span>
        <span className="feed-sub">
          {STATE_WORD[row.state]}
          {row.stage && ` · ${row.stage}`}
          {!compact && row.last && <span className="feed-last"> › {row.last}</span>}
        </span>
      </span>
      <span className="feed-time">{elapsed(row.since)}</span>
    </button>
  )
}

/** The Command-mode panel: every row, with its last output line. */
export function FeedList({ rows }: { rows: FeedRow[] }) {
  if (!rows.length) return <p className="feed-empty">Nothing running on the walkthroughs, the explorer or the websites.</p>
  return (
    <div className="feed-list">
      {rows.map((r) => (
        <Row key={r.id} row={r} />
      ))}
    </div>
  )
}

/** Talk mode's badge, on the right of the screen outside the chat: the live count of what is running, a click opens the list. Quiet (no heartbeat) rows and anything finished are left out; with nothing running it isn't shown. */
export function FeedBadge() {
  const rows = useFeed().filter((r) => r.state !== 'quiet')
  const [open, setOpen] = useState(false)
  if (!rows.length) return null
  const needs = rows.some((r) => r.state === 'needs')
  return (
    <aside className={`feed-badge${open ? ' open' : ''}${needs ? ' s-needs' : ''}`} aria-label="Running now">
      <button type="button" className="feed-badge-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <i className="feed-dot" />
        {rows.length} running <span aria-hidden>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="feed-badge-list">
          {rows.map((r) => (
            <Row key={r.id} row={r} compact />
          ))}
        </div>
      )}
    </aside>
  )
}
