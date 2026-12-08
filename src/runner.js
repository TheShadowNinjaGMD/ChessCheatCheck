import { UciEngine, workerTransport, analyseGame } from './engine.js'

/**
 * Estimate accuracy with Stockfish for games Chess.com didn't review.
 * Returns { results: { [gameUrl]: accuracy }, analysed, cancelled }.
 * onProgress({ game, games, pos, total, startedAt }) fires after every evaluated position.
 */
export async function runEngine({ games, depth, max, onProgress, onGame, signal }) {
  const todo = games.filter(g => g.accuracy === null && g.sans.length >= 8).slice(0, max > 0 ? max : Infinity)
  const results = {}
  if (!todo.length) return { results, analysed: 0, cancelled: false }

  const total = todo.reduce((s, g) => s + g.sans.length + 1, 0)
  const transport = workerTransport(new URL('stockfish/stockfish.js', document.baseURI).href)
  const failure = new Promise((_, reject) => transport.onError(reject))
  const engine = new UciEngine(transport)
  const onAbort = () => engine.stop()
  signal?.addEventListener('abort', onAbort)

  const startedAt = performance.now()
  let pos = 0, analysed = 0
  try {
    await Promise.race([engine.init(), failure])
    for (let i = 0; i < todo.length; i++) {
      if (signal?.aborted) break
      const g = todo[i]
      const acc = await Promise.race([
        analyseGame(engine, g.sans, g.color, depth, {
          signal,
          onPosition: () => { pos++; onProgress?.({ game: i + 1, games: todo.length, pos, total, startedAt }) }
        }),
        failure
      ])
      if (acc === undefined) break                // cancelled mid-game: drop the partial game
      if (acc !== null) { results[g.url] = acc; analysed++; onGame?.(g.url, acc) }
    }
  } finally {
    signal?.removeEventListener('abort', onAbort)
    engine.quit()
  }
  return { results, analysed, cancelled: !!signal?.aborted }
}
