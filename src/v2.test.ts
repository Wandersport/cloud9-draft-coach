import assert from 'node:assert/strict'
import { test } from 'node:test'
import { banOutlook, counterPick } from './advice.ts'
import { champions, syntheticMatches } from './data.ts'
import type { Champion, Match } from './data.ts'
import { advance, autoPick, currentGame, demo, draftCatalog, finish, lockedHeroes, selectChampion, startDraft, undo, whyUnavailable } from './draft.ts'
import { bundledHistory, importHistory, maxHistoryBytes, sampleHistory } from './history.ts'
import { prepData, printableSheet, recommendations, reviewJson, selectMatches, summarize } from './scouting.ts'
import { seriesDiff } from './series.ts'

const fixture = () => JSON.parse(sampleHistory('json'))
const load = (value: unknown) => importHistory('coaches.json', JSON.stringify(value))
const legalBan = (draft = startDraft()) => champions.find(champion => !whyUnavailable(draft, champion.id))!
const historical = (side: Match['side'], bans: string[], picks = syntheticMatches[0].picks): Match =>
  ({ ...syntheticMatches[0], side, bans, picks })

test('CSV and JSON sample downloads import the same complete series', () => {
  const csv = importHistory('coach.CSV', '\uFEFF' + sampleHistory('csv'))
  const json = importHistory('coach.JSON', sampleHistory('json'))
  assert.equal(csv.error, undefined)
  assert.deepEqual(csv, json)
  assert.equal(csv.history.matches.length, 3)
  assert.equal(csv.history.source, 'imported')
})

test('quoted CSV commas, doubled quotes and reordered headers preserve data', () => {
  const csv = sampleHistory('csv').replaceAll(',Ironveil,', ',"Iron, ""Veil""",')
  const rows = csv.trimEnd().split('\r\n')
  const reordered = rows.map(row => {
    const comma = row.indexOf(',')
    return row.slice(comma + 1) + ',' + row.slice(0, comma)
  }).join('\n')
  const result = importHistory('coach.csv', reordered)
  assert.equal(result.error, undefined)
  assert.equal(result.history.opponents[0].name, 'Iron, "Veil"')
})

test('CSV rejects malformed quoting, unexpected headers, and whitespace in numeric cells', () => {
  const sample = sampleHistory('csv')
  for (const bad of [sample.replace(',Ironveil,', ',Iron"veil,'), sample.replace(',region', ',wrong'),
    sample.replace(',opponentTag,', ',wrong,'), sample.replace(',1,blue,', ', 1,blue,'),
    sample + '"unclosed', sample.replace(',true,', ',TRUE,')].filter(value => value !== sample)) {
    assert.equal(importHistory('coach.csv', bad).history, bundledHistory)
  }
})

test('CSV rejects inconsistent metadata and extra data cells rather than loading valid rows', () => {
  const csv = sampleHistory('csv')
  const inconsistent = csv.replace(',Ironveil,', ',Other,')
  assert.match(importHistory('coach.csv', inconsistent).error!, /changes opponent metadata/)
  const extra = csv.trimEnd() + ',extra\r\n'
  assert.match(importHistory('coach.csv', extra).error!, /number of columns/)
})

test('one invalid record restores all 150 bundled matches even after a valid import', () => {
  const valid = fixture()
  assert.equal(load(valid).history.matches.length, 3)
  valid.matches[2].picks[0] = 'unknown-champion'
  const result = load(valid)
  assert.equal(result.history, bundledHistory)
  assert.equal(result.history.matches.length, 150)
  assert.match(result.error!, /Match 3/)
})

test('bad files, empty datasets and oversized payloads share the same fallback', () => {
  for (const [filename, value] of [['data.csv', ''], ['data.json', '{'], ['data.txt', '{}'],
    ['data.json', ' '.repeat(maxHistoryBytes + 1)], ['data.json', '{"opponents":[],"matches":[]}']]) {
    const result = importHistory(filename, value)
    assert.equal(result.history, bundledHistory)
    assert.ok(result.error)
  }
})

test('JSON rejects duplicate decoded keys and unexpected nested fields', () => {
  const duplicate = sampleHistory('json').replace('"won":', '"w\\u006fn": false, "won":')
  assert.match(importHistory('data.json', duplicate).error!, /duplicate property/)
  const data = fixture()
  data.matches[0].unrecognized = 12
  assert.match(load(data).error!, /unexpected fields/)
})

test('JSON requires exact game, result and category types', () => {
  for (const [key, value] of [['game', '1'], ['game', 1.5], ['won', 'true'], ['side', 'Blue'],
    ['patch', 'all'], ['junglePath', 'River'], ['firstSetup', 'Tower'], ['earlyTrade', 'Unknown']]) {
    const data = fixture()
    data.matches[0][key as string] = value
    assert.equal(load(data).history, bundledHistory, String(key))
  }
})

test('opponents require a unique ID and at least one match', () => {
  const orphan = fixture()
  orphan.opponents.push({ ...orphan.opponents[0], id: 'other' })
  assert.match(load(orphan).error!, /every listed opponent/i)
  orphan.opponents[1].id = orphan.opponents[0].id
  assert.match(load(orphan).error!, /duplicate ID/)
  orphan.opponents.pop()
  orphan.matches[0].opponentId = 'other'
  assert.match(load(orphan).error!, /unknown opponent/)
})

test('duplicate match IDs and overlapping pick and ban IDs fail validation', () => {
  const data = fixture()
  data.matches[1].id = data.matches[0].id
  assert.match(load(data).error!, /duplicate match ID/)
  data.matches[1].id = 'unique'
  data.matches[1].bans[0] = data.matches[1].picks[0]
  assert.match(load(data).error!, /ten distinct/)
})

test('series are validated across shuffled rows, with gaps and patch changes rejected', () => {
  const data = fixture()
  data.matches.reverse()
  assert.equal(load(data).error, undefined)
  data.matches[0].game = 4
  assert.match(load(data).error!, /invalid numbering/)
  data.matches[0].game = 3
  data.matches[0].patch = '26.50'
  assert.match(load(data).error!, /metadata/)
})

test('games after a third win or loss are rejected, but a recorded prefix is valid', () => {
  const data = fixture()
  const match = syntheticMatches.find(row => row.game === 4)!
  data.matches = syntheticMatches.filter(row => row.seriesId === match.seriesId).slice(0, 4)
    .map(row => ({ ...row, won: true }))
  assert.match(load(data).error!, /after a third win/)
  data.matches = data.matches.slice(0, 2)
  assert.equal(load(data).history.matches.length, 2)
})

test('second-game bans cannot use a previous pick', () => {
  const data = fixture()
  const used = new Set([...data.matches[1].picks, ...data.matches[1].bans])
  data.matches[1].bans[0] = data.matches[0].picks.find((id: string) => !used.has(id))
  assert.match(load(data).error!, /reuses a locked pick/)
})

test('a custom catalog connects real coach IDs to scouting, drafting and export', () => {
  const data = fixture()
  const rename = (id: string) => 'coach-' + id
  data.champions = champions.map(champion => ({ ...champion, id: rename(champion.id), name: 'Coach ' + champion.name }))
  data.matches = data.matches.map((match: Match) => ({ ...match, picks: match.picks.map(rename), bans: match.bans.map(rename) }))
  const result = load(data)
  assert.equal(result.error, undefined)
  const { history } = result
  const draft = demo(2, 10, history.champions)
  const catalog = draftCatalog(draft)
  assert.ok(currentGame(draft).every(action => action.championId.startsWith('coach-')))
  assert.equal(whyUnavailable(draft, champions[0].id), 'Unknown champion')
  const filters = { opponentId: history.opponents[0].id, patch: 'all', stage: 'opening' }
  const matches = selectMatches(filters, history.matches)
  assert.equal(matches.length, 1)
  assert.ok(summarize(matches, catalog).picks.every(pick => pick.name.startsWith('Coach ')))
  const report = prepData(history.opponents[0], filters, matches, draft, history.source)
  assert.equal(report.source, 'Imported coach history')
  assert.deepEqual(report.matches, matches)
  assert.equal(report.scouting.games, 1)
  assert.ok(report.draft.historyLocks.every(id => id.startsWith('coach-')))
  assert.match(printableSheet(report), /Coach Ardent Crag/)
})

test('CSV can carry a custom roster in its first data row only', () => {
  const [header, ...rows] = sampleHistory('csv').trimEnd().split('\r\n')
  const roster = '"' + JSON.stringify(champions).replaceAll('"', '""') + '"'
  const csv = [header + ',champions', ...rows.map((row, index) => row + ',' + (index ? '' : roster))].join('\r\n')
  assert.deepEqual(importHistory('roster.csv', csv).history.champions, champions)
  assert.match(importHistory('roster.csv', csv + roster).error!, /first match row only/)
})

test('invalid custom profiles fail before any history can be applied', () => {
  const data = fixture()
  data.champions = champions.map(champion => ({ ...champion }))
  data.champions[0].curve = [1, 2]
  assert.match(load(data).error!, /invalid damage or ratings/)
  data.champions = champions.slice(0, 8)
  assert.match(load(data).error!, /60 to 500/)
})

test('prediction uses same-side games and falls back to both sides when needed', () => {
  const [a, b] = champions.map(champion => champion.id)
  const matches = [historical('red', [a]), historical('blue', [b]), historical('blue', [b])]
  const red = banOutlook(matches, startDraft(), 'red')
  assert.equal(red.sample, 1)
  assert.deepEqual(red.predictions.map(entry => entry.id), [a])
  const fallback = banOutlook(matches.slice(1), startDraft(), 'red')
  assert.equal(fallback.basis, 'both sides')
  assert.equal(fallback.predictions[0].count, 2)
})

test('each actual enemy ban conditions the sample and undo restores the prediction', () => {
  const [first, second, third, fourth] = champions.map(champion => champion.id)
  const matches = [historical('red', [first, second]), historical('red', [third, fourth]), historical('red', [third, second])]
  let draft = selectChampion(startDraft(), fourth)
  const before = banOutlook(matches, draft, 'red')
  draft = selectChampion(draft, first)
  const after = banOutlook(matches, draft, 'red')
  assert.equal(after.sample, 1)
  assert.equal(after.basis, 'same side with all recorded enemy bans')
  assert.deepEqual(after.predictions.map(entry => entry.id), [second])
  assert.deepEqual(banOutlook(matches, undo(draft), 'red'), before)
})

test('predictions omit current picks, bans and global locks, and stop after enemy ban turns', () => {
  const draft = demo(5, 12)
  const used = currentGame(draft).map(action => action.championId)
  const available = legalBan(draft).id
  const matches = [historical('red', [...lockedHeroes(draft), ...used, available])]
  assert.deepEqual(banOutlook(matches, draft, 'red').predictions.map(entry => entry.id), [available])
  const done = banOutlook(matches, finish(draft), 'red', available)
  assert.equal(done.banPending, false)
  assert.equal(done.blocked, null)
  assert.equal(done.pivot, null)
})

test('a hypothetical ban changes a targeted recommendation without mutating draft state', () => {
  const draft = startDraft()
  const initial = banOutlook([], draft, 'red')
  assert.ok(initial.current)
  const proposed = initial.current.id
  const result = banOutlook([], draft, 'red', proposed)
  assert.equal(result.blocked?.id, proposed)
  assert.ok(result.pivot)
  assert.notEqual(result.pivot.id, proposed)
  assert.match(result.pivot.reason, /5\)/)
  assert.deepEqual(currentGame(draft), [])
  assert.equal(banOutlook([], draft, 'red', 'unknown').blocked, null)
})

test('scouted engage alters the pick recommendation against the same board', () => {
  const draft = demo(1, 6)
  const dive = champions.find(champion => champion.engage >= 4 && !whyUnavailable(draft, champion.id))!
  const matches = [historical('red', [], [dive.id])]
  assert.match(counterPick(draft, matches)!.reason, /Prioritize peel/)
  assert.match(counterPick(draft)!.reason, /Prioritize waveclear/)
  assert.ok(recommendations(matches, draft).some(note => note.reason.includes(dive.name)))
})

test('five diff columns preserve lock counts and show pending future games', () => {
  const gameTwo = seriesDiff(demo(2, 10))
  assert.deepEqual(gameTwo.map(game => game.status), ['Complete', 'In progress', 'Unplayed', 'Unplayed', 'Unplayed'])
  assert.deepEqual(gameTwo.map(game => game.locks.length), [0, 10, 0, 0, 0])
  const final = seriesDiff(finish(demo(5, 12)))
  assert.deepEqual(final.map(game => game.locks.length), [0, 10, 20, 30, 40])
  assert.deepEqual(final.map(game => game.newLocks.length), [10, 10, 10, 10, 10])
})

test('series diff tracks expired and repeated bans plus changes after undo and advance', () => {
  const first = finish(startDraft())
  const id = currentGame(first)[0].championId
  const empty = advance(first)
  const repeated = selectChampion(empty, id)
  const rows = seriesDiff(repeated)
  assert.deepEqual(rows[1].repeatedBans, [id])
  assert.equal(rows[1].releasedBans.length, 9)
  assert.ok(rows[1].lineups.every(lineup => lineup.slots.every(slot => slot.changed && !slot.current && slot.previous)))
  assert.equal(seriesDiff(undo(repeated))[1].releasedBans.length, 10)
  assert.equal(seriesDiff(undo(empty))[1].status, 'Unplayed')
})

test('HTML and JSON reviews escape imported names while retaining the original JSON values', () => {
  const payload = '</script><img src=x onerror=alert(1)>&"'
  const data = fixture()
  data.opponents[0].name = payload
  data.champions = champions.map((champion: Champion) => ({ ...champion, name: payload }))
  const { history, error } = load(data)
  assert.equal(error, undefined)
  const filters = { opponentId: history.opponents[0].id, patch: 'all', stage: 'all' }
  const report = prepData(history.opponents[0], filters, history.matches, demo(2, 10, history.champions), 'imported')
  const json = reviewJson(report)
  assert.equal(JSON.parse(json).opponent.name, payload)
  assert.deepEqual(JSON.parse(json).seriesDiff, report.seriesDiff)
  assert.doesNotMatch(json, /<script|<\/script|<img/)
  const html = printableSheet(report)
  assert.match(html, /&lt;\/script&gt;&lt;img/)
  assert.match(html, /Enemy ban outlook/)
  assert.match(html, /Fearless Series Diff/)
  assert.doesNotMatch(html, /<script|<\/script|<img/)
})

test('scouting math deduplicates repeated IDs per match and tie-breaks threats by display name', () => {
  const custom = champions.map((champion, index) => ({ ...champion, id: `c${index + 1}` }))
  const dive = { ...custom[0], id: 'z-id', name: 'Alpha Dive', engage: 5, roles: ['Top'] as const }
  const calm = { ...custom[1], id: 'a-id', name: 'Zeta Calm', engage: 1, roles: ['Mid'] as const }
  const roster: Champion[] = [dive, calm, ...custom.slice(2)]
  const draft = demo(1, 6, roster)
  const sample = [
    historical('red', [dive.id, dive.id], [calm.id, dive.id, dive.id]),
  ]
  const outlook = banOutlook(sample, draft, 'red')
  assert.equal(outlook.predictions[0].count, 1)
  assert.match(counterPick(draft, sample)!.reason, /Alpha Dive/)
  assert.match(recommendations(sample, draft).find(note => note.title.startsWith('Prepare'))!.title, /Alpha Dive/)
})

test('autoPick returns unchanged draft when no legal champions remain and printableSheet trims flex labels', () => {
  const exhausted = { games: [[{ side: 'blue' as const, kind: 'ban' as const, championId: champions[0].id }]], roster: [champions[0]] }
  assert.equal(autoPick(exhausted), exhausted)
  const draft = demo(2, 10)
  const filters = { opponentId: 'ironveil', patch: 'all', stage: 'all' }
  const html = printableSheet(prepData(bundledHistory.opponents[0], filters, syntheticMatches.slice(0, 3), draft))
  assert.doesNotMatch(html, /\([^)]*\s\)/)
})
