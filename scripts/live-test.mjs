// Runs the real fetch + analysis code against the live Chess.com API.
// Usage: npm run test:live            (default accounts)
//        npm run test:live -- erik hikaru
import { fetchAll, ApiError } from '../src/api.js'
import { analyze } from '../src/analyze.js'

const users = process.argv.slice(2).length ? process.argv.slice(2) : ['hikaru', 'magnuscarlsen', 'erik']
let failed = 0

for (const u of users) {
  process.stdout.write(`\n▸ ${u}\n`)
  try {
    const t0 = Date.now()
    const { profile, stats, games } = await fetchAll(u, 50)
    const r = analyze(profile, stats, games)
    const timed = r.games.filter(g => g.times.length).length
    console.log(`  score ${r.score}% · ${r.verdict} · ${r.games.length} games · ${r.reviewed} with accuracy · ${timed} with clock data · ${Date.now() - t0} ms`)
    r.metrics.forEach(m => console.log(`  ${m.label.padEnd(26)} ${String(m.value).padEnd(12)} ${m.score === null ? 'no data' : m.status}`))
    if (!r.games.length || Number.isNaN(r.score)) throw new Error('analysis produced no usable result')
  } catch (e) {
    failed++
    console.log(`  ✗ ${e instanceof ApiError ? `${e.kind}: ${e.message}` : e.stack || e}`)
  }
}

console.log(failed ? `\n${failed} of ${users.length} failed` : `\nAll ${users.length} passed`)
process.exit(failed ? 1 : 0)
