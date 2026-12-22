import assert from 'node:assert/strict'
import { test } from 'node:test'
import { counterPick, weaknesses } from './advice.ts'
import { champions, championById, opponents, syntheticMatches } from './data.ts'
import { advance, assignRoles, currentGame, demo, finish, lockedHeroes, nextPhase, phases,
  picks, selectChampion, startDraft, undo, whyUnavailable } from './draft.ts'
import { composition, percent, prepData, printableSheet, recommendations, selectMatches, summarize } from './scouting.ts'

test('no recorded match follows a third series win or loss', () => {
  for (const id of new Set(syntheticMatches.map(m => m.seriesId))) {
    const games = syntheticMatches.filter(m => m.seriesId === id)
    let wins = 0, losses = 0
    for (const game of games) {
      assert.ok(Math.max(wins, losses) < 3)
      game.won ? wins++ : losses++
    }
    assert.equal(Math.max(wins, losses), 3)
  }
})

test('pick advice respects global locks and reports damage gaps', () => {
  const draft = demo(5, 10)
  const suggestion = counterPick(draft)!
  const option = champions.find(c => suggestion.title.includes(`: ${c.name} at `))!
  assert.equal(whyUnavailable(draft, option.id), undefined)
  assert.equal(counterPick(demo(5, 12)), undefined)
  assert.ok(weaknesses(champions.filter(c => c.damage === 'AD').slice(0, 3)).includes('Add AP against armor'))
})

test('competitive order has the exact ten bans and ten picks', () => {
  const phaseString = phases.map(phase => phase.side[0].toUpperCase() + phase.kind[0].toUpperCase()).join(' ')
  assert.equal(phaseString, 'BB RB BB RB BB RB BP RP RP BP BP RP RB BB RB BB RP BP BP RP')
})

test('five full manual games can reuse earlier bans and keep all 50 picks unique', () => {
  let draft = startDraft()
  const picked = new Set<string>()
  const repeatedBan = champions[0].id
  for (let game = 1; game <= 5; game++) {
    assert.equal(draft.games.length, game)
    assert.equal(lockedHeroes(draft).size, (game - 1) * 10)
    assert.equal(advance(draft), draft)
    const used = new Set<string>()
    for (let index = 0; index < 20; index++) {
      const phase = nextPhase(draft)!
      const id = index === 0 ? repeatedBan : champions.findLast(champion => !whyUnavailable(draft, champion.id))!.id
      assert.equal(whyUnavailable(draft, id), undefined)
      assert.ok(!picked.has(id))
      assert.ok(!used.has(id))
      const next = selectChampion(draft, id)
      assert.deepEqual(currentGame(next).at(-1), { ...phase, championId: id })
      used.add(id)
      if (phase.kind === 'pick') picked.add(id)
      assert.equal(selectChampion(next, id), next)
      draft = next
    }
    assert.equal(nextPhase(draft), undefined)
    assert.equal(selectChampion(draft, champions[1].id), draft)
    if (game < 5) draft = advance(draft)
  }
  assert.equal(picked.size, 50)
  assert.equal(advance(draft), draft)
})

test('bans clear on advance while earlier picks are blocked globally for both teams', () => {
  const gameOne = finish(startDraft())
  let draft = advance(gameOne)
  const actions = currentGame(gameOne)
  for (const action of actions) {
    if (action.kind === 'pick') {
      assert.equal(whyUnavailable(draft, action.championId), 'Locked by a previous pick')
      assert.equal(selectChampion(draft, action.championId), draft)
    } else assert.equal(whyUnavailable(draft, action.championId), undefined)
  }
  const id = actions[0].championId
  assert.deepEqual(undo(draft), gameOne)
  draft = selectChampion(draft, id)
  assert.equal(whyUnavailable(draft, id), 'Banned this game')
  assert.equal(whyUnavailable(undo(draft), id), undefined)
  assert.equal(whyUnavailable(draft, 'bad-id'), 'Unknown champion')
  const completed = finish(draft)
  const pick = currentGame(completed).at(-1)!.championId
  assert.equal(whyUnavailable(completed, pick), 'Already picked this game')
  assert.equal(whyUnavailable(undo(completed), pick), undefined)
})

test('late-series preset has 40 locks and can finish with balanced role coverage', () => {
  const mid = demo(5, 12)
  assert.equal(currentGame(mid).length, 12)
  assert.equal(lockedHeroes(mid).size, 40)
  const end = finish(mid)
  for (const game of end.games) {
    assert.equal(game.length, 20)
    assert.equal(new Set(game.map(action => action.championId)).size, 20)
    for (const side of ['blue', 'red'] as const) {
      const team = picks(game, side)
      assert.equal(assignRoles(team).size, 5)
      assert.equal(composition(team).curve.length, 7)
    }
  }
})

test('role matching moves flex picks into compatible gaps', () => {
  const flex = championById.get('cinderwake')!
  const top = championById.get('basalt-regent')!
  assert.equal(assignRoles([flex, top]).get('Jungle'), flex)
  assert.deepEqual(composition([flex, top]).gaps, ['Mid', 'Carry', 'Support'])
})

test('fictional picks are unique within each series and records support exact denominators', () => {
  assert.ok(champions.length >= 70)
  assert.equal(syntheticMatches.length, 150)
  const series = new Map<string, Set<string>>()
  for (const match of syntheticMatches) {
    const priorPicks = series.get(match.seriesId) ?? new Set<string>()
    assert.equal(new Set([...match.bans, ...match.picks]).size, 10)
    assert.ok(match.bans.every(id => championById.has(id) && !priorPicks.has(id)))
    for (const id of match.picks) {
      assert.ok(championById.has(id))
      assert.ok(!priorPicks.has(id))
      priorPicks.add(id)
    }
    series.set(match.seriesId, priorPicks)
  }
  const matches = selectMatches({ opponentId: 'ironveil', patch: '26.04', stage: 'late' })
  assert.ok(matches.length > 0)
  assert.ok(matches.every(match => match.patch === '26.04' && match.game >= 4 && match.opponentId === 'ironveil'))
  const summary = summarize(matches)
  assert.equal(summary.sides.reduce((total, side) => total + side.total, 0), matches.length)
  for (const side of summary.sides) assert.equal(side.wins, matches.filter(match => match.side === side.side && match.won).length)
  assert.equal(summary.picks.reduce((total, pick) => total + pick.count, 0), matches.length * 5)
  assert.equal(summary.trades.reduce((total, entry) => total + entry.count, 0), matches.length)
  assert.equal(percent(0, 0), null)
  assert.match(recommendations([], startDraft())[0].reason, /No matches/)
})

test('JSON export round-trips actions, raw records and locks, and HTML is standalone and escaped', () => {
  const draft = demo(5, 12)
  const filters = { opponentId: 'ironveil', patch: '26.03', stage: 'middle' }
  const matches = selectMatches(filters)
  const data = prepData({ ...opponents[0], name: '<img src=x>' }, filters, matches, draft)
  const parsed = JSON.parse(JSON.stringify(data))
  assert.deepEqual(parsed.matches, matches)
  assert.deepEqual(parsed.draft.games, draft.games)
  assert.deepEqual(parsed.draft.next, nextPhase(draft))
  assert.equal(parsed.draft.historyLocks.length, 40)
  assert.equal(parsed.draft.champions.length, champions.length)
  const html = printableSheet(data)
  assert.match(html, /^<!doctype html>/)
  assert.match(html, /@media print/)
  assert.match(html, /&lt;img src=x&gt;/)
  assert.match(html, /Game 5/)
  assert.match(html, /Side performance/)
  assert.doesNotMatch(html, /<img|<script|https?:\/\//)
})
