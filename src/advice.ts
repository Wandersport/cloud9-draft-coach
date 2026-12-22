import { champions } from './data.ts'
import type { Champion } from './data.ts'
import { assignRoles, currentGame, nextPhase, picks, whyUnavailable } from './draft.ts'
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

// Rank only options that can take a distinct role, including after a flex swap.
export function counterPick(draft: Draft) {
  const next = nextPhase(draft)
  if (next?.kind !== 'pick') return
  const game = currentGame(draft)
  const own = picks(game, next.side)
  const enemy = picks(game, next.side === 'blue' ? 'red' : 'blue')
  const diving = enemy.filter(c => c.engage >= 4).length
  const trait = diving ? 'peel' : 'waveclear'
  const gaps = weaknesses(own)
  let best: { score: number; title: string; reason: string } | undefined
  for (const candidate of champions) {
    if (whyUnavailable(draft, candidate.id)) continue
    const lineup = [...own, candidate]
    const slots = assignRoles(lineup)
    if (slots.size !== lineup.length) continue
    const remaining = weaknesses(lineup)
    const addressed = gaps.filter(g => !remaining.includes(g))
    const score = candidate[trait] + 2 * addressed.length
    if (best && best.score >= score) continue
    const role = [...slots].find(([, c]) => c === candidate)![0]
    best = { score, title: `${next.side === 'blue' ? 'Blue' : 'Red'} option: ${candidate.name} at ${role}`,
      reason: `${diving ? `${diving} opposing engage threat(s)` : 'No opposing hard engage shown'}. Prioritize ${trait} (${candidate[trait]}/5). ${addressed.length ? `Covers: ${addressed.join(', ')}.` : 'Keeps a distinct role for each pick.'}` }
  }
  if (best) return { title: best.title, reason: best.reason }
  return { title: 'Revisit the last pick', reason: 'No legal option can give every current pick a separate role. Undo and check flex coverage.' }
}
