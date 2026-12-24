import { roles } from './data.ts'
import type { Side } from './data.ts'
import { assignRoles, draftCatalog, phases, picks } from './draft.ts'
import type { Draft } from './draft.ts'

export function seriesDiff(draft: Draft) {
  const catalog = draftCatalog(draft)
  const locks: string[] = []
  const sides: Side[] = ['blue', 'red']
  return Array.from({ length: 5 }, (_, index) => {
    const game = draft.games[index]
    const previous = draft.games[index - 1]
    const before = [...locks]
    const previousBans = previous?.filter(action => action.kind === 'ban').map(action => action.championId) ?? []
    const bans = game?.filter(action => action.kind === 'ban').map(action => action.championId) ?? []
    const status = !game ? 'Unplayed' : game.length === phases.length ? 'Complete' : 'In progress'
    if (game) {
      for (const action of game) if (action.kind === 'pick') locks.push(action.championId)
    }
    const lineups = sides.map(side => {
      const lineup = picks(game ?? [], side, catalog)
      const currentRoles = assignRoles(lineup)
      const previousRoles = assignRoles(picks(previous ?? [], side, catalog))
      return { side, slots: roles.map(role => {
        const current = currentRoles.get(role)?.id ?? null
        const prior = previousRoles.get(role)?.id ?? null
        return { role, current, previous: prior, changed: Boolean(game && previous && prior !== current) }
      }), unassigned: lineup.filter(champion => ![...currentRoles.values()].includes(champion)).map(champion => champion.id) }
    })
    return { number: index + 1, status, actions: game?.length ?? 0, lineups,
      locks: game ? before : [], newLocks: game ? locks.slice(before.length) : [],
      bans, newBans: game ? bans.filter(id => !previousBans.includes(id)) : [],
      repeatedBans: bans.filter(id => previousBans.includes(id)),
      releasedBans: game ? previousBans.filter(id => !bans.includes(id)) : [] }
  })
}
