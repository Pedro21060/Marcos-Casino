import { arcadeGames, diceOdds, gems, flight, prize, dropTime } from './odds.js'
import { plinko, graph, gem, bomb } from './arcade-art.js'
import { sound } from './audio.js'
const $ = (q) => document.querySelector(q)
const num = (x) => x.toLocaleString('de-DE')
const factor = (x) => (x / 100).toFixed(2) + '×'
const range = (min, max) => Array.from({ length: max - min + 1 }, (_, i) => min + i)
const set = (q, s) => {
  const el = $(q)
  if (el.textContent !== s) el.textContent = s
}
const select = (key, label, list, value) =>
  `<label>${label}<select id="a-${key}">${list.map((n, i) => `<option value="${typeof n === 'number' ? n : i}" ${(typeof n === 'number' ? n : i) === value ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`
const display = {
  plinko: '<canvas id="board" aria-label="Clavijas y multiplicadores"></canvas>',
  mines: `<div id="grid25">${range(0, 24)
    .map((i) => `<button data-cell="${i}" aria-label="Casilla ${i + 1}"></button>`)
    .join('')}</div>`,
  crash:
    '<div id="recent"></div><div id="sky"><canvas id="board"></canvas><div id="flight"><small></small><b></b></div></div><div id="pilots"></div>',
  dice: '<div id="gauge"><small>TIRADA · 0,00 – 99,99</small><strong>—</strong><div id="track"><i></i></div><div class="ends"><span>0</span><b></b><span>100</span></div></div>',
}
export class ArcadePanel {
  constructor(ui) {
    this.ui = ui
    this.opts = { rows: 12, risk: 1, count: 1, mines: 3, chance: 50, high: 0, n: 25 }
  }
  open() {
    const key = Object.keys(arcadeGames).find((k) => this.ui.s.settings.games[k])
    if (!key) return this.ui.show('closed', 'Arcade', 'El administrador ha cerrado los cuatro juegos.')
    this.ui.send('arcade', { op: 'open', key })
  }
  close() {
    if (this.data?.round?.active) {
      set('#err', 'Termina la ronda antes de salir.')
      return
    }
    this.ui.send('arcade', { op: 'close' })
  }
  sync(s) {
    const a = s.arcade,
      ui = this.ui
    this.data = a
    if (!a) {
      if (ui.panel === 'arcade' && ui.modal.open) ui.modal.close()
      return
    }
    const { key, round: r, crash: c } = a
    const fresh = ui.panel !== 'arcade' || this.key !== key
    this.key = key
    if (fresh) {
      this.last = null
      this.dirty = true
      const o = this.opts
      if (r) {
        for (const k of ['rows', 'risk', 'count', 'mines', 'chance', 'high']) if (k in r) o[k] = +r[k]
        o.n = r.stake / (r.count || 1)
      }
      o.n = Math.max(s.settings.min, Math.min(o.n, s.settings.max))
      const extra = {
        plinko:
          select('risk', 'Riesgo', ['Bajo', 'Medio', 'Alto'], o.risk) +
          select('rows', 'Filas', range(8, 16), o.rows) +
          select('count', 'Bolas', [1, 5, 10], o.count),
        mines: select('mines', 'Minas ocultas', range(1, 24), o.mines),
        crash: '',
        dice:
          select('high', 'Dirección', ['Menor que', 'Mayor o igual'], o.high) +
          `<label>Probabilidad <output></output><input type="range" min="2" max="95" id="a-chance" value="${o.chance}"></label>`,
      }
      ui.show(
        'arcade',
        'Arcade <span id="wallet"></span>',
        `<div id="arc-tabs">${Object.entries(arcadeGames)
          .map(([k, name]) => `<button data-tab="${k}" aria-pressed="${key === k}">${name}</button>`)
          .join('')}</div>
      <section id="arc-layout"><div id="arc-visual" class="${key}">${display[key]}</div>
      <div id="bet-box">
      <div id="arc-result" aria-live="polite"></div>
      <label>${key === 'plinko' ? 'Fichas por bola' : 'Apuesta'}<div id="stake"><input inputmode="numeric" id="a-n" type="number" step="1" value="${o.n}"><button data-scale="0.5">½</button><button data-scale="2">2×</button></div></label>
      <div id="params">${extra[key]}</div><div id="preview"></div>
      <button id="play"></button><small id="limits"></small></div></section>`,
        true,
      )
      ui.modal.classList.add('arcade')
      $('#arc-layout').oninput = (e) => {
        this.opts[e.target.id.slice(2)] = +e.target.value
        this.dirty = true
        this.refresh()
      }
      $('#arc-tabs').onclick = (e) => {
        const tab = e.target.dataset.tab
        if (tab && tab !== key) ui.send('arcade', { op: 'open', key: tab })
      }
      $('#arc-layout').onclick = (e) => this.click(e)
    }
    if (this.last !== r?.id) {
      this.last = r?.id
      this.dirty = true
      this.played = false
    }
    if (key === 'crash') {
      set('#recent', c.history.map(factor).join('   ') || 'VUELO EN SALA')
      set(
        '#pilots',
        c.players.map((v) => v.name + ' · ' + (v.rate ? factor(v.rate) : num(v.n))).join('   /   ') ||
          'Aún no hay apuestas',
      )
    }
    set('#limits', 'Límite total · ' + num(s.settings.min) + ' – ' + num(s.settings.max))
    this.refresh()
    this.draw(s.now)
  }
  click(e) {
    const b = e.target.closest('button')
    if (!b || b.disabled) return
    const { key, round: r, crash: c } = this.data
    const { min, max } = this.ui.s.settings
    const o = this.opts
    set('#err', '')
    if (b.dataset.scale) {
      o.n = Math.max(min, Math.min(Math.floor(o.n * +b.dataset.scale), max))
      $('#a-n').value = o.n
      this.refresh()
      return
    }
    let payload
    if (b.dataset.cell !== undefined) payload = { op: 'pick', id: r.id, cell: +b.dataset.cell }
    else if (r?.active) payload = { op: 'take', id: r.id }
    else payload = { ...o, high: !!o.high, op: 'bet', id: c?.id }
    this.ui.send('arcade', { key, ...payload })
  }
  refresh() {
    const { key, round: r } = this.data,
      o = this.opts
    const { min, max } = this.ui.s.settings
    const valid = Number.isSafeInteger(o.n) && o.n >= min && o.n * (key === 'plinko' ? o.count : 1) <= max
    this.valid = valid
    let preview = ''
    if (key === 'plinko') {
      preview = 'Total · ' + num(o.n * o.count) + ' fichas'
    } else if (key === 'mines') {
      const k = r?.active ? r.open.length : 0,
        m = r?.active ? r.mines : o.mines
      preview = `${25 - m - k} ${25 - m - k === 1 ? 'gema' : 'gemas'} · Siguiente ${factor(gems(m, k + 1))}`
      for (const [i, b] of [...$('#grid25').children].entries()) {
        const seen = r?.open.includes(i),
          mine = r?.bombs?.includes(i),
          hit = r?.hit === i
        const appearance = seen ? 'gem' : hit ? 'hit' : mine ? 'bomb' : ''
        if (appearance !== b.className) {
          b.className = appearance
          b.innerHTML = seen ? gem : mine ? bomb : ''
          b.setAttribute('aria-label', `Casilla ${i + 1}${seen ? ' · gema' : mine ? ' · mina' : ''}`)
          if (seen && r.active) sound('chip')
        }
        b.disabled = !r?.active || seen
      }
    } else if (key === 'dice') {
      const boundary = o.high ? 100 - o.chance : o.chance
      set('#params output', o.chance + ' %')
      set('.ends b', (o.high ? '≥ ' : '< ') + boundary)
      $('#track').style.background =
        `linear-gradient(90deg,${o.high ? '#fa6387' : '#4de5c3'} ${boundary}%,${o.high ? '#4de5c3' : '#fa6387'} ${boundary}%)`
      preview = `${factor(diceOdds(o.chance))} · Cobro ${num(prize(o.n, diceOdds(o.chance)))}`
    } else preview = 'La orden de retirada debe llegar al servidor antes del impacto.'
    set('#preview', !valid && !r?.active ? 'Revisa el importe y el límite total' : preview)
  }
  draw(now) {
    if (!this.data) return
    const { key, round: r, crash: c } = this.data,
      o = this.opts,
      age = now - (r?.at || 0)
    const anim = r && (key === 'plinko' ? age < dropTime(r.rows, r.count) : key === 'dice' && age < 650)
    set('#wallet', num(this.ui.s.profile.chips - (anim ? r.payout : 0)) + ' fichas')
    const busy = !!(r?.active || anim)
    if (this.busy !== busy || this.dirty || this.settings !== this.ui.s.settings) {
      this.settings = this.ui.s.settings
      this.busy = busy
      for (const b of document.querySelectorAll('#arc-tabs button'))
        b.disabled = busy || !this.settings.games[b.dataset.tab]
      for (const b of document.querySelectorAll('#bet-box input,#bet-box select,#stake button'))
        b.disabled = busy
      this.ui.modal.querySelector('[data-ui="close"]').disabled = !!r?.active
    }
    let action = 'Jugar',
      status = '',
      disabled = !this.valid
    if (key === 'plinko') {
      const board = $('#board'),
        size = board.clientWidth + ':' + board.clientHeight
      if (anim || this.dirty || this.anim || size !== this.size) {
        this.size = size
        plinko(
          board,
          o.rows,
          o.risk,
          r?.rows === o.rows && r.risk === o.risk && r.count === o.count ? r : null,
          age,
        )
      }
      action = o.count === 1 ? 'Soltar bola' : 'Soltar ' + o.count + ' bolas'
      status = anim ? 'En caída…' : 'Elige el riesgo y suelta la bola'
    } else if (key === 'mines') {
      action = 'Iniciar partida'
      status = 'Descubre gemas y retira a tiempo'
      if (r?.active) {
        const rate = gems(r.mines, r.open.length)
        status = factor(rate) + ' · ' + r.open.length + (r.open.length === 1 ? ' gema' : ' gemas')
        action = r.open.length ? 'Retirar · ' + num(prize(r.stake, rate)) : 'Elige una casilla'
        disabled = !r.open.length
      }
    } else if (key === 'dice') {
      action = 'Lanzar dados'
      status = anim ? 'Lanzando…' : 'Ajusta tu probabilidad'
      if (r) {
        const roll = anim ? Math.floor(Math.abs(Math.sin(age / 77)) * 9999) : r.roll
        set('#gauge strong', (roll / 100).toFixed(2))
        $('#track i').style.left = roll / 100 + '%'
        $('#gauge strong').style.color = anim ? '' : r.payout ? '#4de5c3' : '#ff7495'
      }
    } else {
      const wait = c.phase === 'wait',
        end = c.phase === 'end',
        ms = Math.max(0, now - c.start)
      const rate = end ? c.limit : wait ? 100 : flight(ms)
      graph($('#board'), end ? 6800 * Math.log(rate / 100) : wait ? 0 : ms, rate, c.phase)
      set('#flight small', end ? 'IMPACTO' : wait ? 'DESPEGUE EN' : 'EN VUELO')
      set('#flight b', wait ? (Math.max(0, -(now - c.start)) / 1000).toFixed(1) + ' s' : factor(rate))
      $('#flight').className = end ? 'down' : ''
      status = wait ? 'Apuestas abiertas' : end ? 'Fin del vuelo' : 'Vuelo compartido'
      disabled = true
      if (r?.active) {
        action = wait ? 'Apuesta aceptada' : 'Retirar · ' + num(prize(r.stake, rate))
        disabled = wait || end
      } else {
        action = wait ? 'Apostar' : 'Próximo vuelo'
        disabled = !this.valid || !wait || now >= c.start
      }
    }
    const result = r && !busy && (!c || r.id === c.id)
    if (result) {
      status = (r.net > 0 ? '+' : '') + num(r.net) + ' neto · Cobro ' + num(r.payout)
      if (key === 'plinko') status += ' · ' + r.wins.map(factor).join(' / ')
      if (r.rate) status += ' a ' + factor(r.rate)
      if (!this.played) {
        this.played = true
        sound(r.net > 0 ? 'win' : r.net < 0 ? 'loss' : 'chip')
      }
    }
    $('#arc-result').className = result ? (r.net > 0 ? 'positive' : r.net < 0 ? 'negative' : '') : ''
    set('#arc-result', status)
    set('#play', action)
    $('#play').disabled = disabled || !!anim
    this.dirty = false
    this.anim = anim
  }
}
