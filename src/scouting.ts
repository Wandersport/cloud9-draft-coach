import { championById, roles, syntheticMatches } from './data.ts'
import { counterPick, weaknesses } from './advice.ts'
import type { Champion, Match, Opponent, Side } from './data.ts'
import { assignRoles, currentGame, lockedHeroes, nextPhase, phases, picks, whyUnavailable } from './draft.ts'
import type { Draft } from './draft.ts'

export type Filters = { opponentId: string; patch: string; stage: string }
export const stages = [
  { id: 'all', label: 'All games' }, { id: 'opening', label: 'Game 1' },
  { id: 'middle', label: 'Games 2–3' }, { id: 'late', label: 'Games 4–5' },
]

export function selectMatches(filters: Filters, matches: Match[] = syntheticMatches): Match[] {
  return matches.filter(match => match.opponentId === filters.opponentId
    && (filters.patch === 'all' || match.patch === filters.patch)
    && (filters.stage === 'all' || (filters.stage === 'opening' && match.game === 1)
      || (filters.stage === 'middle' && match.game >= 2 && match.game <= 3)
      || (filters.stage === 'late' && match.game >= 4)))
}

export function frequencies(matches: Match[], field: 'picks' | 'bans') {
  const counts = new Map<string, number>()
  for (const match of matches) for (const id of new Set(match[field])) {
    if (championById.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return [...counts].map(([id, count]) => ({ id, name: championById.get(id)!.name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export const percent = (count: number, total: number) => total ? Math.round(count / total * 100) : null

export function summarize(matches: Match[]) {
  const counts = <K extends 'junglePath' | 'firstSetup' | 'earlyTrade'>(key: K, options: Match[K][]) =>
    options.map(label => ({ label, count: matches.filter(match => match[key] === label).length }))
  const sideRate = (side: Side) => {
    const sample = matches.filter(match => match.side === side)
    return { side, total: sample.length, wins: sample.filter(match => match.won).length }
  }
  return {
    games: matches.length,
    series: new Set(matches.map(match => match.seriesId)).size,
    picks: frequencies(matches, 'picks'), bans: frequencies(matches, 'bans'),
    jungle: counts('junglePath', ['Top', 'Bottom', 'Invade']),
    objectives: counts('firstSetup', ['Dragon', 'Grubs']),
    trades: counts('earlyTrade', ['Dragon for Grubs', 'Grubs for Dragon', 'No cross-map trade']),
    sides: [sideRate('blue'), sideRate('red')],
  }
}

export function composition(team: Champion[]) {
  const assignment = assignRoles(team)
  const trait = (key: 'engage' | 'peel' | 'waveclear') => team.reduce((sum, champion) => sum + champion[key], 0)
  return {
    assigned: [...assignment].map(([role, champion]) => ({ role, champion: champion.name })),
    risks: weaknesses(team),
    gaps: roles.filter(role => !assignment.has(role)),
    flex: team.filter(champion => champion.roles.length > 1)
      .map(champion => ({ champion: champion.name, roles: champion.roles })),
    damage: { AD: team.filter(champion => champion.damage === 'AD').length,
      AP: team.filter(champion => champion.damage === 'AP').length,
      Mixed: team.filter(champion => champion.damage === 'Mixed').length },
    engage: trait('engage'), peel: trait('peel'), waveclear: trait('waveclear'),
    curve: team.length ? team[0].curve.map((_, index) =>
      Math.round(team.reduce((sum, champion) => sum + champion.curve[index], 0) / team.length)) : [],
  }
}

export function recommendations(matches: Match[], draft: Draft) {
  if (!matches.length) return [{ title: 'Broaden the sample', reason: 'No matches in this selection. Change the patch or series stage to recover scouting context.' }]
  const stats = summarize(matches)
  const next = nextPhase(draft)
  const locked = lockedHeroes(draft)
  const threat = stats.picks.find(pick => !whyUnavailable(draft, pick.id))
  const lost = stats.picks.find(pick => locked.has(pick.id))
  const path = [...stats.jungle].sort((a, b) => b.count - a.count)[0]
  const objective = [...stats.objectives].sort((a, b) => b.count - a.count)[0]
  const result = []
  const option = counterPick(draft)
  if (option) result.push(option)
  for (const side of ['blue', 'red'] as const) {
    const risks = weaknesses(picks(currentGame(draft), side))
    if (risks.length) result.push({ title: `${side === 'blue' ? 'Blue' : 'Red'} watchlist`, reason: risks.join(' · ') })
  }
  if (threat) result.push({ title: `Prepare for ${threat.name}`,
    reason: `Picked in ${threat.count}/${stats.games} filtered games and available now. ${next?.kind === 'ban' ? 'Consider a ban if it protects your planned lane matchup.' : 'Keep a counter ready or revisit the ban during the next ban phase.'}` })
  if (lost) result.push({ title: `Plan around the ${lost.name} lock`,
    reason: `Seen in ${lost.count}/${stats.games} filtered games. An earlier pick removes it for both sides, so review the opponent’s remaining options.` })
  result.push({ title: path.label === 'Invade' ? 'Guard jungle entrances' : `Track the ${path.label.toLowerCase()}-side route`,
    reason: `Their most frequent observed opener was ${path.label.toLowerCase()} (${path.count}/${stats.games}). First setup favored ${objective.label} (${objective.count}/${stats.games}). Check lane priority before contesting or trading across the map.` })
  return result
}

export function prepData(opponent: Opponent, filters: Filters, matches: Match[], draft: Draft) {
  return {
    schemaVersion: 1, source: 'Synthetic demonstration data', opponent, filters, matches,
    scouting: summarize(matches), recommendations: recommendations(matches, draft),
    draft: { ...draft, phases, gameNumber: draft.games.length, next: nextPhase(draft) ?? null,
      historyLocks: [...lockedHeroes(draft)], champions: [...championById.values()],
      compositions: { blue: composition(picks(currentGame(draft), 'blue')), red: composition(picks(currentGame(draft), 'red')) } },
  }
}

const escape = (value: string) => value.replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

export function printableSheet(data: ReturnType<typeof prepData>) {
  const { scouting, draft, filters } = data
  const lines = (entries: { label: string; count: number }[]) => entries.map(entry =>
    `<li>${escape(entry.label)} · ${entry.count}/${scouting.games}</li>`).join('')
  const frequencyLines = (entries: typeof scouting.picks) =>
    lines(entries.slice(0, 5).map(entry => ({ label: entry.name, count: entry.count })))
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sidecall prep sheet</title>
<style>body{font:15px/1.5 system-ui;margin:32px auto;padding:0 20px;max-width:900px;color:#162338}h1,h2,h3{line-height:1.15}section{break-inside:avoid}small{color:#394960}@media print{body{margin:0}}</style>
<h1>Sidecall · ${escape(data.opponent.name)}</h1><p>${escape(data.source)} · Patch ${escape(filters.patch)} · ${escape(stages.find(stage => stage.id === filters.stage)?.label ?? filters.stage)} · ${scouting.games} games across ${scouting.series} series</p>
<section><h2>Coach notes</h2>${data.recommendations.map(note => `<h3>${escape(note.title)}</h3><p>${escape(note.reason)}</p>`).join('')}</section>
<section><h2>Scouting</h2><h3>Priority picks</h3><ul>${frequencyLines(scouting.picks)}</ul><h3>Priority bans</h3><ul>${frequencyLines(scouting.bans)}</ul>
<h3>Jungle path</h3><ul>${lines(scouting.jungle)}</ul><h3>First objective setup</h3><ul>${lines(scouting.objectives)}</ul><h3>Early trades</h3><ul>${lines(scouting.trades)}</ul>
<h3>Side performance</h3><ul>${scouting.sides.map(side => `<li>${side.side} · ${side.total ? `${side.wins}/${side.total} wins` : 'No games'}</li>`).join('')}</ul></section>
<h2>Series draft · Game ${draft.gameNumber}</h2><p>${draft.next ? `Next action: ${draft.next.side} ${draft.next.kind}` : 'Game complete'}</p><p>History locks: ${draft.historyLocks.length ? draft.historyLocks.map(id => escape(championById.get(id)?.name ?? id)).join(', ') : 'None'}</p>
${draft.games.map((game, index) => `<section><h3>Game ${index + 1}</h3>${game.length ? `<ol>${game.map(action => `<li>${action.side} ${action.kind} · ${escape(championById.get(action.championId)?.name ?? action.championId)}</li>`).join('')}</ol>` : '<p>No actions yet.</p>'}</section>`).join('')}
<section><h2>Current compositions</h2>${Object.entries(draft.compositions).map(([side, comp]) => `<h3>${side}</h3><p>${comp.assigned.map(slot => `${slot.role}: ${escape(slot.champion)}`).join(' · ') || 'No picks'}</p><p>Gaps: ${comp.gaps.join(', ') || 'None'} · AD/AP/Mixed: ${comp.damage.AD}/${comp.damage.AP}/${comp.damage.Mixed} · Engage/Peel/Waveclear: ${comp.engage}/${comp.peel}/${comp.waveclear}</p><p>Flex: ${comp.flex.map(entry => `${escape(entry.champion)} (${entry.roles.join('/')} )`).join(', ') || 'None'} · Power at 5–35m: ${comp.curve.join(' / ') || 'No picks'}</p>`).join('')}</section></html>`
}
