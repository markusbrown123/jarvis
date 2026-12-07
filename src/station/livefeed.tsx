import { elapsed } from '../hub/format'
import { useStation } from './stationStore'
import { FOCUS_LABEL, STATE_WORD, type FeedRow } from './feed'
import { useFeed } from './usefeed'
import './livefeed.css'

/** The live activity feed (feed.ts): one line per job or session on the current focus. */

function open(row: FeedRow) {
  const st = useStation.getState()
  if (row.kind === 'job') st.select({ kind: 'job', id: row.id, zone: 'jobs' })
  else {
    st.setDesk({ tab: 'code', session: row.id })
    st.setMode('talk')
  }
}

function Row({ row, compact }: { row: FeedRow; compact?: boolean }) {
  const detail = [row.stage, row.last].filter(Boolean)
  return (
    <button type="button" className={`feed-row s-${row.state}${compact ? ' compact' : ''}`} onClick={() => open(row)} title={[row.name, ...detail].join('\n')}>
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

/** Talk mode's strip above the composer: one line each, the first few. */
export function FeedStrip() {
  const rows = useFeed()
  const shown = rows.slice(0, 3)
  return (
    <div className="feed-strip" aria-label="Running now">
      {shown.length ? (
        <>
          {shown.map((r) => (
            <Row key={r.id} row={r} compact />
          ))}
          {rows.length > shown.length && <span className="feed-more">+{rows.length - shown.length} more</span>}
        </>
      ) : (
        <span className="feed-none">Nothing running</span>
      )}
    </div>
  )
}
