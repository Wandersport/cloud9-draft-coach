import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { opponents, roles } from './data'
import type { Champion, Role, Side } from './data'
import { advance, currentGame, demo, draftCatalog, draftRoster, finish, lockedHeroes, nextPhase, phases, picks, selectChampion, startDraft, undo, whyUnavailable } from './draft'
import type { Draft } from './draft'
import { composition, percent, prepData, printableSheet, recommendations, reviewJson, selectMatches, stages, summarize } from './scouting'
import { banOutlook } from './advice'
import { BanSimulator, SeriesComparison } from './coaching'
import { bundledHistory, importHistory, maxHistoryBytes, sampleHistory } from './history'
import type { History } from './history'
import { seriesDiff } from './series'
import './styles.css'

function Mark({ children }: { children: string }) {
  return <span aria-hidden="true" className="mark">{children}</span>
}

function PowerChart({ blue, red }: { blue: number[]; red: number[] }) {
  const x = (index: number) => 62 + index * 90
  const y = (value: number) => 182 - value * 1.65
  const points = (values: number[]) => values.map((value, index) => `${x(index)},${y(value)}`).join(' ')
  return <>
    <div className="chart-head"><div><h2>Power windows</h2><p>Composition strength by game minute</p></div>
      <div className="legend"><span className="blue">● Blue</span><span className="red">◆ Red</span></div></div>
    <svg className="power-chart" viewBox="0 0 644 220" role="img"
      aria-label={`Relative strength at 5, 10, 15, 20, 25, 30 and 35 minutes. Blue: ${blue.join(', ') || 'no picks'}. Red: ${red.join(', ') || 'no picks'}.`}>
      <defs><linearGradient id="chartFill" x2="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#52e1f4" stopOpacity=".24" /><stop offset="1" stopColor="#52e1f4" stopOpacity="0" />
      </linearGradient></defs>
      {[0, 25, 50, 75, 100].map(value => <g key={value}><path d={`M54 ${y(value)} H616`} className="gridline" />
        <text x="46" y={y(value) + 5} textAnchor="end">{value}</text></g>)}
      {[5, 10, 15, 20, 25, 30, 35].map((minute, index) => <g key={minute}>
        <path d={`M${x(index)} 17 V182`} className="gridline vertical" />
        <text x={x(index)} y="209" textAnchor="middle">{minute}m</text></g>)}
      {blue.length > 0 && <polygon points={`62,182 ${points(blue)} 602,182`} fill="url(#chartFill)" />}
      {([['blue', blue], ['red', red]] as const).map(([side, values]) => values.length > 0 &&
        <g key={side} className={side}><polyline points={points(values)} fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeDasharray={side === 'red' ? '6 4' : undefined} strokeLinejoin="round" />
          {values.map((value, index) => side === 'blue' ?
            <circle key={index} cx={x(index)} cy={y(value)} r="3.5" fill="#121922" stroke="currentColor" strokeWidth="2" /> :
            <rect key={index} x={x(index) - 3} y={y(value) - 3} width="6" height="6" fill="currentColor"
              transform={`rotate(45 ${x(index)} ${y(value)})`} />)}</g>)}
      {(!blue.length && !red.length) && <text x="320" y="106" textAnchor="middle">Add a draft pick to reveal the curve</text>}
    </svg>
    <p className="chart-note">0–100 relative power · Mean of current picks</p>
  </>
}

function download(filename: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function MetricList({ title, entries, total, tone = 'blue' }: {
  title: string; entries: { label: string; count: number }[]; total: number; tone?: Side
}) {
  return <div className={`metric-list ${tone}`}><h3>{title}</h3>
    {total === 0 && <p>No games in this selection.</p>}
    {total > 0 && entries.map(entry => <div className="metric" key={entry.label}>
      <div><span>{entry.label}</span><span>{percent(entry.count, total)}% <small>{entry.count}/{total}</small></span></div>
      <div className="track" aria-hidden="true"><div style={{ width: `${entry.count / total * 100}%` }} /></div>
    </div>)}
  </div>
}

function Lineup({ team, side }: { team: Champion[]; side: Side }) {
  const comp = composition(team)
  const lateChange = comp.curve.length ? comp.curve[6] - comp.curve[1] : null
  return <div className={`lineup ${side}`}>
    <div className="lineup-title"><h3>{side === 'blue' ? 'Blue side' : 'Red side'}</h3><span>{team.length}/5 picks</span></div>
    <ul className="positions">{roles.map(role => <li key={role}><span>{role}</span>
      <strong>{comp.assigned.find(slot => slot.role === role)?.champion ?? 'Open slot'}</strong></li>)}</ul>
    <div className="tags"><span>{comp.damage.AD} AD</span><span>{comp.damage.AP} AP</span><span>{comp.damage.Mixed} Mixed</span></div>
    <dl className="traits"><div><dt>Engage</dt><dd>{comp.engage}</dd></div><div><dt>Peel</dt><dd>{comp.peel}</dd></div>
      <div><dt>Waveclear</dt><dd>{comp.waveclear}</dd></div><div><dt>Late vs 10m</dt><dd>{lateChange === null ? '·' : `${lateChange > 0 ? '+' : ''}${lateChange}`}</dd></div></dl>
    <p><strong>Role gaps</strong> {comp.gaps.join(', ') || 'None'}</p>
    <p><strong>Flex</strong> {comp.flex.map(entry => `${entry.champion} (${entry.roles.join('/')})`).join(', ') || 'None'}</p>
    {comp.risks.length > 0 && <p><strong>Watch</strong> {comp.risks.join(' · ')}</p>}
    {team.length > comp.assigned.length && <p>{team.length - comp.assigned.length} pick(s) have no compatible open role.</p>}
  </div>
}

function App() {
  const [draft, setDraft] = useState<Draft>(() => demo(2, 10))
  const [history, setHistory] = useState(bundledHistory)
  const [importMessage, setImportMessage] = useState('')
  const [importFailed, setImportFailed] = useState(false)
  const importRequest = useRef(0)
  const [enemy, setEnemy] = useState<Side>('red')
  const [simulatedBan, setSimulatedBan] = useState<string>()
  const [opponentId, setOpponent] = useState(opponents[0].id)
  const [patch, setPatch] = useState('all')
  const [stage, setStage] = useState('all')
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<Role | 'all'>('all')
  const [showUnavailable, setShowUnavailable] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [tab, setTab] = useState<'draft' | 'scouting' | 'series'>('draft')
  const [confirmLoad, setConfirmLoad] = useState(false)
  const game = currentGame(draft)
  const gameNumber = draft.games.length
  const phase = nextPhase(draft)
  const locks = lockedHeroes(draft)
  const catalog = draftCatalog(draft)
  const champions = draftRoster(draft)
  const blue = picks(game, 'blue', catalog)
  const red = picks(game, 'red', catalog)
  const opponent = history.opponents.find(entry => entry.id === opponentId) ?? history.opponents[0]
  const filters = { opponentId, patch, stage }
  const patches = [...new Set(history.matches.filter(match => match.opponentId === opponentId).map(match => match.patch))]
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  const matches = selectMatches(filters, history.matches)
  const stats = summarize(matches, catalog)
  const notes = recommendations(matches, draft)
  const outlook = banOutlook(matches, draft, enemy, simulatedBan)
  const teamLabel = phase?.side === 'blue' ? 'Blue' : 'Red'
  const matched = champions.filter(champion => champion.name.toLowerCase().includes(query.trim().toLowerCase())
    && (role === 'all' || champion.roles.includes(role)))
  const visible = matched.filter(champion => showUnavailable || !whyUnavailable(draft, champion.id))

  function update(next: Draft, message: string, clear = false) {
    setDraft(next)
    if (clear || (simulatedBan && whyUnavailable(next, simulatedBan))) setSimulatedBan(undefined)
    const following = nextPhase(next)
    setAnnouncement(`${message} ${following ? `Next: ${following.side} ${following.kind}.` : 'Game complete.'}`)
    if (clear) { setQuery(''); setRole('all'); setShowUnavailable(false) }
  }

  function applyHistory(next: History, message: string, failed = false) {
    if (next.champions !== history.champions) {
      update(startDraft(next.champions), 'Started a new draft for the active champion catalog.', true)
      setConfirmLoad(false)
    }
    setHistory(next)
    setOpponent(next.opponents[0].id)
    setPatch('all')
    setStage('all')
    setSimulatedBan(undefined)
    setImportFailed(failed)
    setImportMessage(message)
  }

  async function loadHistory(file: File) {
    const request = ++importRequest.current
    setImportFailed(false)
    setImportMessage('Checking coach history…')
    try {
      if (file.size > maxHistoryBytes) throw new Error('Coach history must be 5 MiB or smaller.')
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (request !== importRequest.current) return
      const result = importHistory(file.name, content)
      if (result.error) {
        applyHistory(result.history, `${result.error} Restored all 150 bundled matches.`, true)
      } else {
        const matchCount = result.history.matches.length
        const teamCount = result.history.opponents.length
        applyHistory(result.history, `Imported ${matchCount} match ${matchCount === 1 ? 'record' : 'records'} across ${teamCount} ${teamCount === 1 ? 'opponent' : 'opponents'}.`)
      }
    } catch (error) {
      if (request !== importRequest.current) return
      const reason = error instanceof Error && file.size > maxHistoryBytes ? error.message : 'Could not read the file as UTF-8.'
      applyHistory(bundledHistory, `${reason} Restored all 150 bundled matches.`, true)
    }
  }

  function exportFile(format: 'json' | 'html') {
    const data = prepData(opponent, filters, matches, draft, history.source, enemy, simulatedBan)
    const filename = `sidecall-${opponent.id}-game-${gameNumber}.${format}`
    download(filename, format === 'json' ? 'application/json' : 'text/html',
      format === 'json' ? reviewJson(data) : printableSheet(data))
    setAnnouncement(`Downloaded ${filename}.`)
  }

  return <>
    <a className="skip" href="#main">Skip to workspace</a>
    <header className="appbar"><div className="appbar-inner">
      <div className="brand"><svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#55e4f2" />
        <path d="M7 21l8-10h5l-8 10zm10 0 8-10h-3l-8 10z" fill="#101620" /><circle cx="23" cy="21" r="2" fill="#101620" /></svg>
        <span>Sidecall</span></div>
      <nav aria-label="Workspace"><button aria-current={tab === 'draft' ? 'page' : undefined} onClick={() => setTab('draft')}>Draft room</button>
        <button aria-current={tab === 'scouting' ? 'page' : undefined} onClick={() => setTab('scouting')}>Scouting</button>
        <button aria-current={tab === 'series' ? 'page' : undefined} onClick={() => setTab('series')}>Series diff</button></nav>
      <span className="source"><span aria-hidden="true">●</span> {history.source === 'imported' ? 'Coach history' : 'Synthetic data'}</span>
    </div></header>
    <main id="main" tabIndex={-1}>
      <div className="intro"><div><p className="eyebrow"><Mark>⌁</Mark> SERIES PREPARATION</p>
        <h1>{tab === 'draft' ? 'Draft room' : tab === 'scouting' ? 'Opponent scouting' : 'Fearless Series Diff'}</h1>
        <p>{tab === 'draft' ? 'Plan the series. Track what stays off the board.' : tab === 'scouting' ? 'Find repeatable draft and map tendencies in the selected sample.' : 'Review the draft and its changes across the best of five.'}</p></div>
        <div className="exports"><button onClick={() => exportFile('json')}><Mark>↓</Mark> Export JSON</button>
          <button onClick={() => exportFile('html')}><Mark>↓</Mark> Prep sheet</button></div></div>
      <details className="panel import-panel">
        <summary>Coach history <span>{history.matches.length} records · {history.source === 'imported' ? 'Imported' : 'Bundled'}</span></summary>
        <p>Load a UTF-8 coach CSV or JSON file up to 5 MiB. The file stays in this tab.</p>
        <div className="import-controls">
          <label>Import match history<input type="file" accept=".csv,.json,text/csv,application/json" onChange={event => {
            const file = event.target.files?.[0]
            if (file) void loadHistory(file)
            event.target.value = ''
          }} /></label>
          {(['csv', 'json'] as const).map(format => <button key={format} onClick={() => {
            download(`sidecall-sample.${format}`, format === 'csv' ? 'text/csv' : 'application/json', sampleHistory(format))
            setAnnouncement(`Downloaded the ${format.toUpperCase()} coach history sample.`)
          }}>Sample {format.toUpperCase()}</button>)}
          {history.source === 'imported' && <button onClick={() => {
            importRequest.current++
            applyHistory(bundledHistory, 'Restored all 150 bundled matches.')
          }}>Use bundled history</button>}
        </div>
        <p className={importFailed ? 'import-error' : ''} role="status">{importMessage}</p>
      </details>
      <div className="filters panel">
        <label>Opponent<select value={opponentId} onChange={event => { setOpponent(event.target.value); setPatch('all') }}>{history.opponents.map(entry =>
          <option value={entry.id} key={entry.id}>{entry.name}</option>)}</select></label>
        <label>Patch<select value={patch} onChange={event => setPatch(event.target.value)}><option value="all">All patches</option>
          {patches.map(entry => <option key={entry}>{entry}</option>)}</select></label>
        <label>Series stage<select value={stage} onChange={event => setStage(event.target.value)}>{stages.map(entry =>
          <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>
        <div className="sample"><strong>{stats.games} games</strong><span>{stats.series} series · {opponent.region}</span></div>
      </div>
      {tab === 'series' ? <SeriesComparison games={seriesDiff(draft)} catalog={catalog} /> : <div className="workspace">
        <div className="primary">
          {tab === 'draft' ? <>
            <section className="panel chart" aria-label="Composition timeline"><PowerChart blue={composition(blue).curve} red={composition(red).curve} /></section>
            <section className="panel board" aria-labelledby="board-title">
              <div className="section-head"><div><h2 id="board-title">Draft board</h2><p>Best of five · Global pick locks</p></div>
                <div className="board-tools">
                  <button disabled={gameNumber === 1 && !game.length} onClick={() => update(undo(draft), 'Undid the last draft step.')}>Undo</button>
                  <button onClick={() => { update(demo(5, 12, draft.roster), 'Loaded a mid-draft Game 5 scenario.', true); setConfirmLoad(false) }}>Load Game 5</button>
                  <button onClick={() => setConfirmLoad(!confirmLoad)} aria-expanded={confirmLoad}>New series</button>
                </div></div>
              {confirmLoad && <div className="phasebar"><span>Clear this board and start Game 1?</span>
                <button onClick={() => { update(startDraft(draft.roster), 'Started a new series.', true); setConfirmLoad(false) }}>Start empty series</button></div>}
              <ol className="game-steps" aria-label="Series progress">{Array.from({ length: 5 }, (_, index) =>
                <li key={index} aria-current={index + 1 === gameNumber ? 'step' : undefined}
                  className={index + 1 < gameNumber ? 'done' : ''}>
                  <span>{index + 1 < gameNumber ? '✓' : index + 1}</span> Game {index + 1}
                </li>)}</ol>
              <div className="phasebar">
                <div><strong className={phase?.side}>{phase ? `${teamLabel} to ${phase.kind}` : gameNumber === 5 ? 'Series board complete' : 'Game complete'}</strong>
                  <small>{game.length}/20 actions · {locks.size} history locks</small></div>
                {phase ? <button className="accent" onClick={() => update(finish(draft), `Auto-completed Game ${gameNumber}.`)}>Auto-finish game</button>
                  : gameNumber < 5 && <button className="accent" onClick={() => update(advance(draft), `Started Game ${gameNumber + 1}.`, true)}>Advance to Game {gameNumber + 1}</button>}
              </div>
              <ol className="action-strip" aria-label="Ordered draft phases">{phases.map((step, index) => {
                const name = game[index] && catalog.get(game[index].championId)?.name
                return <li key={index} className={`${step.side} ${name ? 'taken' : ''}`}
                  aria-current={index === game.length ? 'step' : undefined}
                  title={`${index + 1}. ${step.side} ${step.kind}${name ? `: ${name}` : ''}`}>
                  <span aria-hidden="true">{step.kind === 'ban' ? 'B' : 'P'}</span>
                  <span className="sr">{index + 1}. {step.side} {step.kind}{name && `: ${name}`}</span></li>
              })}</ol>
              <div className="game-bans" aria-label="Current game bans">
                {(['blue', 'red'] as const).map(side => {
                  const bans = game.filter(action => action.kind === 'ban' && action.side === side)
                  return <div key={side} className={side}><strong>{side} bans · {bans.length}/5</strong>
                    <p>{bans.map(action => catalog.get(action.championId)?.name).join(' · ') || 'No bans yet'}</p></div>
                })}
              </div>
              <div className="lineups"><Lineup team={blue} side="blue" /><Lineup team={red} side="red" /></div>
              <details className="history"><summary>Action log and previous games</summary>
                {draft.games.map((actions, index) => <details key={index} open={index === gameNumber - 1}>
                  <summary>Game {index + 1} · {actions.length} actions</summary>
                  {actions.length ? <ol>{actions.map(action => <li key={action.championId}>
                    <span className={action.side}>{action.side} {action.kind}</span> · {catalog.get(action.championId)?.name}</li>)}</ol> : <p>No actions yet.</p>}
                </details>)}</details>
            </section>
          </> : <>
            <section className="panel scouting"><div className="section-head"><div><h2>Pick and ban frequencies</h2>
              <p>Share of filtered games where {opponent.name} picked or banned each champion.</p></div></div>
              <div className="metrics"><MetricList title="Most picked" total={stats.games}
                entries={stats.picks.slice(0, 8).map(entry => ({ label: entry.name, count: entry.count }))} />
                <MetricList title="Most banned" total={stats.games} tone="red"
                  entries={stats.bans.slice(0, 8).map(entry => ({ label: entry.name, count: entry.count }))} /></div>
            </section>
            <section className="panel scouting"><h2>Early map tendencies</h2><div className="metrics">
              <MetricList title="Jungle path" total={stats.games} entries={stats.jungle} />
              <MetricList title="First objective setup" total={stats.games} tone="red" entries={stats.objectives} />
              <MetricList title="Early cross-map trade" total={stats.games} entries={stats.trades} />
              <div className="side-rates"><h3>Side win rate</h3>{stats.sides.map(entry => <div key={entry.side} className={entry.side}>
                <span>{entry.side} side</span><strong>{entry.total ? `${percent(entry.wins, entry.total)}% · ${entry.wins}/${entry.total} wins` : 'No games'}</strong>
              </div>)}</div></div></section>
          </>}
        </div>
        <aside className="secondary" aria-label="Coaching tools">
          {tab === 'draft' && <section className="panel pool"><div className="section-head"><div><h2>Champion pool</h2>
            <p>{phase ? `${teamLabel} ${phase.kind} · Choose a champion` : 'Review the pool or advance the series'}</p></div></div>
            <div className="pool-filters">
              <label className="sr" htmlFor="champ-search">Search champions</label>
              <input id="champ-search" placeholder="Search champions" type="search" value={query} onChange={event => setQuery(event.target.value)} />
              <label className="sr" htmlFor="role-filter">Champion role</label>
              <select id="role-filter" value={role} onChange={event => setRole(event.target.value as Role | 'all')}><option value="all">All roles</option>
                {roles.map(entry => <option key={entry}>{entry}</option>)}</select>
            </div>
            <div className="pool-meta"><span>{visible.length} shown / {champions.length}</span>
              <label><input type="checkbox" checked={showUnavailable} onChange={event => setShowUnavailable(event.target.checked)} /> Show unavailable</label></div>
            <div className="pool-list" role="region" aria-label="Champion options" tabIndex={0}>
              {visible.length === 0 && <p>{!phase ? 'Game complete. Show unavailable to review the pool.'
                : matched.length > 0 ? `${matched.length} matching ${matched.length === 1 ? 'champion is' : 'champions are'} unavailable. Enable Show unavailable to see why.`
                : 'No champions match these filters.'}</p>}
              {visible.map(champion => {
                const unavailable = whyUnavailable(draft, champion.id)
                return <button className="champion" key={champion.id} disabled={!!unavailable}
                  onClick={() => {
                    update(selectChampion(draft, champion.id), `${teamLabel} ${phase?.kind}: ${champion.name}.`)
                    document.getElementById('champ-search')?.focus()
                  }}>
                  <span className={`tile ${champion.damage.toLowerCase()}`} aria-hidden="true">{champion.name.split(' ').map(word => word[0]).join('').slice(0, 2)}</span>
                  <span><strong>{champion.name}</strong><small>{unavailable ?? `${champion.roles.join(' / ')} · ${champion.damage} · ${champion.archetype}`}</small></span>
                  <span aria-hidden="true">{unavailable ? '·' : '+'}</span></button>
              })}
            </div></section>}
          {tab === 'draft' && <BanSimulator outlook={outlook}
            options={outlook.banPending ? champions.filter(champion => !whyUnavailable(draft, champion.id)) : []}
            scenario={outlook.banPending ? simulatedBan : undefined} onScenario={setSimulatedBan}
            onSide={side => { setEnemy(side); setSimulatedBan(undefined) }} />}
          <section className="panel notes"><div className="section-head"><div><h2>Coach readout</h2><p>{opponent.name} · {stats.games} filtered games</p></div></div>
            {notes.map(note => <article key={note.title}><h3>{note.title}</h3><p>{note.reason}</p></article>)}
            {stats.games === 0 && (patch !== 'all' || stage !== 'all') && <button onClick={() => {
              setPatch('all')
              setStage('all')
              setAnnouncement('Reset scouting patch and series stage filters.')
            }}>Reset scouting filters</button>}
            {tab === 'draft' && <button onClick={() => setTab('scouting')}>View scouting breakdown <Mark>↗</Mark></button>}
          </section>
        </aside>
      </div>}
      <footer>Sidecall · {history.source === 'imported' ? 'Coach-supplied match history' : 'Fictional scouting and champion data'}</footer>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr">{announcement}</div>
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
