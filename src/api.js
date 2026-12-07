const BASE = 'https://api.chess.com/pub'

export class ApiError extends Error {
  constructor(kind, msg) { super(msg); this.kind = kind }
}

async function getJson(url) {
  let res
  try { res = await fetch(url) } catch { throw new ApiError('network', 'Network error reaching Chess.com. Check your connection and try again.') }
  if (res.status === 404) throw new ApiError('notfound', 'That username does not exist on Chess.com.')
  if (res.status === 429) throw new ApiError('ratelimit', 'Chess.com is rate-limiting requests. Wait a minute and retry.')
  if (!res.ok) throw new ApiError('network', `Chess.com returned an error (${res.status}).`)
  return res.json()
}

/**
 * Fetch a profile, its stats and the most recent rated standard-chess games.
 * Chess.com's Published-Data API allows CORS, so this runs straight from the browser.
 */
export async function fetchAll(username, limit = 50) {
  const u = username.trim().toLowerCase()
  if (!/^[a-z0-9_-]{2,50}$/.test(u)) throw new ApiError('notfound', 'Enter a valid Chess.com username.')
  const profile = await getJson(`${BASE}/player/${u}`)
  const [stats, arch] = await Promise.all([
    getJson(`${BASE}/player/${u}/stats`).catch(() => ({})),
    getJson(`${BASE}/player/${u}/games/archives`)
  ])
  const archives = [...(arch.archives || [])].reverse().slice(0, 6)
  const games = []
  for (const url of archives) {
    const m = await getJson(url)
    const ok = (m.games || []).filter(g => g.rated && g.rules === 'chess' && g.pgn).reverse()
    games.push(...ok)
    if (games.length >= limit) break
  }
  if (games.length < 5) throw new ApiError('nogames', 'Not enough recent rated games to analyse (need at least 5).')
  return { profile, stats, games: games.slice(0, limit) }
}
