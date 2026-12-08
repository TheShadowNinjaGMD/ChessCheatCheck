import { Chess } from 'chess.js'

const DRAWS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ramp = (x, lo, hi) => clamp((x - lo) / (hi - lo))
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)
const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))) }
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const status = s => (s === null || s < 0.33 ? 'Normal' : s < 0.66 ? 'Notable' : 'Flagged')
export const expectedAccuracy = elo => Math.min(92, 40 + 0.022 * elo)
const clk = s => s.split(':').reduce((a, p) => a * 60 + parseFloat(p), 0)

/** Every SAN move in a PGN, independent of clock tags (Daily games have none). */
export function extractSans(pgn) {
  const text = (pgn || '').split('\n').filter(l => !l.startsWith('[')).join(' ')
    .replace(/\{[^}]*\}/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\$\d+/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ')
  return text.split(/\s+/).filter(Boolean)
}

// Replaying every move to read clocks is the expensive part of parsing (~10 ms a game). The move-time
// heuristic only needs a solid recent sample, so only the newest games get it; older ones are counted cheaply.
export const CLOCK_GAMES = 300

export function parseGame(raw, username, withClocks = true) {
  const u = username.toLowerCase()
  const color = raw.white.username.toLowerCase() === u ? 'white' : 'black'
  const me = raw[color], opp = raw[color === 'white' ? 'black' : 'white']
  const result = me.result === 'win' ? 'win' : DRAWS.includes(me.result) ? 'draw' : 'loss'
  let base = NaN, inc = 0
  if (!raw.time_control.includes('/')) {
    const [b, i] = raw.time_control.split('+').map(Number)
    base = b; inc = i || 0
  }
  const movetext = (raw.pgn || '').split('\n').filter(l => !l.startsWith('[')).join(' ')
  const sans = extractSans(raw.pgn)
  const re = /(\S+)\s*\{\[%clk ([\d:.]+)\]\}/g
  const chess = new Chess()
  const prev = { white: base, black: base }
  const times = []
  let ply = 0, lastCapSq = '', m
  while (withClocks && (m = re.exec(movetext))) {
    const san = m[1].replace(/^\d+\.+/, '')
    if (!san) continue
    const side = ply % 2 === 0 ? 'white' : 'black'
    const legal = chess.moves().length
    let mv
    try { mv = chess.move(san) } catch { break }
    const left = clk(m[2])
    const t = Number.isFinite(prev[side]) ? Math.max(0, prev[side] - left + inc) : 0
    prev[side] = left
    const capture = mv.flags.includes('c') || mv.flags.includes('e')
    if (side === color) {
      times.push({ n: Math.floor(ply / 2) + 1, t, legal, capture, check: /[+#]/.test(mv.san), recapture: capture && lastCapSq === mv.to, san: mv.san })
    }
    lastCapSq = capture ? mv.to : ''
    ply++
  }
  const moves = Math.ceil((ply || sans.length) / 2)
  const usable = Number.isFinite(base) && times.length > 8
  const body = usable ? times.slice(5).map(x => x.t) : []
  const cv = body.length > 8 && mean(body) > 0 ? std(body) / mean(body) : null
  return {
    url: raw.url, endTime: raw.end_time, timeClass: raw.time_class, timeControl: raw.time_control,
    color, result, moves, rating: me.rating, oppRating: opp.rating,
    accuracy: raw.accuracies ? raw.accuracies[color] : null,
    accSource: raw.accuracies ? 'chess.com' : null,
    sans,
    times: usable ? times : [], base, cv, score: 0
  }
}

/** Parse many games, yielding to the browser regularly so the page stays responsive. */
export async function parseAll(raw, username, onProgress) {
  const out = []
  for (let i = 0; i < raw.length; i++) {
    try { out.push(parseGame(raw[i], username, i < CLOCK_GAMES)) } catch { /* skip unparseable game */ }
    if (i % 40 === 39) {
      onProgress?.(i + 1, raw.length)
      await new Promise(r => setTimeout(r, 0))
    }
  }
  onProgress?.(raw.length, raw.length)
  return out
}

function gameScore(g) {
  let s = 0
  if (g.accuracy !== null) {
    if (g.moves >= 20 && g.accuracy >= 94) s += 60 + (g.rating < 2000 ? 10 : 0)
    const e = expectedAccuracy(g.rating)
    s += clamp((g.accuracy - e) / (100 - e)) * 20
  }
  if (g.result === 'win' && g.moves < 25) s += 8
  if (g.cv !== null && g.cv < 0.45) s += 12
  return s
}

export function analyze(profile, stats, raw, engineAcc = {}) {
  const games = raw.map(r => { try { return r.sans ? r : parseGame(r, profile.username) } catch { return null } }).filter(Boolean)
  games.forEach(g => {                                    // layer Stockfish estimates onto games Chess.com didn't review
    if (g.accSource !== 'chess.com' && engineAcc[g.url] != null) { g.accuracy = engineAcc[g.url]; g.accSource = 'stockfish' }
  })
  games.forEach(g => (g.score = gameScore(g)))
  const n = games.length
  const chrono = [...games].sort((a, b) => a.endTime - b.endTime)
  const titled = !!profile.title
  const rating = Math.round(mean(games.map(g => g.rating)))
  const last = k => stats?.[k]?.last?.rating ?? null
  const metrics = []

  // 1. Account age vs rating
  const days = (Date.now() / 1000 - profile.joined) / 86400
  const maxR = Math.max(rating, ...['chess_rapid', 'chess_blitz', 'chess_bullet', 'chess_daily'].map(k => last(k) ?? 0))
  const ageScore = titled ? 0 : (1 - ramp(days, 30, 120)) * ramp(maxR, 1300, 2000)
  metrics.push({
    key: 'age', label: 'Account Age vs Rating', weight: 10, score: ageScore,
    value: days < 365 ? `${Math.round(days)} days` : `${(days / 365).toFixed(1)} yrs`,
    baseline: titled ? `Titled (${profile.title}), exempt` : 'Expected: 1500+ rating takes months of play',
    detail: `Account is ${Math.round(days)} days old with a peak current rating of ${maxR}.`, status: status(ageScore)
  })

  // 2. Win/loss and streaks
  const wins = games.filter(g => g.result === 'win').length
  const losses = games.filter(g => g.result === 'loss').length
  const winRate = wins / n
  let streak = 0, best = 0
  chrono.forEach(g => { streak = g.result === 'win' ? streak + 1 : 0; best = Math.max(best, streak) })
  const wlScore = Math.max(ramp(winRate, 0.6, 0.8), ramp(best, 8, 16))
  metrics.push({
    key: 'wl', label: 'Win / Loss & Streaks', weight: 15, score: wlScore,
    value: `${(winRate * 100).toFixed(0)}%`, baseline: 'Expected: ~50% (matchmaking). Longest streak: ' + best,
    detail: `${wins}W / ${losses}L / ${n - wins - losses}D across ${n} recent rated games; longest win streak ${best}.`, status: status(wlScore)
  })

  // 3. Rating climb
  const counts = {}
  games.forEach(g => { counts[g.timeClass] = (counts[g.timeClass] || 0) + 1 })
  const cls = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
  const cg = chrono.filter(g => g.timeClass === cls)
  let delta = 0, spanDays = 0
  for (let i = 0; i < cg.length; i++) {              // best rise inside any 45-day window
    for (let j = i + 1; j < cg.length && cg[j].endTime - cg[i].endTime <= 45 * 86400; j++) {
      if (cg[j].rating - cg[i].rating > delta) { delta = cg[j].rating - cg[i].rating; spanDays = Math.max(1, (cg[j].endTime - cg[i].endTime) / 86400) }
    }
  }
  const climbScore = ramp(delta, 100, 300)
  metrics.push({
    key: 'climb', label: 'Rating Climb Speed', weight: 10, score: climbScore,
    value: `${delta >= 0 ? '+' : ''}${delta}`, baseline: 'Expected: under +100 in 45 days',
    detail: `Best ${cls} rise in any 45-day window of the sample: ${delta >= 0 ? '+' : ''}${delta} points over ${spanDays.toFixed(0)} days.`, status: status(climbScore)
  })

  // 4. Accuracy vs Elo
  const rev = games.filter(g => g.accuracy !== null)
  let accScore = null, accValue = 'N/A'
  const sus = rev.filter(g => g.moves >= 20 && g.accuracy >= 94)
  if (rev.length) {
    const avg = mean(rev.map(g => g.accuracy))
    const exp = expectedAccuracy(mean(rev.map(g => g.rating)))
    const lowElo = mean(rev.map(g => g.rating)) < 2000 ? 1 : 0.8
    accScore = clamp(Math.max(sus.length / Math.max(3, rev.length * 0.3), ramp(avg - exp, 8, 22)) * lowElo)
    accValue = `${avg.toFixed(1)}%`
  }
  const expAcc = expectedAccuracy(rating)
  metrics.push({
    key: 'acc', label: 'Accuracy vs Elo', weight: 25, score: accScore, value: accValue,
    baseline: `Expected: ~${(expAcc - 4).toFixed(0)}–${(expAcc + 3).toFixed(0)}% at ${rating} Elo`,
    detail: rev.length
      ? `${sus.length} of ${rev.length} games with accuracy data had 20+ moves and 94%+ accuracy (sample: ${rev.length}/${n} games${rev.some(g => g.accSource === 'stockfish') ? `, ${rev.filter(g => g.accSource === 'stockfish').length} estimated with Stockfish` : ''}).`
      : 'No games in the sample have Chess.com accuracy data (only reviewed games include it). Run the Stockfish check to estimate it.',
    status: status(accScore)
  })

  // 5. Game length
  const winsG = games.filter(g => g.result === 'win')
  const quick = winsG.length ? winsG.filter(g => g.moves < 25).length / winsG.length : 0
  const avgWin = mean(winsG.map(g => g.moves))
  const lossG = games.filter(g => g.result === 'loss')
  const avgLoss = mean(lossG.map(g => g.moves))
  const lenScore = winsG.length >= 5 ? ramp(quick, 0.3, 0.6) : null
  metrics.push({
    key: 'len', label: 'Average Game Length', weight: 10, score: lenScore,
    value: `${mean(games.map(g => g.moves)).toFixed(0)} moves`,
    baseline: 'Expected: ~15–25% of wins end before move 25',
    detail: `${(quick * 100).toFixed(0)}% of wins end under 25 moves. Avg moves per win ${avgWin.toFixed(0)}, per loss ${avgLoss ? avgLoss.toFixed(0) : '–'}.`, status: status(lenScore)
  })

  // 6. Move time patterns
  const tg = games.filter(g => g.times.length && g.timeClass !== 'bullet')
  let timeScore = null, timeValue = 'N/A'
  let timeDetail = 'Not enough clock data (needs at least 3 non-bullet, non-daily games with clock annotations).'
  if (tg.length >= 3) {
    const cvs = tg.map(g => g.cv).filter(x => x !== null)
    const cvAvg = mean(cvs)
    const body = tg.flatMap(g => g.times.slice(5))
    const complex = body.filter(m => m.legal >= 38 || m.check).map(m => m.t)
    const simple = body.filter(m => m.legal <= 3 || m.recapture).map(m => m.t)
    const ratio = complex.length >= 5 && simple.length >= 5 && mean(simple) > 0 ? mean(complex) / mean(simple) : null
    let pauses = 0
    tg.forEach(g => {
      const med = median(g.times.map(m => m.t))
      g.times.slice(5).forEach(m => { if (m.t >= 15 && m.t >= 4 * med && (m.capture || m.check)) pauses++ })
    })
    const metro = ramp(0.8 - cvAvg, 0, 0.4)
    const cplx = ratio === null ? 0 : ramp(1.5 - ratio, 0, 0.5)
    const pause = ramp(pauses / tg.length, 0.5, 2)
    timeScore = 0.45 * metro + 0.4 * cplx + 0.15 * pause
    timeValue = `CV ${cvAvg.toFixed(2)}`
    timeDetail = `Move-time variation (std/mean) averages ${cvAvg.toFixed(2)} (human ≈ 0.8–1.2). ` +
      (ratio === null ? 'Not enough forced/complex moves to compare. ' : `Complex positions take ${ratio.toFixed(2)}× as long as obvious moves (humans ≈ 1.5×+). `) +
      `${pauses} long pause(s) before captures/checks.`
  }
  metrics.push({
    key: 'time', label: 'Move Time & Complexity', weight: 15, score: timeScore, value: timeValue,
    baseline: 'Expected: varied pacing, slower on complex moves', detail: timeDetail, status: status(timeScore)
  })

  // 7. Cross time control
  const r = last('chess_rapid'), d = last('chess_daily'), bl = last('chess_blitz'), bu = last('chess_bullet')
  const slow = Math.max(r ?? 0, d ?? 0), fast = [bl, bu].filter(x => !!x)
  let crossScore = null, crossVal = 'N/A'
  if (slow && fast.length) {
    const gap = slow - Math.min(...fast)
    crossScore = ramp(gap, 300, 800); crossVal = `${gap >= 0 ? '+' : ''}${gap}`
  }
  metrics.push({
    key: 'cross', label: 'Time-Control Disparity', weight: 15, score: crossScore, value: crossVal,
    baseline: 'Expected: slow vs fast gap under ~300',
    detail: `Rapid ${r ?? '–'} · Daily ${d ?? '–'} · Blitz ${bl ?? '–'} · Bullet ${bu ?? '–'}.`, status: status(crossScore)
  })

  const avail = metrics.filter(m => m.score !== null)
  const wsum = avail.reduce((s, m) => s + m.weight, 0)
  let score = wsum ? (avail.reduce((s, m) => s + m.weight * m.score, 0) / wsum) * 100 : 0
  if (titled) score *= 0.85
  score = Math.round(clamp(score, 0, 100))
  const level = score < 25 ? 'low' : score < 50 ? 'mid' : 'high'
  const verdict = level === 'low' ? 'Low Anomaly' : level === 'mid' ? 'Moderate Suspicion' : 'High Engine-Use Indicators'
  const bullets = metrics.filter(m => m.status !== 'Normal')
    .sort((a, b) => b.weight * (b.score ?? 0) - a.weight * (a.score ?? 0)).slice(0, 3).map(m => `${m.label}: ${m.detail}`)
  if (!bullets.length) bullets.push('No heuristic stood out against typical ranges for this rating.')
  if (profile.status && profile.status.startsWith('closed')) bullets.unshift(`Account status on Chess.com: ${profile.status}.`)
  const flagged = [...games].sort((a, b) => b.score - a.score).slice(0, 5)
  return { score, verdict, level, bullets, metrics, games, flagged, rating, reviewed: rev.length }
}
