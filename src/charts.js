export const GREEN = '#30D158', ORANGE = '#FF9F0A', RED = '#FF453A', BLUE = '#0A84FF'

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const W = 520, H = 280, L = 36, R = 12, T = 12, B = 26

export function scatterChart(games) {
  const pts = games.filter(g => g.accuracy !== null).map(g => ({ x: g.moves, y: g.accuracy, sus: g.moves >= 20 && g.accuracy >= 94, sf: g.accSource === 'stockfish' }))
  if (!pts.length) return '<div class="empty">No reviewed games with accuracy data in this sample.</div>'
  const xMax = Math.max(60, ...pts.map(p => p.x + 5)), yMin = 30, yMax = 100
  const X = v => L + (v / xMax) * (W - L - R)
  const Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B)
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Scatter plot of accuracy against move count">`
  for (let y = 40; y <= 100; y += 20) s += `<line x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}" stroke="rgba(255,255,255,.06)"/><text x="${L - 8}" y="${Y(y) + 4}" text-anchor="end" class="ax">${y}%</text>`
  for (let x = 0; x <= xMax; x += 20) s += `<text x="${X(x)}" y="${H - 6}" text-anchor="middle" class="ax">${x}</text>`
  s += `<rect x="${X(20)}" y="${Y(100)}" width="${X(xMax) - X(20)}" height="${Y(94) - Y(100)}" rx="6" fill="${RED}" fill-opacity=".14" stroke="${RED}" stroke-opacity=".45" stroke-dasharray="3 3"/>`
  pts.forEach(p => { s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="5" fill="${p.sus ? RED : BLUE}" fill-opacity=".9" stroke="rgba(255,255,255,.5)" stroke-width=".75" data-tip="${p.x} moves · ${p.y.toFixed(1)}%${p.sf ? '<br>Stockfish estimate' : ''}"/>` })
  return s + '</svg>'
}

export function pacingChart(g) {
  if (!g) return '<div class="empty">No clock data available.</div>'
  const d = g.times
  const sorted = d.map(m => m.t).sort((a, b) => a - b)
  const med = sorted[Math.floor(sorted.length / 2)] || 0
  const yMax = Math.max(5, ...d.map(m => m.t)) * 1.1, xMax = d[d.length - 1].n
  const X = n => L + ((n - 1) / Math.max(1, xMax - 1)) * (W - L - R)
  const Y = v => T + (1 - v / yMax) * (H - T - B)
  let path = `M${X(d[0].n)},${Y(d[0].t)}`
  for (let i = 1; i < d.length; i++) {
    const x0 = X(d[i - 1].n), y0 = Y(d[i - 1].t), x1 = X(d[i].n), y1 = Y(d[i].t), mx = (x0 + x1) / 2
    path += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`
  }
  const area = `${path} L${X(xMax)},${Y(0)} L${X(d[0].n)},${Y(0)} Z`
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Seconds spent on each move"><defs><linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${BLUE}" stop-opacity=".45"/><stop offset="100%" stop-color="${BLUE}" stop-opacity="0"/></linearGradient></defs>`
  for (let i = 0; i <= 4; i++) { const v = (yMax / 4) * i; s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.05)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" class="ax">${Math.round(v)}s</text>` }
  const step = Math.max(1, Math.ceil(xMax / 10))
  for (let n = 1; n <= xMax; n += step) s += `<text x="${X(n)}" y="${H - 6}" text-anchor="middle" class="ax">${n}</text>`
  s += `<path d="${area}" fill="url(#gr)"/><path d="${path}" fill="none" stroke="${BLUE}" stroke-width="2.25" stroke-linecap="round"/>`
  s += `<line x1="${L}" x2="${W - R}" y1="${Y(med)}" y2="${Y(med)}" stroke="rgba(255,255,255,.4)" stroke-dasharray="4 4"/><text x="${W - R}" y="${Y(med) - 5}" text-anchor="end" class="ax">median ${med.toFixed(1)}s</text>`
  d.forEach(m => { s += `<circle cx="${X(m.n)}" cy="${Y(m.t)}" r="9" fill="transparent" data-tip="Move ${m.n} (${esc(m.san)})<br>${m.t.toFixed(1)}s · ${m.legal} legal moves"/>` })
  return s + '</svg>'
}
