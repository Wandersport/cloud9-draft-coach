import { test } from 'node:test'
import assert from 'node:assert/strict'
import { review } from '../scripts/grid.mjs'

const turn = (n: number) => ({ sequenceNumber:n, type:'ban', drafter:{id:'blue'}, draftable:{name:'North'} })
const games = [2,1].map(n => ({ sequenceNumber:n, finished:true, draftActions:[turn(1)] }))
const data = { seriesState:{ id:'12', valid:true, finished:true, games } }
test('private scouting sorts games and groups repeated bans without disclosing credentials', async () => {
  const report = await review('12','synthetic-fixture',async (_url, init) => {
    assert.equal(init.redirect,'error')
    assert.equal(JSON.parse(init.body).variables.seriesId,'12')
    return Response.json({data})
  })
  assert.deepEqual(report.games.map(g=>g.game),[1,2])
  assert.deepEqual(report.tendencies,[{team:'blue',type:'ban',name:'North',count:2}])
  assert.ok(!JSON.stringify(report).includes('synthetic-fixture'))
})
test('no unauthenticated calls or partial data in private reports', async () => {
  await assert.rejects(review('12','',()=>assert.fail()),/GRID_API_KEY/)
  await assert.rejects(review('12','fixture',()=>Response.json({data,errors:[{}]})),/valid series/)
  await assert.rejects(review('13','fixture',()=>Response.json({data})),/valid series/)
  await assert.rejects(review('12','fixture',()=>new Response(null,{status:403})),/403/)
})
