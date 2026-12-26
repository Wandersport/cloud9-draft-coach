import { roles } from './data'
import type { Champion, Side } from './data'
import type { banOutlook } from './advice'
import type { seriesDiff } from './series'

export function BanSimulator({ outlook, options, scenario, onScenario, onSide }: {
  outlook: ReturnType<typeof banOutlook>
  options: Champion[]
  scenario?: string
  onScenario: (value: string | undefined) => void
  onSide: (value: Side) => void
}) {
  const { current, pivot, blocked, predictions } = outlook
  const reconsider = blocked && outlook.pickPending
  return <section className="panel simulator" aria-labelledby="outlook-title">
    <div className="section-head"><div><h2 id="outlook-title">Enemy ban outlook</h2>
      <p>Historical ban frequency among currently legal options.</p></div>
      <label>Enemy side<select value={outlook.enemy} onChange={event => onSide(event.target.value as Side)}>
        <option value="red">Red</option><option value="blue">Blue</option>
      </select></label>
    </div>
    <div aria-live="polite" aria-atomic="true" className="outlook">
      <p>{outlook.sample === 0
        ? '0 filtered games · no matches in this selection'
        : `${outlook.sample} filtered ${outlook.sample === 1 ? 'game' : 'games'} · ${outlook.basis}${outlook.observed > 0 && !outlook.basis.includes('recorded') ? ' · no match for all recorded bans on that side' : ''}`}</p>
      {predictions.length ? <ol className="prediction-list">{predictions.map(entry => <li key={entry.id}>
        <strong>{entry.name}</strong><span>{entry.count}/{outlook.sample} games</span>
      </li>)}</ol> : <p>{outlook.banPending ? 'No historical bans are eligible in this sample.' : 'No enemy ban turns remain this game.'}</p>}
      <span className="sr">{blocked && pivot ? `If ${blocked.name} is banned, ${pivot.name} at ${pivot.role}.` : ''}</span>
    </div>
    <div className="pivot"><h3>Counter pivot</h3>
      <label>Simulate enemy ban
        <select value={scenario ?? ''} disabled={!outlook.banPending}
          onChange={event => onScenario(event.target.value || undefined)}>
          <option value="">Use top prediction</option>
          {options.map(champion => <option value={champion.id} key={champion.id}>{champion.name}</option>)}
        </select>
      </label>
      <p>Tests one additional ban without changing the draft.</p>
      <dl>
        <div><dt>Current {outlook.own} option</dt><dd>{current ? <><strong>{current.name} · {current.role}</strong>
          <p>{current.reason}</p></> : outlook.pickPending ? 'No legal role-compatible pick.' : 'No friendly pick turns remain.'}</dd></div>
        {reconsider && <div><dt>If {blocked.name} is banned</dt><dd>{pivot ? <>
          <strong>{pivot.name} · {pivot.role}{current?.id === pivot.id && current?.role === pivot.role ? ' · Still available' : ''}</strong>
          <p>{pivot.reason}</p></> : 'No legal role-compatible pivot.'}</dd></div>}
      </dl>
    </div>
  </section>
}

export function SeriesComparison({ games, catalog }: {
  games: ReturnType<typeof seriesDiff>
  catalog: Map<string, Champion>
}) {
  const name = (id: string | null) => id ? catalog.get(id)?.name ?? id : 'Open'
  const names = (ids: string[]) => ids.map(name).join(' · ') || 'None'
  return <section className="panel comparison" aria-labelledby="series-title">
    <div className="section-head"><div><h2 id="series-title">Game 1 to 5 comparison</h2>
      <p>Compare assigned picks with the previous game. Prior picks lock globally, while bans expire on advance.</p></div></div>
    <p className="scroll-hint" id="series-scroll">Scroll across to compare all five games.</p>
    <div className="comparison-scroll" tabIndex={0} role="region" aria-label="Five game draft comparison" aria-describedby="series-scroll">
      <table>
        <thead><tr><th scope="col">Draft</th>{games.map(game => <th key={game.number} scope="col">
          Game {game.number}<small>{game.status}{game.status !== 'Unplayed' && ` · ${game.actions}/20`}</small></th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Carried locks</th>{games.map(game => <td key={game.number}>
            {game.status === 'Unplayed' ? 'Pending' : game.locks.length ? <details>
              <summary>{game.locks.length} locked</summary><p>{names(game.locks)}</p>
            </details> : 'None'}</td>)}</tr>
          <tr><th scope="row">Picks added to locks</th>{games.map(game => <td key={game.number}>
            {game.status === 'Unplayed' ? 'Pending' : game.newLocks.length ? <details>
              <summary>{game.newLocks.length} picks</summary><p>{names(game.newLocks)}</p>
            </details> : 'None'}</td>)}</tr>
          <tr><th scope="row">Ban changes</th>{games.map(game => <td key={game.number}>
            {game.status === 'Unplayed' ? 'Pending' : <details><summary>{game.bans.length} bans</summary>
              <p>New · {names(game.newBans)}</p><p>Repeated · {names(game.repeatedBans)}</p>
              <p>Prior bans off board · {names(game.releasedBans)}</p></details>}</td>)}</tr>
        </tbody>
        {(['blue', 'red'] as const).map((side, index) => <tbody key={side}>
          <tr className="compare-side"><th className={side} scope="rowgroup" colSpan={6}><span>{side} picks</span></th></tr>
          {roles.map((role, roleIndex) => <tr key={role}><th scope="row">{role}</th>{games.map(game => {
            const slot = game.lineups[index].slots[roleIndex]
            return <td key={game.number} className={slot.changed ? 'changed' : undefined}>
              {game.status === 'Unplayed' ? 'Pending' : name(slot.current)}
              {slot.changed && <small>Was {name(slot.previous)}</small>}
            </td>
          })}</tr>)}
          <tr><th scope="row">Unassigned</th>{games.map(game => <td key={game.number}>
            {game.status === 'Unplayed' ? 'Pending' : names(game.lineups[index].unassigned)}</td>)}</tr>
        </tbody>)}
      </table>
    </div>
  </section>
}
