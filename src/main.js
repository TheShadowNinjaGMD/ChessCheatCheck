import './style.css'
import { ApiError, fetchAll } from './api.js'
import { analyze, parseAll } from './analyze.js'
import { runEngine } from './runner.js'
import { icon } from './icons.js'
import { GREEN, ORANGE, RED, esc, scatterChart, pacingChart } from './charts.js'

const PRESETS = [
  { label: 'Hikaru (GM)', u: 'hikaru' },
  { label: 'Magnus Carlsen (GM)', u: 'magnuscarlsen' },
  { label: 'Erik (club-level)', u: 'erik' }
]
const col = s => (s === 'Normal' ? GREEN : s === 'Notable' ? ORANGE : RED)
const lvlCol = l => (l === 'low' ? GREEN : l === 'mid' ? ORANGE : RED)
const safeUrl = u => (/^https:\/\//.test(u || '') ? esc(u) : '')
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

const $ = id => document.getElementById(id)
const form = $('form'), input = $('q'), btn = $('go'), errBox = $('err'), out = $('out')
let rep = null, limit = 50, busy = false
let ctx = null, engineAcc = {}, eng = { phase: 'idle' }, abortCtl = null
const engineOpts = { depth: 14, max: 25 }
const DEPTHS = [{ v: 12, l: 'Quick', ms: 48 }, { v: 14, l: 'Balanced', ms: 115 }, { v: 16, l: 'Thorough', ms: 300 }]
const MAXES = [{ v: 10, l: '10 games' }, { v: 25, l: '25 games' }, { v: 0, l: 'All' }]
const canEngine = typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined'

// icons in static markup
$('searchIcon').innerHTML = icon('search', 20)
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon, 18) })

// preset chips
PRESETS.forEach(p => {
  const b = document.createElement('button')
  b.type = 'button'; b.className = 'chip glass refract'; b.textContent = p.label
  b.onclick = () => { input.value = p.u; run(p.u) }
  $('presets').appendChild(b)
})

// segmented control (sample size)
const seg = $('seg')
seg.querySelectorAll('button').forEach((b, i) => {
  b.onclick = () => {
    limit = +b.dataset.n
    $('allnote').hidden = limit !== 0
    seg.style.setProperty('--i', i)
    seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b))
  }
})

form.onsubmit = e => { e.preventDefault(); run(input.value) }

async function run(name) {
  name = name.trim()
  if (!name || busy) return
  busy = true
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Loading'
  errBox.hidden = true
  abortCtl?.abort()
  out.classList.remove('quiet')
  out.innerHTML = skeleton()
  try {
    const busyLabel = t => { btn.innerHTML = `<span class="spin"></span>${t}` }
    const { profile, stats, games } = await fetchAll(name, limit, p => busyLabel(`Loading ${p.month}/${p.months} months · ${p.games.toLocaleString()} games`))
    const parsed = await parseAll(games, profile.username, (i, n) => busyLabel(`Reading games ${i.toLocaleString()}/${n.toLocaleString()}`))
    busyLabel('Analysing')
    await new Promise(r => setTimeout(r, 0))
    ctx = { profile, stats, games: parsed }; engineAcc = {}; eng = { phase: 'idle' }
    rep = analyze(profile, stats, parsed, engineAcc)
    render()
    history.replaceState(null, '', `?u=${encodeURIComponent(profile.username)}`)
    out.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  } catch (e) {
    console.error(e)
    out.innerHTML = ''
    errBox.hidden = false
    errBox.innerHTML = `<span class="ico" style="color:${RED}">${icon('warn', 20)}</span><span>${esc(e instanceof ApiError ? e.message : 'Something went wrong while analysing this account.')}</span>`
  } finally {
    busy = false; btn.disabled = false; btn.textContent = 'Analyse'
  }
}

const skeleton = () => `<div class="glass sk" style="height:240px"></div><div class="grid3">${'<div class="glass sk" style="height:200px"></div>'.repeat(6)}</div>`

function ring(v, color, instant = false) {
  const r = 72, c = 2 * Math.PI * r
  return `<svg width="188" height="188" viewBox="0 0 188 188" class="ring" role="img" aria-label="Suspicion score ${v} out of 100">
    <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".55"/></linearGradient></defs>
    <circle cx="94" cy="94" r="${r}" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="16"/>
    <circle id="ringfg" cx="94" cy="94" r="${r}" fill="none" stroke="url(#rg)" stroke-width="16" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${instant ? c * (1 - v / 100) : c}" data-to="${c * (1 - v / 100)}" transform="rotate(-90 94 94)"/>
    <text id="ringnum" x="94" y="102" text-anchor="middle" fill="#fff" font-size="44" font-weight="700" letter-spacing="-1">${instant ? v : 0}%</text>
    <text x="94" y="126" text-anchor="middle" fill="rgba(235,235,245,.6)" font-size="12">Suspicion</text></svg>`
}

function render(quiet = false) {
  const profile = ctx.profile
  out.classList.toggle('quiet', quiet)
  const timed = rep.games.filter(g => g.times.length).slice(0, 150)   // newest first; keeps the dropdown usable for huge samples
  const pill = (c, t) => `<span class="pill" style="--c:${c}">${t}</span>`
  const av = safeUrl(profile.avatar)
  out.innerHTML = `
  <section class="glass hero rise">
    ${ring(rep.score, lvlCol(rep.level), quiet)}
    <div class="grow">
      <div class="who">${av ? `<img src="${av}" alt="" width="44" height="44">` : ''}
        <div><div class="name">${profile.title ? `<span class="title">${esc(profile.title)}</span>` : ''}${esc(profile.username)}</div>
        <div class="muted xs">Avg rating in sample ${rep.rating} · ${rep.games.length} games · ${rep.reviewed} with accuracy data</div></div></div>
      <div class="verdict">${pill(lvlCol(rep.level), esc(rep.verdict))}</div>
      <ul class="bul">${rep.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
    </div>
  </section>
  <section class="glass engine rise" id="eng" style="--d:40ms">${engineInner()}</section>
  <section class="grid3">${rep.metrics.map((m, i) => {
    const c = m.score === null ? '#8e8e93' : col(m.status)
    return `<article class="glass metric rise" style="--d:${60 + i * 50}ms">
      <div class="mh"><span class="ml"><span class="ico">${icon(m.key)}</span>${esc(m.label)}</span><span class="w">${m.weight}%</span></div>
      <div class="big">${esc(m.value)}</div>
      <div class="meter" style="--c:${c}"><i style="--p:${m.score === null ? 0 : Math.max(.03, m.score)}"></i></div>
      <p class="xs dim">${esc(m.baseline)}</p><p class="xs muted grow">${esc(m.detail)}</p>
      <div class="foot">${pill(c, m.score === null ? 'No data' : m.status)}</div></article>`
  }).join('')}</section>
  <section class="grid2">
    <article class="glass pad rise" style="--d:300ms"><h3>Accuracy vs. Move Count</h3><p class="xs dim mb">Red zone: 20+ moves and 94%+ accuracy.</p>${scatterChart(rep.games)}</article>
    <article class="glass pad rise" style="--d:350ms"><div class="row"><h3>Move-Time Pacing</h3>${timed.length ? `<select id="sel" aria-label="Choose a game">${timed.map((g, i) => `<option value="${i}">${new Date(g.endTime * 1000).toLocaleDateString()} · ${esc(g.timeClass)} · ${g.moves}m</option>`).join('')}</select>` : ''}</div>
      <p class="xs dim mb">Seconds per move. Flat, uniform pacing suggests robotic play.</p><div id="pace">${pacingChart(timed[0])}</div></article>
  </section>
  <section class="glass list rise" style="--d:400ms"><h3 class="pad">Most Anomalous Games</h3>
    ${rep.flagged.map(g => {
      const c = g.score >= 60 ? RED : g.score >= 25 ? ORANGE : GREEN
      return `<a class="gl" href="${safeUrl(g.url)}" target="_blank" rel="noreferrer"><div>
        <div class="gt">${new Date(g.endTime * 1000).toLocaleDateString()} · ${esc(g.timeClass)} <span class="dim">(${esc(g.timeControl)})</span></div>
        <div class="xs dim">Opp ${g.oppRating} · ${g.moves} moves · ${g.accuracy !== null ? g.accuracy.toFixed(1) + '% accuracy' + (g.accSource === 'stockfish' ? ' (Stockfish est.)' : '') : 'no accuracy'} · ${g.result}</div></div>
        <div class="gr">${pill(c, Math.round(g.score))}<span class="dim">${icon('open', 16)}</span></div></a>`
    }).join('')}</section>`

  const s = $('sel')
  if (s) s.onchange = () => { $('pace').innerHTML = pacingChart(timed[+s.value]) }

  // animate the ring + number
  const f = $('ringfg'), n = $('ringnum')
  if (quiet) return
  if (reduced) { f.setAttribute('stroke-dashoffset', f.dataset.to); n.textContent = rep.score + '%'; return }
  requestAnimationFrame(() => requestAnimationFrame(() => f.setAttribute('stroke-dashoffset', f.dataset.to)))
  const t0 = performance.now()
  const tick = t => {
    const k = Math.min(1, (t - t0) / 1000), e = 1 - Math.pow(1 - k, 3)
    n.textContent = Math.round(rep.score * e) + '%'
    if (k < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}


// ---------- Stockfish accuracy check ----------
const fmtTime = ms => {
  const s = Math.max(1, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
  return `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')} min`
}
const todoGames = () => rep.games.filter(g => g.accuracy === null && g.sans.length >= 8)
function plan() {
  const t = todoGames(), pick = engineOpts.max > 0 ? t.slice(0, engineOpts.max) : t
  const positions = pick.reduce((n, g) => n + g.sans.length + 1, 0)
  const per = DEPTHS.find(d => d.v === engineOpts.depth).ms
  return { total: t.length, count: pick.length, positions, est: positions * per }
}
function segHtml(key, opts, cur) {
  const i = Math.max(0, opts.findIndex(o => o.v === cur))
  return `<div class="seg glass" role="radiogroup" style="--i:${i};--n:${opts.length}" data-seg="${key}"><i></i>${opts.map(o =>
    `<button type="button" role="radio" aria-checked="${o.v === cur}" data-act="opt" data-k="${key}" data-v="${o.v}">${o.l}</button>`).join('')}</div>`
}
function engineInner() {
  const head = (tag) => `<div class="eh"><span class="ml"><span class="ico">${icon('cpu')}</span>Stockfish accuracy check</span>${tag}</div>`
  const tag = t => `<span class="xs dim">${t}</span>`
  const n = rep.games.length
  if (!canEngine) return head('') + '<p class="xs muted">This browser cannot run WebAssembly workers, so the in-browser engine is unavailable.</p>'
  if (eng.phase === 'running') return head(tag('running on your device')) + `
    <div class="bar" role="progressbar" aria-label="Stockfish analysis progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="bar"><i id="barfill"></i></div>
    <div class="bmeta"><span id="bpct" class="bpct">0%</span><span id="bsub" class="xs muted">Starting engine…</span></div>
    <div class="erow"><button class="btn ghost" data-act="cancel">Cancel</button><span class="xs dim">Results for finished games are kept if you cancel.</span></div>`
  const p = plan()
  let note = ''
  if (eng.phase === 'done') {
    const moved = eng.after - eng.before
    note = `<p class="enote">${eng.cancelled ? 'Stopped early. ' : ''}Analysed <b>${eng.analysed}</b> game${eng.analysed === 1 ? '' : 's'} with Stockfish.
      Suspicion score <b>${eng.before}%</b> → <b>${eng.after}%</b>${moved === 0 ? ' (unchanged)' : ''}.</p>`
  } else if (eng.phase === 'error') {
    note = `<p class="enote err">${esc(eng.msg)}</p>`
  }
  if (!p.total) return head(tag(`${rep.reviewed}/${n} games have accuracy`)) + note +
    `<p class="xs muted">${eng.phase === 'done' ? 'Every game in this sample now has an accuracy figure.' : 'Every game in this sample already has Chess.com accuracy data, so there is nothing for Stockfish to estimate.'}</p>`
  return head(tag('runs on your device')) + note + `
    <p class="xs muted">Chess.com only publishes accuracy for games that were reviewed (${rep.reviewed} of ${n} here). Stockfish 19 can estimate it for the other ${p.total}, entirely in your browser. Nothing is uploaded.</p>
    <div class="eopts"><div class="ecol"><span class="xs dim">Depth</span>${segHtml('depth', DEPTHS.map(d => ({ v: d.v, l: d.l })), engineOpts.depth)}</div>
      <div class="ecol"><span class="xs dim">Games</span>${segHtml('max', MAXES, engineOpts.max)}</div></div>
    <div class="erow"><button class="btn primary" data-act="run">${eng.phase === 'done' ? 'Analyse more' : 'Run analysis'}</button>
      <span class="xs dim" id="eest">${p.count} game${p.count === 1 ? '' : 's'} · ${p.positions} positions · roughly ${fmtTime(p.est)}</span></div>`
}
const paintEngine = () => { const el = $('eng'); if (el) el.innerHTML = engineInner() }
function updateProgress(p) {
  const bar = $('bar'); if (!bar) return
  const f = p.pos / p.total, elapsed = performance.now() - p.startedAt
  const left = p.pos > 8 ? (elapsed / p.pos) * (p.total - p.pos) : null
  $('barfill').style.transform = `scaleX(${f})`
  $('bpct').textContent = Math.round(f * 100) + '%'
  bar.setAttribute('aria-valuenow', Math.round(f * 100))
  $('bsub').textContent = `Game ${p.game} of ${p.games} · position ${p.pos} of ${p.total}` + (left !== null ? ` · about ${fmtTime(left)} left` : '')
}
async function startEngine() {
  if (eng.phase === 'running' || !rep) return
  const before = rep.score
  abortCtl = new AbortController()
  const mine = abortCtl
  eng = { phase: 'running' }; paintEngine()
  try {
    const r = await runEngine({ games: rep.games, depth: engineOpts.depth, max: engineOpts.max, signal: mine.signal, onProgress: updateProgress })
    if (ctx == null || abortCtl !== mine) return                // a new search replaced this one
    Object.assign(engineAcc, r.results)
    rep = analyze(ctx.profile, ctx.stats, ctx.games, engineAcc)
    eng = { phase: 'done', analysed: r.analysed, cancelled: r.cancelled, before, after: rep.score }
  } catch (e) {
    console.error(e)
    if (abortCtl !== mine) return
    eng = { phase: 'error', msg: e?.message || 'The engine failed to run.' }
  }
  render(true)
}
out.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return
  const act = b.dataset.act
  if (act === 'run') startEngine()
  else if (act === 'cancel') { abortCtl?.abort(); b.disabled = true; b.textContent = 'Stopping…' }
  else if (act === 'opt') {
    engineOpts[b.dataset.k] = +b.dataset.v
    const seg = b.closest('.seg'), btns = [...seg.querySelectorAll('button')]
    seg.style.setProperty('--i', btns.indexOf(b))
    btns.forEach(x => x.setAttribute('aria-checked', x === b))
    const p = plan()
    $('eest').textContent = `${p.count} game${p.count === 1 ? '' : 's'} · ${p.positions} positions · roughly ${fmtTime(p.est)}`
  }
})

// liquid-glass specular highlight follows the pointer
document.addEventListener('pointermove', e => {
  const g = e.target.closest?.('.glass')
  if (g) {
    const r = g.getBoundingClientRect()
    g.style.setProperty('--mx', e.clientX - r.left + 'px')
    g.style.setProperty('--my', e.clientY - r.top + 'px')
  }
  const t = e.target.closest?.('[data-tip]')
  const tip = $('tip')
  if (!t) { tip.style.display = 'none'; return }
  tip.innerHTML = t.getAttribute('data-tip'); tip.style.display = 'block'
  tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'
  tip.style.top = e.clientY + 14 + 'px'
})

// ?u=username deep link
const q = new URLSearchParams(location.search).get('u')
if (q) { input.value = q; run(q) }
