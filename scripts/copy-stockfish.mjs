// Copies the single-threaded "lite" Stockfish build (≈1.9 MB, no special server headers needed)
// from node_modules into public/stockfish/ so Vite serves it as a static file for the Web Worker.
import { cpSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = resolve(root, 'node_modules/stockfish')
const bin = resolve(pkg, 'bin')
if (!existsSync(bin)) {
  console.warn('[stockfish] package not installed yet. Run `npm install` first.')
  process.exit(0)
}
const js = readdirSync(bin).find(f => /^stockfish-.*lite-single\.js$/.test(f))
if (!js) { console.error('[stockfish] could not find a lite-single build in', bin); process.exit(1) }
const out = resolve(root, 'public/stockfish')
mkdirSync(out, { recursive: true })
cpSync(resolve(bin, js), resolve(out, 'stockfish.js'))
cpSync(resolve(bin, js.replace(/\.js$/, '.wasm')), resolve(out, 'stockfish.wasm'))
cpSync(resolve(pkg, 'Copying.txt'), resolve(out, 'COPYING.txt'))   // Stockfish is GPL-3.0
console.log(`[stockfish] copied ${js} -> public/stockfish/`)
