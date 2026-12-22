/** Domain data shared by the draft, scouting calculations and future data adapters. */
export const roles = ['Top', 'Jungle', 'Mid', 'Carry', 'Support'] as const
export type Role = typeof roles[number]
export type Side = 'blue' | 'red'
export type Champion = {
  id: string
  name: string
  roles: readonly Role[]
  archetype: string
  damage: 'AD' | 'AP' | 'Mixed'
  engage: number
  peel: number
  waveclear: number
  /** Relative power at 5, 10, 15, 20, 25, 30 and 35 minutes. */
  curve: readonly number[]
}
export type Opponent = { id: string; name: string; tag: string; region: string }
export type Match = {
  id: string
  seriesId: string
  opponentId: string
  patch: string
  game: number
  side: Side
  won: boolean
  picks: string[]
  bans: string[]
  junglePath: 'Top' | 'Bottom' | 'Invade'
  firstSetup: 'Dragon' | 'Grubs'
  earlyTrade: 'Dragon for Grubs' | 'Grubs for Dragon' | 'No cross-map trade'
}

const profiles = {
  vanguard: ['Vanguard', 'AD', 5, 3, 2, [48, 65, 77, 80, 74, 69, 64]],
  diver: ['Diver', 'AD', 4, 1, 2, [63, 76, 80, 75, 66, 62, 54]],
  warden: ['Warden', 'Mixed', 2, 5, 2, [39, 49, 59, 71, 77, 80, 83]],
  skirmisher: ['Skirmisher', 'Mixed', 3, 2, 3, [67, 80, 75, 71, 68, 61, 58]],
  controller: ['Controller', 'AP', 3, 4, 5, [38, 48, 58, 71, 80, 87, 91]],
  artillery: ['Artillery', 'AP', 1, 2, 5, [49, 55, 67, 76, 81, 84, 87]],
  assassin: ['Assassin', 'AP', 3, 1, 3, [54, 74, 84, 82, 71, 63, 57]],
  marksman: ['Marksman', 'AD', 1, 1, 4, [41, 52, 65, 77, 85, 91, 94]],
  tempo: ['Tempo carry', 'AD', 2, 1, 4, [69, 77, 79, 74, 68, 62, 60]],
  enchanter: ['Enchanter', 'AP', 1, 5, 2, [40, 49, 62, 72, 81, 87, 92]],
} as const

type RosterEntry = [string, keyof typeof profiles, Role?]
const roster: Record<Role, RosterEntry[]> = {
  Top: [
    ['Ardent Crag', 'vanguard'], ['Basalt Regent', 'warden'], ['Cinderwake', 'diver', 'Jungle'],
    ['Dusk Anvil', 'vanguard'], ['Ember Quill', 'skirmisher', 'Mid'], ['Flint Harrow', 'diver'],
    ['Granite Vow', 'warden', 'Support'], ['Hollow Spur', 'skirmisher'], ['Iron Orchard', 'vanguard'],
    ['Juniper Pike', 'diver'], ['Kestrel Bastion', 'warden'], ['Lode Sentinel', 'controller', 'Mid'],
    ['Marrow Gate', 'vanguard'], ['Northglass', 'skirmisher'], ['Obsidian Helm', 'diver', 'Jungle'],
  ],
  Jungle: [
    ['Ash Circuit', 'diver'], ['Briar Hound', 'skirmisher'], ['Copper Talon', 'vanguard', 'Top'],
    ['Drift Stalker', 'assassin', 'Mid'], ['Echo Rook', 'vanguard'], ['Fallow Wisp', 'controller'],
    ['Gale Hewer', 'diver'], ['Hush Lantern', 'warden', 'Support'], ['Ivory Track', 'skirmisher'],
    ['Jasper Claw', 'diver'], ['Knell Rider', 'assassin'], ['Lumen Burrow', 'vanguard'],
    ['Mire Current', 'controller'], ['Needle Vale', 'skirmisher', 'Top'], ['Ore Warden', 'warden'],
  ],
  Mid: [
    ['Aster Coil', 'controller'], ['Blue Flare', 'artillery'], ['Cipher Thorn', 'assassin'],
    ['Dawn Script', 'controller'], ['Eclipse Vane', 'assassin'], ['Frost Loom', 'controller', 'Support'],
    ['Glyph Veil', 'artillery'], ['Halo Shard', 'artillery', 'Carry'], ['Iris Tide', 'controller'],
    ['Jade Pulse', 'skirmisher', 'Top'], ['Kiln Whisper', 'assassin'], ['Lucent Arc', 'artillery'],
    ['Mirror Relay', 'controller'], ['Night Prism', 'assassin', 'Jungle'], ['Opal Rift', 'artillery'],
  ],
  Carry: [
    ['Amber Fuse', 'tempo'], ['Brass Comet', 'marksman'], ['Cobalt Finch', 'marksman'],
    ['Delta Sable', 'tempo', 'Mid'], ['Ember Reed', 'marksman'], ['Flicker Bow', 'tempo'],
    ['Gilded Wire', 'marksman'], ['Harbor Shot', 'tempo'], ['Iron Lark', 'marksman'],
    ['Jet Current', 'marksman'], ['Keel Spark', 'tempo'], ['Lunar Sight', 'marksman'],
    ['Moth Signal', 'artillery', 'Mid'], ['Nimbus Bolt', 'tempo'], ['Ocher Rail', 'marksman'],
  ],
  Support: [
    ['Anchor Bloom', 'warden'], ['Bright Mantle', 'enchanter'], ['Chalk Beacon', 'vanguard'],
    ['Dew Compass', 'enchanter'], ['Ether Bell', 'warden', 'Top'], ['Fable Post', 'vanguard'],
    ['Glass Arbor', 'enchanter', 'Mid'], ['Hearth Chain', 'warden'], ['Ink Halo', 'controller'],
    ['Juno Lantern', 'enchanter'], ['Kite Banner', 'vanguard'], ['Lowtide Vow', 'warden'],
    ['Moss Anthem', 'enchanter'], ['Nacre Wall', 'vanguard'], ['Orbit Staff', 'controller', 'Mid'],
  ],
}

export const champions: Champion[] = roles.flatMap(role => roster[role].map(([name, profile, flex]) => {
  const [archetype, damage, engage, peel, waveclear, curve] = profiles[profile]
  return { id: name.toLowerCase().replaceAll(' ', '-'), name, roles: flex ? [role, flex] : [role],
    archetype, damage, engage, peel, waveclear, curve }
}))
export const championById = new Map(champions.map(champion => [champion.id, champion]))

export const opponents: Opponent[] = [
  { id: 'ironveil', name: 'Ironveil', tag: 'IVL', region: 'Tempo and dive' },
  { id: 'breakwater', name: 'Breakwater', tag: 'BKW', region: 'Front to back' },
  { id: 'silverfen', name: 'Silverfen', tag: 'SVF', region: 'Flexible lanes' },
]

export const patches = ['26.04', '26.03', '26.02']
const seriesLengths = [3, 5, 4, 3, 5, 4, 5, 3, 4, 5, 4, 5]

function seededMatches(): Match[] {
  return opponents.flatMap((opponent, team) => seriesLengths.flatMap((length, series) => {
    const pool = roles.map(role => champions.filter(champion => champion.roles[0] === role))
    const seriesId = `${opponent.id}-${String(series + 1).padStart(2, '0')}`
    const priorPicks = new Set<string>()
    // A best of five ends on the third win, never before the final record.
    const seriesWon = (series * 7 + team * 2) % 11 < [7, 6, 5][team]
    const winSlots = [(series + team) % (length - 1), (series + team + 1) % (length - 1)]
    return Array.from({ length }, (_, index): Match => {
      const patchIndex = Math.floor(series / 4)
      const side = (index + series + team) % 2 === 0 ? 'blue' : 'red'
      const picks = pool.map((lane, laneIndex) =>
        lane[(index * 2 + team * 3 + laneIndex + patchIndex + (series % (laneIndex === 1 ? 2 : 3))) % lane.length].id)
      const banOptions = pool.map((lane, laneIndex) =>
        lane[(index * 3 + team + laneIndex + series % 2 + patchIndex + 4) % lane.length].id)
      const blockedBans = new Set([...priorPicks, ...picks])
      const bans = [...new Set([...banOptions, ...champions.map(champion => champion.id)])]
        .filter(id => !blockedBans.has(id)).slice(0, 5)
      picks.forEach(id => priorPicks.add(id))
      const pattern = (series * 3 + index * 7 + team) % 10
      const firstSetup = pattern < [7, 3, 5][team] ? 'Dragon' : 'Grubs'
      return { id: `${seriesId}-g${index + 1}`, seriesId, opponentId: opponent.id,
        patch: patches[patchIndex], game: index + 1, side,
        won: seriesWon === (index === length - 1 || winSlots.includes(index)),
        picks, bans,
        junglePath: pattern < [7, 4, 5][team] ? (team === 0 ? 'Bottom' : 'Top')
          : pattern < 9 ? (team === 0 ? 'Top' : 'Bottom') : 'Invade',
        firstSetup,
        earlyTrade: (series + index * 2 + team) % 5 < 3
          ? firstSetup === 'Dragon' ? 'Dragon for Grubs' : 'Grubs for Dragon'
          : 'No cross-map trade' }
    })
  }))
}

/** JSON-compatible, deterministic fictional match records. No remote data is fetched. */
export const syntheticMatches: Match[] = seededMatches()
