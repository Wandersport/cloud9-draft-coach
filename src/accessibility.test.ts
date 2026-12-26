import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { content, elements, labelText, readHtml, renderWorkspace } from '../scripts/test-render.ts'
import type { HtmlElement } from '../scripts/test-render.ts'
import { banOutlook } from './advice.ts'
import { roles } from './data.ts'
import { advance, currentGame, demo, draftCatalog, draftRoster, finish, lockedHeroes, nextPhase, selectChampion, whyUnavailable } from './draft.ts'
import { prepData, printableSheet } from './scouting.ts'
import { seriesDiff } from './series.ts'
import { workflowBenchmark } from '../scripts/workflow-benchmark.ts'

const rendered = await renderWorkspace()
const workspace = readHtml(rendered.html)
const initialDraft = demo(2, 10)
const { draft, history, sample, filters } = workflowBenchmark()
const catalog = draftCatalog(draft)
const complete = finish(draft)
const firstBan = currentGame(draft)[0]
const enemy = 'red'
const options = draftRoster(draft).filter(champion => !whyUnavailable(draft, champion.id))
const current = banOutlook(sample, draft, enemy).current!
const outlook = banOutlook(sample, draft, enemy, current.id)
const opponent = { ...history.opponents[0], name: `Coach <North> & "West"` }
const sheet = readHtml(printableSheet(prepData(opponent, filters, sample, draft, history.source, enemy, current.id)))

const tags = (root: HtmlElement, tag: string) => elements(root, element => element.tag === tag)
function only(nodes: HtmlElement[], description: string) {
  assert.equal(nodes.length, 1, description)
  return nodes[0]
}
const byId = (root: HtmlElement, id: string) => only(elements(root, el => el.attrs.id === id), id)
const named = (root: HtmlElement, tag: string, name: string) => only(tags(root, tag).filter(el => labelText(el) === name), name)
function control(root: HtmlElement, label: string) {
  const wrapper = named(root, 'label', label)
  return wrapper.attrs.for ? byId(root, wrapper.attrs.for) : only(elements(wrapper, el => ['select', 'input'].includes(el.tag)), label)
}
function renderSimulator(finished = false) {
  const state = finished ? banOutlook(sample, complete, enemy, current.id) : outlook
  return readHtml(renderToStaticMarkup(createElement(rendered.BanSimulator, {
    outlook: state, options: finished ? [] : options, scenario: finished ? undefined : current.id,
    onScenario: () => {}, onSide: () => {},
  })))
}
const simulator = renderSimulator()
const emptyNextGame = advance(complete)
const comparison = readHtml(renderToStaticMarkup(createElement(rendered.SeriesComparison, {
  games: seriesDiff(emptyNextGame), catalog,
})))

function sectionByHeading(root: HtmlElement, heading: string) {
  return only(tags(root, 'section').filter(section => tags(section, 'h2').some(h2 => content(h2) === heading)), heading)
}

test('workspace skip link targets the focusable main landmark and its primary heading', () => {
  const skip = named(workspace, 'a', 'Skip to workspace')
  assert.ok(skip.attrs.href.startsWith('#'))
  const main = byId(workspace, skip.attrs.href.slice(1))
  assert.equal(main.tag, 'main')
  assert.equal(main.attrs.tabindex, '-1')
  assert.equal(content(only(tags(main, 'h1'), 'workspace heading')), 'Draft room')
})

test('workspace navigation exposes its active page and accessible export actions', () => {
  const nav = only(tags(workspace, 'nav'), 'workspace navigation')
  assert.equal(nav.attrs['aria-label'], 'Workspace')
  const buttons = tags(nav, 'button')
  assert.deepEqual(buttons.map(labelText), ['Draft room', 'Scouting', 'Series diff'])
  assert.deepEqual(buttons.filter(button => button.attrs['aria-current'] === 'page').map(labelText), ['Draft room'])
  named(workspace, 'button', 'Export JSON')
  named(workspace, 'button', 'Prep sheet')
})

test('history upload and scouting filters have associated labels and selected defaults', () => {
  assert.equal(control(workspace, 'Import match history').attrs.type, 'file')
  const choice = (label: string) => {
    const select = control(workspace, label)
    assert.equal(select.tag, 'select')
    return content(only(tags(select, 'option').filter(option => 'selected' in option.attrs), label))
  }
  assert.equal(choice('Opponent'), history.opponents[0].name)
  assert.equal(choice('Patch'), 'All patches')
  assert.equal(choice('Series stage'), 'All games')
  const panel = only(tags(workspace, 'details').filter(el => tags(el, 'input').some(input => input.attrs.type === 'file')), 'history disclosure')
  assert.match(content(tags(panel, 'summary')[0]), /^Coach history.*150 records/)
  only(elements(panel, el => el.attrs.role === 'status'), 'history load status')
})

test('champion pool names its filters and exposes a keyboard-focusable region of legal actions', () => {
  assert.equal(control(workspace, 'Search champions').attrs.type, 'search')
  assert.equal(control(workspace, 'Champion role').tag, 'select')
  assert.equal(control(workspace, 'Show unavailable').attrs.type, 'checkbox')
  const region = only(elements(workspace, el => el.attrs['aria-label'] === 'Champion options'), 'pool region')
  assert.equal(region.attrs.role, 'region')
  assert.equal(region.attrs.tabindex, '0')
  const buttons = tags(region, 'button')
  const available = draftRoster(initialDraft).filter(champion => !whyUnavailable(initialDraft, champion.id))
  assert.deepEqual(buttons.map(button => content(only(tags(button, 'strong'), 'champion name'))), available.map(champion => champion.name))
  assert.ok(buttons.every((button, index) => !('disabled' in button.attrs) && labelText(button).startsWith(available[index].name)))
})

test('series progress marks exactly one current game and draft phase with text readouts', () => {
  const lists = tags(workspace, 'ol')
  const selected = (list: HtmlElement) => only(tags(list, 'li').filter(item => item.attrs['aria-current'] === 'step'), 'current step')
  const series = only(lists.filter(el => el.attrs['aria-label'] === 'Series progress'), 'series progress')
  assert.equal(tags(series, 'li').length, 5)
  assert.match(content(selected(series)), /Game 2$/)
  const phases = only(lists.filter(el => el.attrs['aria-label'] === 'Ordered draft phases'), 'draft phases')
  assert.equal(tags(phases, 'li').length, 20)
  const phase = nextPhase(initialDraft)!
  assert.equal(labelText(selected(phases)), `11. ${phase.side} ${phase.kind}`)
  assert.equal(byId(workspace, 'board-title').tag, 'h2')
})

test('timeline image supplies seven textual values per side and draft feedback has an atomic live status', () => {
  const chart = only(tags(workspace, 'svg').filter(el => el.attrs.role === 'img'), 'timeline image')
  const report = prepData(history.opponents[0], filters, sample, initialDraft)
  const { blue, red } = report.draft.compositions
  assert.equal(blue.curve.length, 7)
  assert.equal(red.curve.length, 7)
  assert.equal(chart.attrs['aria-label'], `Relative strength at 5, 10, 15, 20, 25, 30 and 35 minutes. Blue: ${blue.curve.join(', ')}. Red: ${red.curve.join(', ')}.`)
  const status = only(elements(workspace, el => el.attrs.role === 'status' && el.attrs['aria-live'] === 'polite'), 'draft feedback')
  assert.equal(status.attrs['aria-atomic'], 'true')
})

test('ban simulator names both selectors and offers only currently legal champions', () => {
  const section = sectionByHeading(simulator, 'Enemy ban outlook')
  assert.equal(content(byId(simulator, section.attrs['aria-labelledby'])), 'Enemy ban outlook')
  const sides = tags(control(section, 'Enemy side'), 'option')
  assert.deepEqual(sides.map(content), ['Red', 'Blue'])
  assert.equal(content(only(sides.filter(option => 'selected' in option.attrs), 'enemy side selection')), 'Red')
  const picker = control(section, 'Simulate enemy ban')
  const choices = tags(picker, 'option')
  assert.equal(content(choices[0]), 'Use top prediction')
  assert.deepEqual(choices.slice(1).map(option => [option.attrs.value, content(option)]), options.map(champion => [champion.id, champion.name]))
  assert.equal(only(choices.filter(option => 'selected' in option.attrs), 'active hypothetical ban').attrs.value, current.id)
})

test('ban simulator announces a hypothetical pivot alongside the historical frequency list', () => {
  assert.ok(outlook.pivot)
  const live = only(elements(simulator, el => el.attrs['aria-live'] === 'polite'), 'ban outlook updates')
  assert.equal(live.attrs['aria-atomic'], 'true')
  assert.deepEqual(tags(live, 'li').map(li => tags(li, 'span').map(content)), outlook.predictions.map(ban => [`${ban.count}/${outlook.sample} games`]))
  assert.ok(tags(live, 'span').some(el => content(el) === `If ${outlook.blocked!.name} is banned, ${outlook.pivot!.name} at ${outlook.pivot!.role}.`))
  named(simulator, 'dt', `If ${outlook.blocked!.name} is banned`)
})

test('completed game disables the labeled scenario control and explains why in the live outlook', () => {
  const done = renderSimulator(true)
  const picker = control(done, 'Simulate enemy ban')
  assert.ok('disabled' in picker.attrs)
  const live = only(elements(done, el => el.attrs['aria-live'] === 'polite'), 'completed ban outlook')
  named(live, 'p', 'No enemy ban turns remain this game.')
  assert.equal(tags(live, 'ol').length, 0)
  named(done, 'dd', 'No friendly pick turns remain.')
})

test('comparison gives keyboard users a named scroll region, instructions and all five column headers', () => {
  const region = only(elements(comparison, el => el.attrs.role === 'region'), 'comparison scroll region')
  assert.equal(region.attrs.tabindex, '0')
  assert.equal(region.attrs['aria-label'], 'Five game draft comparison')
  assert.equal(content(byId(comparison, region.attrs['aria-describedby'])), 'Scroll across to compare all five games.')
  const table = only(tags(region, 'table'), 'comparison table')
  const headers = tags(only(tags(table, 'thead'), 'comparison head'), 'th')
  assert.equal(headers.length, 6)
  assert.ok(headers.every(el => el.attrs.scope === 'col'))
  assert.deepEqual(headers.slice(1).map(el => content(el).slice(0, 6)), ['Game 1', 'Game 2', 'Game 3', 'Game 4', 'Game 5'])
  assert.deepEqual(headers.slice(1).map(el => content(only(tags(el, 'small'), 'game status'))), ['Complete · 20/20', 'Complete · 20/20', 'In progress · 0/20', 'Unplayed', 'Unplayed'])
})

test('comparison scopes teams and roles and conveys removed lineups and pending games in text', () => {
  const table = only(tags(comparison, 'table'), 'comparison table')
  for (const [index, group] of tags(table, 'tbody').slice(1).entries()) {
    const team = index === 0 ? 'blue' : 'red'
    const groupHeader = only(tags(group, 'th').filter(el => el.attrs.scope === 'rowgroup'), team)
    assert.equal(groupHeader.attrs.colspan, '6')
    assert.equal(content(groupHeader), `${team} picks`)
    const rows = tags(group, 'tr').slice(1, 6)
    assert.deepEqual(rows.map(row => content(only(tags(row, 'th').filter(el => el.attrs.scope === 'row'), 'role header'))), [...roles])
    for (const row of rows) {
      const cells = tags(row, 'td')
      assert.deepEqual(cells.slice(3).map(content), ['Pending', 'Pending'])
      assert.match(content(only(tags(cells[2], 'small'), 'previous assignment')), /^Was Bench /)
      assert.match(content(cells[2]), /^Open/)
    }
  }
})

test('comparison lock disclosures name carried picks, added picks and ban changes', () => {
  const table = only(tags(comparison, 'table'), 'comparison table')
  const row = (label: string) => only(tags(table, 'tr').filter(el => tags(el, 'th').some(th => th.attrs.scope === 'row' && content(th) === label)), label)
  const carried = tags(row('Carried locks'), 'td')[2]
  named(carried, 'summary', '20 locked')
  assert.equal(content(only(tags(carried, 'p'), 'carried champion names')), [...lockedHeroes(emptyNextGame)].map(id => catalog.get(id)!.name).join(' · '))
  named(tags(row('Picks added to locks'), 'td')[1], 'summary', '10 picks')
  const bans = tags(row('Ban changes'), 'td')[2]
  named(bans, 'summary', '0 bans')
  assert.ok(tags(bans, 'p').some(p => content(p).startsWith(`Prior bans off board · ${catalog.get(firstBan.championId)!.name}`)))
})

test('prep sheet has a document language, window title and one heading with the imported name as text', () => {
  assert.equal(only(tags(sheet, 'html'), 'HTML root').attrs.lang, 'en')
  named(sheet, 'title', 'Sidecall prep sheet')
  assert.equal(content(only(tags(sheet, 'h1'), 'prep sheet main heading')), `Sidecall · ${opponent.name}`)
  assert.equal(tags(sheet, 'north').length, 0)
  assert.deepEqual(tags(sheet, 'h2').map(content), ['Coach notes', 'Enemy ban outlook', 'Fearless Series Diff', 'Scouting', 'Series draft · Game 2', 'Current compositions'])
})

test('prep sheet exports ordered draft actions and explicit names for both teams', () => {
  const logs = tags(sheet, 'ol')
  assert.equal(logs.length, draft.games.length)
  for (const [index, game] of draft.games.entries()) {
    assert.deepEqual(tags(logs[index], 'li').map(content), game.map(action => `${action.side} ${action.kind} · ${catalog.get(action.championId)!.name}`))
  }
  assert.deepEqual(tags(sectionByHeading(sheet, 'Current compositions'), 'h3').map(content), ['blue', 'red'])
  named(sheet, 'p', `Next action: ${nextPhase(draft)!.side} ${nextPhase(draft)!.kind}`)
})

test('prep sheet scouting lists convey filtered denominators and a textual simulated pivot', () => {
  const scouting = sectionByHeading(sheet, 'Scouting')
  assert.deepEqual(tags(scouting, 'h3').map(content), ['Priority picks', 'Priority bans', 'Jungle path', 'First objective setup', 'Early trades', 'Side performance'])
  const pickList = tags(scouting, 'ul')[0]
  const stats = prepData(opponent, filters, sample, draft, history.source).scouting
  assert.deepEqual(tags(pickList, 'li').map(content), stats.picks.slice(0, 5).map(pick => `${pick.name} · ${pick.count}/${sample.length}`))
  const exported = sectionByHeading(sheet, 'Enemy ban outlook')
  assert.deepEqual(tags(exported, 'li').map(content), outlook.predictions.map(ban => `${ban.name} · ${ban.count}/${outlook.sample}`))
  assert.ok(tags(exported, 'p').some(el => content(el).startsWith(`If ${current.name} is banned: ${outlook.pivot!.name} ·`)))
})

test('empty prep sheet keeps headings and communicates missing draft and side data as text', () => {
  const empty = draft.games.slice(0, 1).map(() => [])
  const report = readHtml(printableSheet(prepData(opponent, filters, [], { ...draft, games: empty }, history.source)))
  named(report, 'p', 'No actions yet.')
  named(report, 'p', 'History locks: None')
  const scouting = sectionByHeading(report, 'Scouting')
  assert.deepEqual(tags(tags(scouting, 'ul').at(-1)!, 'li').map(content), ['blue · No games', 'red · No games'])
  named(sectionByHeading(report, 'Enemy ban outlook'), 'li', 'No eligible historical bans')
})

test('empty sample ban simulator avoids misleading side mismatch text', () => {
  const emptyOutlook = banOutlook([], draft, enemy)
  const markup = readHtml(renderToStaticMarkup(createElement(rendered.BanSimulator, {
    outlook: emptyOutlook, options, scenario: undefined, onScenario: () => {}, onSide: () => {},
  })))
  const live = only(elements(markup, el => el.attrs['aria-live'] === 'polite'), 'empty ban outlook')
  named(live, 'p', '0 filtered games · no matches in this selection')
})
