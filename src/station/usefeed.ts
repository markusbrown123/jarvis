import { useHub } from '../hub/client'
import { useTick } from '../dash/state'
import { buildFeed, type FeedRow } from './feed'

/** The feed rows (feed.ts) from the hub's live state; re-read each second so elapsed times run. */
export function useFeed(): FeedRow[] {
  const jobs = useHub((s) => s.state?.jobs)
  const sessions = useHub((s) => s.code.sessions)
  useTick(1000)
  return buildFeed(jobs, sessions)
}
