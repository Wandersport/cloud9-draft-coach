import { champions, opponents, syntheticMatches } from './data.ts'
import type { Champion, Match, Opponent } from './data.ts'
import { roles } from './data.ts'

export const maxHistoryBytes = 5 * 1024 * 1024
export const sourceLabels = {
  bundled: 'Synthetic demonstration data',
  imported: 'Imported coach history',
} as const

export type History = {
  source: keyof typeof sourceLabels
  opponents: Opponent[]
  matches: Match[]
  champions?: Champion[]
}
export const bundledHistory: History = { source: 'bundled', opponents, matches: syntheticMatches }
const opponentKeys = ['id', 'name', 'tag', 'region']
const matchKeys = ['id', 'seriesId', 'opponentId', 'patch', 'game', 'side', 'won', 'picks', 'bans',
  'junglePath', 'firstSetup', 'earlyTrade']
const championKeys = ['id', 'name', 'roles', 'archetype', 'damage', 'engage', 'peel', 'waveclear', 'curve']
const csvKeys = [...matchKeys, 'opponentName', 'opponentTag', 'opponentRegion']
const slug = /^[a-z0-9][a-z0-9_-]{0,63}$/
const patchPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,23}$/

function requireValid(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error(detail)
}

function record(value: unknown, required: string[], label: string, optional: string[] = []) {
  requireValid(value !== null && typeof value === 'object' && !Array.isArray(value), `${label} must be an object.`)
  const row = value as Record<string, unknown>
  requireValid(required.every(key => Object.hasOwn(row, key))
    && Object.keys(row).every(key => required.includes(key) || optional.includes(key)), `${label} has missing or unexpected fields.`)
  return row
}

const isId = (value: unknown) => typeof value === 'string' && slug.test(value)
const isText = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 100
  && value === value.trim() && !/[\p{Cc}\p{Cf}]/u.test(value)
const integerIn = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

function parseJson(text: string, label: string): unknown {
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { throw new Error(`${label} is malformed JSON.`) }
  // JSON.parse overwrites duplicate keys. Check decoded property names before accepting the value.
  const scopes: Set<string>[] = []
  for (const token of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"(\s*:)?|[{}]/g)) {
    if (token[0] === '{') scopes.push(new Set())
    else if (token[0] === '}') scopes.pop()
    else if (token[1]) {
      const key: string = JSON.parse(token[0].slice(0, -token[1].length))
      const scope = scopes[scopes.length - 1]
      requireValid(!scope.has(key), `${label} contains a duplicate property.`)
      scope.add(key)
    }
  }
  return parsed
}

function csvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start'
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (state === 'quoted') {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++ }
      else if (char === '"') state = 'closed'
      else field += char
    } else if (char === ',' || char === '\n' || char === '\r') {
      requireValid(char !== '\r' || text[index + 1] === '\n', 'CSV requires LF or CRLF line endings.')
      row.push(field)
      field = ''
      state = 'start'
      if (char !== ',') {
        if (char === '\r') index++
        rows.push(row)
        row = []
      }
    } else if (state === 'start' && char === '"') state = 'quoted'
    else {
      requireValid(state !== 'closed' && char !== '"', `Malformed CSV quoting in record ${rows.length + 1}.`)
      field += char
      state = 'plain'
    }
  }
  requireValid(state !== 'quoted', 'CSV has an unclosed quoted field.')
  if (state !== 'start' || row.length) rows.push([...row, field])
  return rows
}

function csvHistory(text: string) {
  const [header, ...rows] = csvRows(text)
  const hasRoster = header?.includes('champions')
  const expected = hasRoster ? [...csvKeys, 'champions'] : csvKeys
  requireValid(header?.length === expected.length && expected.every(key => header.includes(key)),
    'CSV header does not match the coach history format.')
  const teams = new Map<string, Opponent>()
  let roster: unknown
  const matches = rows.map((cells, index) => {
    requireValid(cells.length === header.length, `CSV record ${index + 2} has the wrong number of columns.`)
    const fields = Object.fromEntries(header.map((key, column) => [key, cells[column]]))
    const { opponentName, opponentTag, opponentRegion, champions: rosterCell, ...match } = fields
    requireValid(!hasRoster || (index === 0 ? rosterCell : rosterCell === ''),
      'The champions column requires one roster in the first match row only.')
    if (rosterCell) roster = parseJson(rosterCell, 'CSV champion catalog')
    const opponent = { id: match.opponentId, name: opponentName, tag: opponentTag, region: opponentRegion }
    const previous = teams.get(opponent.id)
    requireValid(!previous || (previous.name === opponent.name && previous.tag === opponent.tag && previous.region === opponent.region),
      `CSV record ${index + 2} changes opponent metadata.`)
    teams.set(opponent.id, opponent)
    return { ...match, game: /^[1-5]$/.test(match.game) ? Number(match.game) : match.game,
      won: match.won === 'true' ? true : match.won === 'false' ? false : match.won,
      picks: match.picks.split('|'), bans: match.bans.split('|') }
  })
  return { opponents: [...teams.values()], matches, ...(hasRoster ? { champions: roster } : {}) }
}

function validateHistory(value: unknown): History {
  const data = record(value, ['opponents', 'matches'], 'Dataset', ['champions'])
  let roster = champions
  if (Object.hasOwn(data, 'champions')) {
    requireValid(Array.isArray(data.champions) && data.champions.length >= 60 && data.champions.length <= 500,
      'Custom champion catalogs require 60 to 500 profiles.')
    const ids = new Set<string>()
    roster = data.champions.map((entry, index) => {
      const label = `Champion ${index + 1}`
      const item = record(entry, championKeys, label)
      requireValid(isId(item.id) && !ids.has(item.id as string) && isText(item.name) && isText(item.archetype),
        `${label} has invalid profile text or a duplicate ID.`)
      requireValid(Array.isArray(item.roles) && item.roles.length > 0 && new Set(item.roles).size === item.roles.length
        && item.roles.every(role => roles.includes(role)), `${label} has invalid roles.`)
      requireValid(['AD', 'AP', 'Mixed'].some(damage => damage === item.damage)
        && [item.engage, item.peel, item.waveclear].every(score => integerIn(score, 1, 5))
        && Array.isArray(item.curve) && item.curve.length === 7 && item.curve.every(score => integerIn(score, 0, 100)),
      `${label} has invalid damage or ratings.`)
      ids.add(item.id as string)
      return item as Champion
    })
    requireValid(roles.every(role => roster.some(champion => champion.roles.includes(role))), 'Champion catalog needs every role.')
  }

  requireValid(Array.isArray(data.opponents) && data.opponents.length > 0, 'Include at least one opponent.')
  const teams = new Set<string>()
  const parsedOpponents = data.opponents.map((entry, index) => {
    const item = record(entry, opponentKeys, `Opponent ${index + 1}`)
    requireValid(isId(item.id) && !teams.has(item.id as string) && [item.name, item.tag, item.region].every(isText),
      `Opponent ${index + 1} has invalid fields or a duplicate ID.`)
    teams.add(item.id as string)
    return item as Opponent
  })

  requireValid(Array.isArray(data.matches) && data.matches.length > 0, 'Include at least one match.')
  const validIds = new Set(roster.map(champion => champion.id))
  const ids = new Set<string>()
  const series = new Map<string, Match[]>()
  const seenTeams = new Set<string>()
  const matches = data.matches.map((entry, index) => {
    const label = `Match ${index + 1}`
    const item = record(entry, matchKeys, label) as Match
    requireValid(isId(item.id) && !ids.has(item.id) && isId(item.seriesId) && teams.has(item.opponentId),
      `${label} has invalid IDs, a duplicate match ID, or an unknown opponent.`)
    requireValid(typeof item.patch === 'string' && patchPattern.test(item.patch) && item.patch !== 'all'
      && integerIn(item.game, 1, 5) && ['blue', 'red'].includes(item.side) && typeof item.won === 'boolean',
      `${label} has invalid patch, game, side, or result.`)
    requireValid(['Top', 'Bottom', 'Invade'].includes(item.junglePath) && ['Dragon', 'Grubs'].includes(item.firstSetup)
      && ['Dragon for Grubs', 'Grubs for Dragon', 'No cross-map trade'].includes(item.earlyTrade),
      `${label} has invalid map observations.`)
    requireValid(Array.isArray(item.picks) && Array.isArray(item.bans) && item.picks.length === 5 && item.bans.length === 5
      && [...item.picks, ...item.bans].every(id => validIds.has(id)) && new Set([...item.picks, ...item.bans]).size === 10,
      `${label} needs five picks and five bans with ten distinct catalog IDs.`)
    ids.add(item.id)
    seenTeams.add(item.opponentId)
    const group = series.get(item.seriesId)
    if (group) group.push(item)
    else series.set(item.seriesId, [item])
    return item
  })
  requireValid(seenTeams.size === teams.size, 'Every listed opponent needs at least one match.')
  for (const group of series.values()) {
    group.sort((a, b) => a.game - b.game)
    const first = group[0]
    const lock = new Set<string>()
    let wins = 0
    let losses = 0
    group.forEach((match, index) => {
      requireValid(match.game === index + 1 && match.opponentId === first.opponentId && match.patch === first.patch
        && wins < 3 && losses < 3, `Series ${first.seriesId} has invalid numbering, metadata, or games after a third win.`)
      requireValid([...match.picks, ...match.bans].every(id => !lock.has(id)),
        `Series ${first.seriesId} reuses a locked pick in Game ${match.game}.`)
      match.picks.forEach(id => lock.add(id))
      if (match.won) wins++
      else losses++
    })
  }
  return { source: 'imported', opponents: parsedOpponents, matches,
    ...(roster !== champions ? { champions: roster } : {}) }
}

export function importHistory(filename: string, content: string): { history: History; error?: string } {
  try {
    requireValid(new TextEncoder().encode(content).length <= maxHistoryBytes, 'Coach history must be 5 MiB or smaller.')
    const text = content.replace(/^\uFEFF/, '')
    if (/\.json$/i.test(filename)) return { history: validateHistory(parseJson(text, 'History')) }
    if (/\.csv$/i.test(filename)) return { history: validateHistory(csvHistory(text)) }
    throw new Error('Choose a .csv or .json file.')
  } catch (error) {
    return { history: bundledHistory, error: error instanceof Error ? error.message : 'Coach history could not be read.' }
  }
}

export function sampleHistory(format: 'csv' | 'json') {
  const matches = syntheticMatches.filter(match => match.seriesId === syntheticMatches[0].seriesId)
  const opponent = opponents[0]
  if (format === 'json') return JSON.stringify({ opponents: [opponent], matches }, null, 2)
  const cell = (value: string) => /[,"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
  const rows = matches.map(match => [
    match.id, match.seriesId, match.opponentId, match.patch, match.game, match.side, match.won,
    match.picks.join('|'), match.bans.join('|'), match.junglePath, match.firstSetup, match.earlyTrade,
    opponent.name, opponent.tag, opponent.region,
  ].map(value => cell(String(value))).join(','))
  return [csvKeys.join(','), ...rows].join('\r\n') + '\r\n'
}
