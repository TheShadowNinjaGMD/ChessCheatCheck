import { Chess } from 'chess.js'
import { gameAccuracy } from './accuracy.js'

/**
 * Minimal UCI client. It talks to any transport that can send a line and report lines back,
 * so the same code drives a Web Worker in the browser and a Node child process in tests.
 *   transport = { send(line), onLine(cb), terminate() }
 */
export class UciEngine {
  constructor(transport) {
    this.t = transport
    this.listeners = new Set()
    transport.onLine(line => this.listeners.forEach(f => f(line)))
  }
  send(cmd) { this.t.send(cmd) }
  waitFor(test, ms = 20000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.listeners.delete(on); reject(new Error('Stockfish did not respond in time.')) }, ms)
      const on = line => { if (test(line)) { clearTimeout(timer); this.listeners.delete(on); resolve(line) } }
      this.listeners.add(on)
    })
  }
  async init(hashMb = 32) {
    const ok = this.waitFor(l => l === 'uciok')
    this.send('uci'); await ok
    this.send(`setoption name Hash value ${hashMb}`)
    const ready = this.waitFor(l => l === 'readyok')
    this.send('isready'); await ready
  }
  /** Search a position to a fixed depth. Resolves { type: 'cp'|'mate', v } from the side to move's view. */
  evaluate(fen, depth) {
    return new Promise(resolve => {
      let last = null
      const on = line => {
        if (line.startsWith('info') && / score /.test(line) && !/(lowerbound|upperbound)/.test(line)) {
          const m = line.match(/score (cp|mate) (-?\d+)/)
          if (m) last = { type: m[1], v: +m[2] }
        } else if (line.startsWith('bestmove')) { this.listeners.delete(on); resolve(last) }
      }
      this.listeners.add(on)
      this.send(`position fen ${fen}`)
      this.send(`go depth ${depth}`)
    })
  }
  stop() { this.send('stop') }
  quit() { try { this.send('quit') } catch {} this.t.terminate() }
}

/** Browser transport: Stockfish runs in a Web Worker, so the page stays responsive. */
export function workerTransport(url) {
  const w = new Worker(url)
  const cbs = []
  const errs = []
  w.onmessage = e => {
    const d = typeof e.data === 'string' ? e.data : ''
    d.split('\n').forEach(l => { if (l) cbs.forEach(f => f(l.trim())) })
  }
  w.onerror = e => errs.forEach(f => f(new Error('Could not load Stockfish (' + (e.message || 'worker error') + ').')))
  return { send: l => w.postMessage(l), onLine: f => cbs.push(f), onError: f => errs.push(f), terminate: () => w.terminate() }
}

// Mates and huge scores are capped, as win% flattens out there anyway.
const toWhiteCp = (ev, stm) => {
  if (!ev) return 0
  const cp = ev.type === 'mate' ? (ev.v > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, ev.v))
  return stm === 'w' ? cp : -cp
}

/**
 * Evaluate every position of a game and return the player's estimated accuracy.
 * `onPosition(i)` fires after each position; `signal` (AbortSignal) cancels between positions.
 */
export async function analyseGame(engine, sans, color, depth, { onPosition, signal } = {}) {
  const chess = new Chess()
  const fens = [chess.fen()], over = [null]
  for (const san of sans) {
    try { chess.move(san) } catch { break }
    fens.push(chess.fen())
    over.push(chess.isCheckmate() ? 'mate' : chess.isGameOver() ? 'draw' : null)
  }
  if (fens.length < 3) return null
  const cps = []
  for (let i = 0; i < fens.length; i++) {
    if (signal?.aborted) return undefined
    const stm = fens[i].split(' ')[1]
    if (over[i] === 'mate') cps.push(stm === 'w' ? -1000 : 1000)     // side to move is checkmated
    else if (over[i] === 'draw') cps.push(0)
    else cps.push(toWhiteCp(await engine.evaluate(fens[i], depth), stm))
    onPosition?.(i)
  }
  return gameAccuracy(cps, color)
}
