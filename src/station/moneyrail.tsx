import { useHub, type View } from '../hub/client'
import { useNeedQueue, useTick } from '../dash/state'
import { useStation } from './stationStore'
import './moneyrail.css'
import './rhythm.css'

/**
 * The three things that make money, one tap each: the next step waiting on
 * you, the leads call batch, and what the client sites are doing. Every value
 * is read from the hub as it is; nothing is rounded up or invented.
 */

type Tone = 'ok' | 'warn' | 'bad' | 'off'
type Chip = { id: string; label: string; value: string; tone: Tone; view: View; title: string }

const OPEN = new Set(['open', 'in_progress'])

function useChips(): Chip[] {
  useTick(30000)
  const s = useHub((x) => x.state)
  const queue = useNeedQueue()
  if (!s) return []
  const need = s.need
  const top = queue[0]
  const callsOpen = Object.values(s.items).filter((i) => i.id.startsWith('leads:call:') && OPEN.has(i.state)).length
  const held = need?.held.calls ?? 0
  const sites = s.projects.automaton?.sites ?? null
  const live = sites?.filter((x) => x.check?.state === 'verified').length ?? 0
  const down = sites?.filter((x) => x.check?.state === 'mismatch' || x.check?.state === 'unreachable').length ?? 0
  const ready = sites?.filter((x) => x.stage === 'client_ready' || x.stage === 'approved').length ?? 0
  const calls: Pick<Chip, 'value' | 'tone' | 'title'> = need?.testingFinished && callsOpen
    ? { value: `${callsOpen} to call`, tone: 'warn', title: 'The call batch is ready: open Needs for the first call' }
    : held
      ? { value: `${held} held until testing is done`, tone: 'off', title: 'Calls wait until you say testing is finished (Needs)' }
      : { value: 'none queued', tone: 'off', title: 'No calls are waiting' }
  return [
    {
      id: 'next',
      label: 'Next step',
      value: top ? top.title : 'All clear',
      tone: top ? 'warn' : 'ok',
      view: 'needs',
      title: top ? `${queue.length} waiting. Open the top step` : 'Nothing is waiting on you',
    },
    { id: 'calls', label: 'Calls', view: 'needs', ...calls },
    {
      id: 'sites',
      label: 'Client sites',
      value: !sites ? 'unavailable' : `${live} live · ${ready} ready${down ? ` · ${down} down` : ''}`,
      tone: !sites ? 'off' : down ? 'bad' : live ? 'ok' : 'off',
      view: 'automaton',
      title: sites ? 'Live = the public URL answered and shows the business. Open Automaton for every site' : 'Site status is not readable right now',
    },
  ]
}

export function MoneyRail({ where }: { where: 'station' | 'bar' }) {
  const chips = useChips()
  const go = useHub((x) => x.go)
  if (!chips.length) return null
  return (
    <div className={`mr mr-${where}`} role="group" aria-label="Money">
      {chips.map((c) => (
        <button key={c.id} type="button" className={`mr-chip t-${c.tone}`} onClick={() => (where === 'station' && c.view === 'needs' ? useStation.getState().openNeeds() : go(c.view))} title={c.title}>
          <span className="mr-k">{c.label}</span>
          <span className="mr-v">{c.value}</span>
        </button>
      ))}
    </div>
  )
}
