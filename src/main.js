import './style.css'
import { ApiError, fetchAll } from './api.js'
import { analyze } from './analyze.js'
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
    seg.style.setProperty('--i', i)
    seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b))
  }
})

form.onsubmit = e => { e.preventDefault(); run(input.value) }

async function run(name) {
  name = name.trim()
  if (!name || busy) return
  busy = true
  btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Analysing'
  errBox.hidden = true
  out.innerHTML = skeleton()
  try {
    const { profile, stats, games } = await fetchAll(name, limit)
    rep = analyze(profile, stats, games)
    render(profile)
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

function ring(v, color) {
  const r = 72, c = 2 * Math.PI * r
  return `<svg width="188" height="188" viewBox="0 0 188 188" class="ring" role="img" aria-label="Suspicion score ${v} out of 100">
    <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".55"/></linearGradient></defs>
    <circle cx="94" cy="94" r="${r}" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="16"/>
    <circle id="ringfg" cx="94" cy="94" r="${r}" fill="none" stroke="url(#rg)" stroke-width="16" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-to="${c * (1 - v / 100)}" transform="rotate(-90 94 94)"/>
    <text id="ringnum" x="94" y="102" text-anchor="middle" fill="#fff" font-size="44" font-weight="700" letter-spacing="-1">0%</text>
    <text x="94" y="126" text-anchor="middle" fill="rgba(235,235,245,.6)" font-size="12">Suspicion</text></svg>`
}

function render(profile) {
  const timed = rep.games.filter(g => g.times.length)
  const pill = (c, t) => `<span class="pill" style="--c:${c}">${t}</span>`
  const av = safeUrl(profile.avatar)
  out.innerHTML = `
  <section class="glass hero rise">
    ${ring(rep.score, lvlCol(rep.level))}
    <div class="grow">
      <div class="who">${av ? `<img src="${av}" alt="" width="44" height="44">` : ''}
        <div><div class="name">${profile.title ? `<span class="title">${esc(profile.title)}</span>` : ''}${esc(profile.username)}</div>
        <div class="muted xs">Avg rating in sample ${rep.rating} · ${rep.games.length} games · ${rep.reviewed} with accuracy data</div></div></div>
      <div class="verdict">${pill(lvlCol(rep.level), esc(rep.verdict))}</div>
      <ul class="bul">${rep.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
    </div>
  </section>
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
        <div class="xs dim">Opp ${g.oppRating} · ${g.moves} moves · ${g.accuracy !== null ? g.accuracy.toFixed(1) + '% accuracy' : 'no accuracy'} · ${g.result}</div></div>
        <div class="gr">${pill(c, Math.round(g.score))}<span class="dim">${icon('open', 16)}</span></div></a>`
    }).join('')}</section>`

  const s = $('sel')
  if (s) s.onchange = () => { $('pace').innerHTML = pacingChart(timed[+s.value]) }

  // animate the ring + number
  const f = $('ringfg'), n = $('ringnum')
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
