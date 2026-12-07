import { elapsed } from '../hub/format'
import { FOCUS_LABEL, STATE_WORD, type FeedRow } from './feed'
import { openRow } from './usefeed'
import './livefeed.css'

/** The live activity feed (feed.ts): one line per job or session on the current focus. */

function Row({ row }: { row: FeedRow }) {
  const detail = [row.stage, row.last].filter(Boolean)
  return (
    <button type="button" className={`feed-row s-${row.state}`} onClick={() => openRow(row)} title={[row.name, ...detail].join('\n')}>
      <i className="feed-dot" />
      <span className="feed-main">
        <span className="feed-name">
          <b>{FOCUS_LABEL[row.focus]}</b> {row.name}
        </span>
        <span className="feed-sub">
          {STATE_WORD[row.state]}
          {row.stage && ` · ${row.stage}`}
          {row.last && <span className="feed-last"> › {row.last}</span>}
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
