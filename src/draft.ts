import { championById, champions, roles } from './data.ts'
import type { Champion, Role, Side } from './data.ts'

export type Phase = { side: Side; kind: 'ban' | 'pick' }
export type Action = Phase & { championId: string }
export type Draft = { games: Action[][]; roster?: Champion[] }
const B = 'blue'
const R = 'red'
const block = (kind: Phase['kind'], sides: Side[]): Phase[] => sides.map(side => ({ kind, side }))
export const phases = [
  ...block('ban', [B, R, B, R, B, R]),
  ...block('pick', [B, R, R, B, B, R]),
  ...block('ban', [R, B, R, B]),
  ...block('pick', [R, B, B, R]),
]

export const currentGame = (draft: Draft) => draft.games[draft.games.length - 1]
export const nextPhase = (draft: Draft): Phase | undefined => phases[currentGame(draft).length]
export const draftRoster = (draft: Draft) => draft.roster ?? champions
export const draftCatalog = (draft: Draft) => draft.roster
  ? new Map(draft.roster.map(champion => [champion.id, champion])) : championById
export const startDraft = (roster?: Champion[]): Draft => ({ games: [[]], ...(roster ? { roster } : {}) })

export function lockedHeroes(draft: Draft): Set<string> {
  return new Set(draft.games.slice(0, -1).flat().filter(action => action.kind === 'pick').map(action => action.championId))
}

export function whyUnavailable(draft: Draft, id: string): string | undefined {
  if (!(draft.roster ? draft.roster.some(champion => champion.id === id) : championById.has(id))) return 'Unknown champion'
  if (lockedHeroes(draft).has(id)) return 'Locked by a previous pick'
  const used = currentGame(draft).find(action => action.championId === id)
  if (used) return used.kind === 'pick' ? 'Already picked this game' : 'Banned this game'
  if (!nextPhase(draft)) return 'Game complete'
}

export function selectChampion(draft: Draft, id: string): Draft {
  const phase = nextPhase(draft)
  if (!phase || whyUnavailable(draft, id)) return draft
  return { ...draft, games: [...draft.games.slice(0, -1), [...currentGame(draft), { ...phase, championId: id }]] }
}

export function undo(draft: Draft): Draft {
  if (currentGame(draft).length) return { ...draft, games: [...draft.games.slice(0, -1), currentGame(draft).slice(0, -1)] }
  return draft.games.length > 1 ? { ...draft, games: draft.games.slice(0, -1) } : draft
}

export function advance(draft: Draft): Draft {
  return nextPhase(draft) || draft.games.length === 5 ? draft : { ...draft, games: [...draft.games, []] }
}

export function picks(game: Action[], side: Side, catalog = championById): Champion[] {
  return game.filter(action => action.side === side && action.kind === 'pick')
    .map(action => catalog.get(action.championId)!)
}

export function assignRoles(team: Champion[]): Map<Role, Champion> {
  const assigned = new Map<Role, Champion>()
  function place(champion: Champion, visited: Set<Role>): boolean {
    for (const role of champion.roles) {
      if (visited.has(role)) continue
      visited.add(role)
      const occupant = assigned.get(role)
      if (!occupant || place(occupant, visited)) {
        assigned.set(role, champion)
        return true
      }
    }
    return false
  }
  team.forEach(champion => place(champion, new Set()))
  return assigned
}

export function autoPick(draft: Draft): Draft {
  const phase = nextPhase(draft)
  if (!phase) return draft
  const legal = draftRoster(draft).filter(champion => !whyUnavailable(draft, champion.id))
  if (!legal.length) return draft
  const offset = (currentGame(draft).length * 7 + draft.games.length * 11) % legal.length
  const pool = [...legal.slice(offset), ...legal.slice(0, offset)]
  const team = picks(currentGame(draft), phase.side, draftCatalog(draft))
  const missing = roles.find(role => !assignRoles(team).has(role))
  const candidate = phase.kind === 'pick' ? pool.find(champion => champion.roles[0] === missing)
    ?? pool.find(champion => assignRoles([...team, champion]).size > assignRoles(team).size) ?? pool[0] : pool[0]
  return candidate ? selectChampion(draft, candidate.id) : draft
}

export function finish(draft: Draft): Draft {
  while (nextPhase(draft)) {
    const updated = autoPick(draft)
    if (updated === draft) break
    draft = updated
  }
  return draft
}

export function demo(game: number, actions: number, roster?: Champion[]): Draft {
  if (!Number.isInteger(game) || game < 1 || game > 5
    || !Number.isInteger(actions) || actions < 0 || actions > phases.length) {
    throw new RangeError('Demo requires Game 1 through 5 and 0 through 20 actions')
  }
  let draft = startDraft(roster)
  while (draft.games.length < game) draft = advance(finish(draft))
  for (let index = 0; index < actions; index++) draft = autoPick(draft)
  return draft
}
