// Runs the real Stockfish engine + the app's accuracy code in Node and sanity-checks the results.
//   npm run test:engine
import { createRequire } from 'node:module'
import { Chess } from 'chess.js'
import { UciEngine, analyseGame } from '../src/engine.js'

const require = createRequire(import.meta.url)
const stockfish = require('stockfish')
const DEPTH = Number(process.argv[2]) || 10

const cbs = []
const sf = stockfish('lite-single', line => cbs.forEach(f => f(String(line))))
const engine = new UciEngine({ send: l => sf.processCommand(l), onLine: f => cbs.push(f), terminate: () => sf.terminate() })

const games = [
  { name: 'Fool\'s mate (White blunders badly)', sans: 'f3 e5 g4 Qh4#'.split(' '), expect: { white: v => v < 60, black: v => v > 75 } },
  { name: 'Sound Giuoco Piano (both play well)', sans: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3 h6 Nbd2 Re8'.split(' '), expect: { white: v => v > 85, black: v => v > 85 } },
  { name: 'White throws the queen away (3.Qxe5+??)', sans: 'e4 e5 Qh5 Nc6 Qxe5+ Nxe5 d4 Nc6 Nf3 Nf6 Bc4 Be7'.split(' '), expect: { white: v => v < 75, black: v => v > 80 } }
]

let failed = 0
// every test game must be fully legal, otherwise the engine would score a truncated game
for (const g of games) { const c = new Chess(); for (const m of g.sans) c.move(m) }
try {
  await engine.init()
  for (const g of games) {
    for (const color of ['white', 'black']) {
      const t0 = Date.now()
      const acc = await analyseGame(engine, g.sans, color, DEPTH)
      const ok = acc !== null && g.expect[color](acc)
      if (!ok) failed++
      console.log(`${ok ? '✓' : '✗'} ${g.name} · ${color}: ${acc?.toFixed(1)}%  (${g.sans.length + 1} positions, ${Date.now() - t0} ms, depth ${DEPTH})`)
    }
  }
} catch (e) { failed++; console.error(e) }
engine.quit()
console.log(failed ? `\n${failed} check(s) failed` : '\nEngine and accuracy maths look right')
process.exit(failed ? 1 : 0)
