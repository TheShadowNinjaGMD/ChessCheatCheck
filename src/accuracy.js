// Accuracy from engine evaluations, using Lichess's published formulas
// (win-probability curve, per-move accuracy, volatility-weighted + harmonic blend).
// This is an estimate in the same spirit as Chess.com's, not the same number: Chess.com's own
// formula is proprietary, and a shallow in-browser search is noisier than their analysis.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1)
const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))) }

/** centipawns (from White's point of view) -> White's win probability, 0..100 */
export const winPct = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamp(cp, -1000, 1000))) - 1)

/** accuracy of one move from the win% drop it caused (+1 uncertainty bonus, as Lichess does) */
export const moveAccuracy = drop => clamp(103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669 + 1, 0, 100)

/**
 * @param {number[]} whiteCp centipawn eval of each position (index 0 = start), from White's view
 * @param {'white'|'black'} color the player to score
 * @returns {number|null} accuracy 0..100, or null if the player made no moves
 */
export function gameAccuracy(whiteCp, color) {
  const w = whiteCp.map(winPct)                       // White's win%
  const mine = color === 'white' ? w : w.map(x => 100 - x)
  const accs = [], weights = []
  const win = clamp(Math.floor(whiteCp.length / 10), 2, 8)
  for (let ply = color === 'white' ? 0 : 1; ply < whiteCp.length - 1; ply += 2) {
    accs.push(moveAccuracy(mine[ply] - mine[ply + 1]))
    const from = clamp(ply - Math.floor(win / 2), 0, Math.max(0, w.length - win))
    weights.push(clamp(std(w.slice(from, from + win)), 0.5, 12))
  }
  if (!accs.length) return null
  const wsum = weights.reduce((s, x) => s + x, 0)
  const weighted = accs.reduce((s, a, i) => s + a * weights[i], 0) / wsum
  const harmonic = accs.length / accs.reduce((s, a) => s + 1 / Math.max(a, 0.5), 0)
  return clamp((weighted + harmonic) / 2, 0, 100)
}
