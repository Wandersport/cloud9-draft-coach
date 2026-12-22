import { pathToFileURL } from 'node:url'

// Keep licensed match content and credentials outside the browser bundle.
const endpoint = 'https://api-op.grid.gg/live-data-feed/series-state/graphql'
const query = `query DraftReview($seriesId: ID!) {
  seriesState(id: $seriesId) {
    id valid finished
    games { sequenceNumber finished draftActions {
      sequenceNumber type drafter { id } draftable { name }
    } }
  }
}`

export async function review(seriesId, key = process.env.GRID_API_KEY, send = fetch) {
  if (!/^\d+$/.test(seriesId ?? '') || !key?.trim()) throw Error('Provide a numeric series ID and a local GRID_API_KEY.')
  const response = await send(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': key },
    body: JSON.stringify({ query, variables: { seriesId } }),
  })
  if (!response.ok) throw Error(`GRID returned HTTP ${response.status}`)
  const result = await response.json()
  const state = result.data?.seriesState
  if (result.errors?.length || !state?.valid || String(state.id) !== seriesId || !state.games?.length) {
    throw Error('No valid series returned. Check access and the series ID.')
  }
  const inOrder = (a,b) => a.sequenceNumber - b.sequenceNumber
  const counts = new Map()
  const games = state.games.toSorted(inOrder).map(game => {
    const actions = game.draftActions.toSorted(inOrder).map(action => {
      const team = action.drafter?.id
      const name = action.draftable?.name
      if (!team || !name || !action.type) throw Error('Missing draft attribution.')
      const k = JSON.stringify([team, action.type, name])
      counts.set(k, (counts.get(k) ?? 0) + 1)
      return { turn: action.sequenceNumber, team, type: action.type, name }
    })
    return { game: game.sequenceNumber, finished: game.finished, actions }
  })
  if (!counts.size) throw Error('This series contains no game draft actions.')
  const tendencies = Array.from(counts, ([k,count]) => {
    const [team,type,name] = JSON.parse(k)
    return { team,type,name,count }
  }).sort((a,b) => b.count - a.count)
  return { seriesId, finished: state.finished, games, tendencies }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await review(process.argv[2]), null, 2)) }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
