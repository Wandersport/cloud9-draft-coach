import type { Champion, Match, Role, Side } from './data.ts'
import { assignRoles, currentGame, draftCatalog, draftRoster, nextPhase, phases, picks, whyUnavailable } from './draft.ts'
import type { Draft } from './draft.ts'

export function weaknesses(team: Champion[]) {
  if (team.length < 2) return []
  const gaps: string[] = []
  if (team.every(c => c.damage === 'AD')) gaps.push('Add AP against armor')
  if (team.every(c => c.damage === 'AP')) gaps.push('Add AD against magic resistance')
  for (const trait of ['engage', 'peel', 'waveclear'] as const) {
    if (team.every(c => c[trait] < 4)) gaps.push(`Low ${trait}`)
  }
  if (team.every(c => c.curve[6] < c.curve[1])) gaps.push('Power dips by 35 min')
  return gaps
}

function rankPick(draft: Draft, side: Side, blocked?: string, scoutedThreat?: Champion) {
  const game = currentGame(draft)
  const catalog = draftCatalog(draft)
  const own = picks(game, side, catalog)
  const enemy = picks(game, side === 'blue' ? 'red' : 'blue', catalog)
  if (own.length >= 5) return
  const diving = enemy.filter(champion => champion.engage >= 4).length
  const scoutedDive = !diving && scoutedThreat && scoutedThreat.engage >= 4
  const trait = diving || scoutedDive ? 'peel' : 'waveclear'
  const context = diving ? `${diving} opposing engage threat(s) on the board`
    : scoutedDive ? `${scoutedThreat.name} is a frequently picked available engage threat`
    : 'No hard engage in the opposing picks or leading available scouting threat'
  const gaps = weaknesses(own)
  let best: { id: string; name: string; score: number; role: Role; reason: string } | undefined
  for (const candidate of draftRoster(draft)) {
    if (candidate.id === blocked || whyUnavailable(draft, candidate.id)) continue
    const lineup = [...own, candidate]
    const slots = assignRoles(lineup)
    if (slots.size !== lineup.length) continue
    const remaining = weaknesses(lineup)
    const addressed = gaps.filter(gap => !remaining.includes(gap))
    const score = candidate[trait] + 2 * addressed.length
    if (best && best.score >= score) continue
    const role = [...slots].find(([, champion]) => champion === candidate)![0]
    best = { id: candidate.id, name: candidate.name, score, role,
      reason: `${context}. Prioritize ${trait} (${candidate[trait]}/5). ${addressed.length ? `Covers: ${addressed.join(', ')}.` : 'Keeps a distinct role for each pick.'}` }
  }
  return best
}

function leadingThreat(matches: Match[], draft: Draft, blocked?: string) {
  const catalog = draftCatalog(draft)
  const counts = new Map<string, number>()
  for (const match of matches) for (const id of new Set(match.picks)) {
    if (catalog.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const leader = [...counts].map(([id, count]) => ({ id, count, champion: catalog.get(id)! }))
    .sort((a, b) => b.count - a.count || a.champion.name.localeCompare(b.champion.name) || a.id.localeCompare(b.id))
    .find(entry => entry.id !== blocked && !whyUnavailable(draft, entry.id))
  return leader?.champion
}

export function counterPick(draft: Draft, matches: Match[] = []) {
  const next = nextPhase(draft)
  if (next?.kind !== 'pick') return
  const best = rankPick(draft, next.side, undefined, leadingThreat(matches, draft))
  if (best) return { title: `${next.side === 'blue' ? 'Blue' : 'Red'} option: ${best.name} at ${best.role}`, reason: best.reason }
  return { title: 'Revisit the last pick', reason: 'No legal option can give every current pick a separate role. Undo and check flex coverage.' }
}

export function banOutlook(matches: Match[], draft: Draft, enemy: Side, proposedBan?: string) {
  const game = currentGame(draft)
  const catalog = draftCatalog(draft)
  const own = enemy === 'blue' ? 'red' : 'blue'
  const remaining = phases.slice(game.length)
  const banPending = remaining.some(phase => phase.kind === 'ban' && phase.side === enemy)
  const pickPending = remaining.some(phase => phase.kind === 'pick' && phase.side === own)
  const observed = game.filter(action => action.side === enemy && action.kind === 'ban').map(action => action.championId)
  const sameSide = matches.filter(match => match.side === enemy)
  const matchingBans = sameSide.filter(match => observed.every(id => match.bans.includes(id)))
  const conditioned = observed.length > 0 && matchingBans.length > 0
  const sample = conditioned ? matchingBans : sameSide.length ? sameSide : matches
  const basis = conditioned ? 'same side with all recorded enemy bans'
    : sameSide.length ? 'same side' : 'both sides'
  const available = draftRoster(draft).filter(champion => !whyUnavailable(draft, champion.id))
  const banCounts = new Map<string, number>()
  if (banPending) {
    for (const match of sample) for (const id of new Set(match.bans)) banCounts.set(id, (banCounts.get(id) ?? 0) + 1)
  }
  const predictions = banPending ? available.map(({ id, name }) => ({
    id, name, count: banCounts.get(id) ?? 0,
  })).filter(entry => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).slice(0, 3) : []
  const scenario = proposedBan === undefined ? predictions[0]?.id : proposedBan
  const blocked = banPending && scenario && available.some(champion => champion.id === scenario) ? scenario : undefined
  const current = pickPending ? rankPick(draft, own, undefined, leadingThreat(sample, draft)) : undefined
  const pivot = pickPending && blocked ? rankPick(draft, own, blocked, leadingThreat(sample, draft, blocked)) : undefined
  return { enemy, own, banPending, pickPending, sample: sample.length, basis, observed: observed.length, predictions,
    blocked: blocked ? { id: blocked, name: catalog.get(blocked)!.name } : null,
    current: current ?? null, pivot: pivot ?? null }
}
