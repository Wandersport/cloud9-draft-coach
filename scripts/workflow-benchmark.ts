import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { syntheticMatches, champions, opponents, roles } from '../src/data.ts'
import { advance, currentGame, draftCatalog, finish, lockedHeroes, nextPhase, selectChampion, startDraft } from '../src/draft.ts'
import { importHistory } from '../src/history.ts'
import { prepData, reviewJson, selectMatches, summarize } from '../src/scouting.ts'
import { banOutlook } from '../src/advice.ts'
import { seriesDiff } from '../src/series.ts'

export function syntheticFixture() {
  const rename = (id: string) => `bench-${id}`
  const roster = champions.map(champion => ({ ...champion, id: rename(champion.id), name: `Bench ${champion.name}` }))
  const matches = syntheticMatches.map(match => ({ ...match, picks: match.picks.map(rename), bans: match.bans.map(rename) }))
  const json = JSON.stringify({ opponents, matches, champions: roster })
  const sample = matches.filter(match => match.opponentId === opponents[0].id && match.game >= 2 && match.game <= 3)
  const filters = { opponentId: opponents[0].id, patch: 'all', stage: 'middle' }
  return { json, matches, roster, sample, filters }
}

export function runDraft(roster: ReturnType<typeof syntheticFixture>['roster']) {
  let draft = startDraft(roster)
  for (let game = 1; game <= 5; game++) {
    draft = finish(draft)
    if (game < 5) draft = advance(draft)
  }
  return draft
}

function runImport(json: string) {
  const result = importHistory('synthetic-benchmark.json', json)
  assert.equal(result.error, undefined)
  return result.history
}

export function workflowBenchmark() {
  const fixture = syntheticFixture()
  const history = runImport(fixture.json)
  const partial = advance(finish(startDraft(history.champions)))
  const priorLocks = lockedHeroes(partial)
  const openingBan = fixture.roster.find(champion => !priorLocks.has(champion.id))!
  const draft = selectChampion(partial, openingBan.id)
  const catalog = draftCatalog(draft)
  const expectedBans = new Map<string, number>()
  const enemySample = fixture.sample.filter(match => match.side === 'red')
  const excluded = new Set([...lockedHeroes(draft), ...currentGame(draft).map(action => action.championId)])
  for (const match of enemySample) for (const id of match.bans) {
    if (!excluded.has(id)) expectedBans.set(id, (expectedBans.get(id) ?? 0) + 1)
  }
  const sortedBanCounts = [...expectedBans.values()].sort((a, b) => b - a).slice(0, 3)

  const workloads = {
    'Import 150 JSON records': () => {
      const loaded = runImport(fixture.json)
      assert.equal(loaded.source, 'imported')
      assert.deepEqual(loaded.opponents, opponents)
      assert.deepEqual(loaded.matches, fixture.matches)
      assert.deepEqual(loaded.champions, fixture.roster)
    },
    'Finish five draft games and compare roles': () => {
      const complete = runDraft(fixture.roster)
      assert.equal(nextPhase(complete), undefined)
      assert.deepEqual(complete.games.map(game => game.length), [20, 20, 20, 20, 20])
      assert.equal(new Set(complete.games.flat().filter(action => action.kind === 'pick').map(action => action.championId)).size, 50)
      const comparison = seriesDiff(complete)
      assert.deepEqual(comparison.map(game => game.locks.length), [0, 10, 20, 30, 40])
      for (const [index, comparisonGame] of comparison.entries()) {
        for (const lineup of comparisonGame.lineups) {
          const picks = complete.games[index].filter(action => action.side === lineup.side && action.kind === 'pick')
          assert.deepEqual(lineup.slots.map(slot => slot.role), [...roles])
          assert.deepEqual(new Set(lineup.slots.map(slot => slot.current)), new Set(picks.map(pick => pick.championId)))
          assert.ok(lineup.slots.every(slot => slot.current && catalog.get(slot.current)?.roles.includes(slot.role)))
        }
      }
    },
    'Filter scouting, predict bans and export review': () => {
      const matches = selectMatches(fixture.filters, history.matches)
      const stats = summarize(matches, catalog)
      assert.deepEqual(matches, fixture.sample)
      assert.equal(stats.games, fixture.sample.length)
      assert.equal(stats.series, new Set(fixture.sample.map(match => match.seriesId)).size)
      assert.deepEqual(stats.sides[1], { side: 'red', total: enemySample.length, wins: enemySample.filter(match => match.won).length })
      assert.equal(stats.picks.reduce((total, pick) => total + pick.count, 0), fixture.sample.length * 5)
      const outlook = banOutlook(matches, draft, 'red')
      assert.equal(outlook.sample, enemySample.length)
      assert.deepEqual(outlook.predictions.map(ban => ban.count), sortedBanCounts)
      for (const ban of outlook.predictions) assert.equal(ban.count, expectedBans.get(ban.id))
      const review = JSON.parse(reviewJson(prepData(opponents[0], fixture.filters, matches, draft, history.source)))
      assert.deepEqual(review.matches, fixture.sample)
      assert.deepEqual(review.banOutlook, outlook)
      assert.deepEqual(review.draft.historyLocks, [...lockedHeroes(draft)])
    },
  }
  return { ...fixture, draft, history, workloads }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workloads, json } = workflowBenchmark()
  const warmup = 3
  const iterations = 20
  console.log(`${process.version} ${process.platform}/${process.arch} · ${Buffer.byteLength(json)} JSON bytes · ${warmup} warmups and ${iterations} measured runs per workflow`)
  for (const [name, run] of Object.entries(workloads)) {
    for (let index = 0; index < warmup; index++) run()
    const elapsed = Array.from({ length: iterations }, () => {
      const start = performance.now()
      run()
      return performance.now() - start
    }).sort((a, b) => a - b)
    const median = (elapsed[iterations / 2 - 1] + elapsed[iterations / 2]) / 2
    const p95 = elapsed[Math.ceil(iterations * 0.95) - 1]
    console.log(`${name} · median ${median.toFixed(2)} ms · p95 ${p95.toFixed(2)} ms (with assertions)`)
  }
}
