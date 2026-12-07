import { useHub } from '../hub/client'
import { useTick } from '../dash/state'
import { buildFeed, type FeedRow } from './feed'
import { useStation } from './stationStore'

/** The feed rows (feed.ts) from the hub's live state; re-read each second so elapsed times run. */
export function useFeed(): FeedRow[] {
  const jobs = useHub((s) => s.state?.jobs)
  const sessions = useHub((s) => s.code.sessions)
  useTick(1000)
  return buildFeed(jobs, sessions)
}

/** Open a feed row: a job's card in the station, or the desk's Claude Code session. */
export function openRow(row: FeedRow) {
  const st = useStation.getState()
  if (row.kind === 'job') st.select({ kind: 'job', id: row.id, zone: 'jobs' })
  else {
    st.setDesk({ tab: 'code', session: row.id })
    st.setMode('talk')
  }
}
