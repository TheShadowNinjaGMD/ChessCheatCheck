const BASE = 'https://api.chess.com/pub'

export class ApiError extends Error {
  constructor(kind, msg) { super(msg); this.kind = kind }
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function getJson(url, retries = 0) {
  let res
  try { res = await fetch(url) } catch { throw new ApiError('network', 'Network error reaching Chess.com. Check your connection and try again.') }
  if (res.status === 429 && retries > 0) { await sleep(2000); return getJson(url, retries - 1) }   // back off, then retry
  if (res.status === 404) throw new ApiError('notfound', 'That username does not exist on Chess.com.')
  if (res.status === 429) throw new ApiError('ratelimit', 'Chess.com is rate-limiting requests. Wait a minute and retry.')
  if (!res.ok) throw new ApiError('network', `Chess.com returned an error (${res.status}).`)
  return res.json()
}

/**
 * Fetch a profile, its stats and recent rated standard-chess games, newest first.
 * `limit` is how many games to keep; 0 means every game on the account.
 * `onProgress({ month, months, games })` fires as monthly archives arrive.
 * Chess.com's Published-Data API allows CORS, so this runs straight from the browser.
 */
export async function fetchAll(username, limit = 50, onProgress) {
  const u = username.trim().toLowerCase()
  if (!/^[a-z0-9_-]{2,50}$/.test(u)) throw new ApiError('notfound', 'Enter a valid Chess.com username.')
  const profile = await getJson(`${BASE}/player/${u}`)
  const [stats, arch] = await Promise.all([
    getJson(`${BASE}/player/${u}/stats`).catch(() => ({})),
    getJson(`${BASE}/player/${u}/games/archives`)
  ])
  const archives = [...(arch.archives || [])].reverse()          // newest month first
  const want = limit > 0 ? limit : Infinity
  const batch = limit > 0 ? 2 : 4                                // a few months at once, kept in order
  const games = []
  for (let i = 0; i < archives.length && games.length < want; i += batch) {
    const months = await Promise.all(archives.slice(i, i + batch).map(url => getJson(url, 3)))
    for (const m of months) {
      const ok = (m.games || []).filter(g => g.rated && g.rules === 'chess' && g.pgn).reverse()
      games.push(...ok)
    }
    onProgress?.({ month: Math.min(i + batch, archives.length), months: archives.length, games: Math.min(games.length, want) })
  }
  if (games.length < 5) throw new ApiError('nogames', 'Not enough recent rated games to analyse (need at least 5).')
  return { profile, stats, games: limit > 0 ? games.slice(0, limit) : games }
}
