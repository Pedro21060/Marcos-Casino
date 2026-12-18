import { ArcadePanel } from './arcade.js'
import { arcadeGames, dances } from './odds.js'
import { invitation } from './lobby.js'
import {
  games,
  DENOMS,
  spots,
  multiplier,
  tone,
  color,
  bjValue,
  cardName,
  lines,
  symbols,
  pay,
  nearby,
} from './rules.js'
import { chipColors } from './tables.js'
import { options, modes } from './view.js'
import { audio, applyAudio } from './audio.js'
export const $ = (s) => document.querySelector(s)
const esc = (v) =>
  String(v ?? '').replace(
    /[<>"'&]/g,
    (k) => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' })[k],
  )
const fmt = (n) => n.toLocaleString('de-DE'),
  signed = (n) => (n > 0 ? '+' : '') + fmt(n)
function html(el, s) {
  if (el._html !== s) {
    el.innerHTML = s
    el._html = s
  }
}
const btn = (key, text, cl = '', attrs = '') =>
  `<button type="button" class="${cl}" data-ui="${key}" ${attrs}>${text}</button>`
const act = (key, text, cl = '', disabled = false) =>
  btn('act', text, cl, `data-op="${key}" ${disabled ? 'disabled' : ''}`)
const field = (label, key, value = '', type = 'text', attrs = '') =>
  `<label>${label}<input required type="${type}" name="${key}" value="${esc(value)}" ${attrs}></label>`
const phases = {
  waiting: 'Esperando jugadores',
  countdown: 'Comienza la mano',
  idle: 'En espera',
  open: 'Apuestas abiertas',
  last: 'Últimas apuestas',
  closed: 'No va más',
  spin: 'Girando',
  result: 'Resultado',
  paid: 'Pago de premios',
  deal: 'Repartiendo',
  dealer: 'Turno del crupier',
  play: 'En juego',
  reveal: 'Repartiendo',
}
const stakeLabel = (s) =>
  s.w ? s.label : { 2: 'Caballo', 3: 'Calle', 4: 'Cuadro', 6: 'Seisena' }[s.nums.length] + ' ' + s.key
const zoneName = (k) => games[k]?.name || arcadeGames[k] || 'Salón'
let toastTimer
export function notify(msg, win = false) {
  const el = $('#toast')
  el.textContent = msg
  el.className = win ? 'win' : ''
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.hidden = true), 3200)
  if ($('#modal').open && $('#err')) $('#err').textContent = msg
}
export class UI {
  constructor(world, send) {
    this.w = world
    this.send = send
    this.n = 25
    this.lines = 1
    this.modal = $('#modal')
    this.arcade = new ArcadePanel(this)
    this.modal.oncancel = (e) => {
      if (this.panel === 'arcade') {
        e.preventDefault()
        this.arcade.close()
      }
    }
    this.modal.onclose = () => {
      if (this.modal.open) return
      world.locked = false
      this.panel = null
    }
    this.modal.onclick = (e) => {
      if (e.target === this.modal && e.clientX < this.modal.getBoundingClientRect().left)
        this.click({ ui: 'close' })
    }
    world.onSpot = (s, remove, uid) => this.game(remove ? 'remove' : 'bet', { spot: s.key, n: this.n, uid })
    world.onStack = (remove) => this.game(remove ? 'clear' : 'bet', { n: this.n })
    world.onLines = (lines) => {
      this.lines = lines
      this.controls()
    }
    world.onSpin = () => this.game('spin', { n: this.n, lines: this.lines })
    world.onCamera = () => this.cameras()
    world.onDestination = () => this.hint()
    world.onHover = (spot) => this.hint()
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-ui]')
      if (b) this.click(b.dataset)
    })
    document.addEventListener('submit', (e) => {
      e.preventDefault()
      const f = e.target,
        data = Object.fromEntries(new FormData(f))
      if (f.id === 'auth') return
      if (f.id === 'message') {
        send('chat', data)
        f.reset()
        return
      }
      if (f.id === 'prefs') {
        Object.assign(options, {
          quality: +data.quality,
          sense: +data.sense,
          keys: data.keys,
          pad: !!data.pad,
          invert: !!data.invert,
        })
        localStorage.graphics = JSON.stringify(options)
        Object.assign(audio, { voice: +data.voice, music: +data.music, fx: +data.fx, mute: !!data.mute })
        applyAudio()
        this.onAudio?.()
        world.resize()
        this.modal.close()
        return
      }
      if (f.dataset.op) {
        for (const k of ['min', 'max', 'starting', 'jackpot', 'amount'])
          if (k in data) data[k] = Number(data[k])
        if (f.dataset.op === 'delete' && !confirm('¿Eliminar este perfil y conservar su auditoría?')) return
        send('admin', { ...data, op: f.dataset.op })
      }
    })
  }
  get me() {
    return this.w.me
  }
  get k() {
    return this.me?.table
  }
  get t() {
    return this.s?.tables[this.k]
  }
  game(type, opts = {}) {
    this.send('game', { key: this.k, action: { type, ...opts } })
  }
  click({ ui, op, k, n, id, cmd }) {
    if (ui === 'copy' || ui === 'share') {
      const url = invitation(this.s.room.code)
      if (ui === 'share' && navigator.share)
        return navigator.share({ title: 'Casino Imperial', url }).catch(() => {})
      const input = $('#invite-link')
      input.focus()
      input.select()
      if (navigator.clipboard)
        navigator.clipboard
          .writeText(url)
          .then(() => notify('Enlace copiado'))
          .catch(() => notify('Copia el enlace seleccionado'))
      else notify('Copia el enlace seleccionado')
      return
    }
    if (ui === 'closeRoom') {
      if (confirm('¿Cerrar esta sala para todos y borrar sus fichas e historial?')) this.send('closeRoom')
      return
    }
    if (ui === 'look') return this.w.look()
    if (ui === 'full') {
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      change.catch(() => notify('Pantalla completa no disponible'))
      return
    }
    if (ui === 'arcade') return this.arcade.open()
    if (ui === 'close' && this.panel === 'arcade') return this.arcade.close()
    if (ui === 'dances' && !this.k)
      return this.show(
        'dances',
        'Bailes',
        '<div class="stack">' +
          Object.entries(dances)
            .map(([k, name]) => btn('dance', name, '', 'data-k="' + k + '"'))
            .join('') +
          btn('dance', 'Parar', '', 'data-k="stop"') +
          '<small>El baile dura 10 segundos. Camina para parar.</small></div>',
      )
    if (ui === 'dance') {
      this.modal.close()
      if (k !== 'stop' && this.w.mode !== 'third') this.w.camera('third')
      return this.send('emote', { style: k })
    }
    if (ui === 'pad') return this.pad.open()
    if (ui === 'close') return this.modal.close()
    if (ui === 'logout') return this.send('logout')
    if (ui === 'act') {
      if (op === 'spin') return this.w.onSpin()
      return this.game(op, op === 'raise' ? { n: Number($('#raise').value) } : {})
    }
    if (ui === 'chip') {
      this.n = +n
      if (this.k === 'blackjack') this.game('bet', { n: this.n })
      this.controls()
      return
    }
    if (ui === 'line') {
      this.lines = +n
      this.controls()
      return
    }
    if (ui === 'seat') return this.send('enter', { key: this.k, seat: n == null ? undefined : +n })
    if (ui === 'leave') return this.send('leave')
    if (ui === 'go') return this.w.go(k, undefined, false)
    if (ui === 'watch') return this.w.go(k, undefined, true)
    if (ui === 'cycle') return this.cycle()
    if (ui === 'admin') return this.send('users')
    if (ui === 'history' || ui === 'audit') {
      this.all = ui === 'audit'
      this.historyId = id
      this.before = null
      return this.fetchHistory()
    }
    if (ui === 'older') {
      this.before = +n
      return this.fetchHistory()
    }
    if (ui === 'edit') return this.edit(id)
    if (ui === 'tableop') {
      const reason = $('#reason').value.trim()
      if (cmd === 'reset' || cmd === 'disable')
        if (!confirm('Se anulará la partida y se devolverán las reservas. ¿Continuar?')) return
      return this.send('admin', { op: 'table', key: k, command: cmd, reason })
    }
    this.open(ui)
  }
  fetchHistory() {
    this.send('history', { all: this.all, id: this.historyId, before: this.before })
  }
  cycle() {
    const m = this.w.available()
    this.w.camera(m[(m.indexOf(this.w.mode) + 1) % m.length])
  }
  cameras() {
    const m = this.w.available()
    $('#cameras').innerHTML =
      `<select aria-label="Cámara">${m.map((k) => `<option value="${k}" ${k === this.w.mode ? 'selected' : ''}>${modes[k]}</option>`).join('')}</select>${btn('cycle', 'C') + (!this.k ? btn('look', 'Mirar · F') : '') + (document.fullscreenEnabled ? btn('full', '⛶', '', 'title="Pantalla completa" aria-label="Pantalla completa"') : '') + btn('chat', 'Chat') + btn('prefs', '⚙')}`
    $('#cameras select').onchange = (e) => {
      this.w.camera(e.target.value)
    }
  }
  update(s) {
    const first = !this.s
    this.s = s
    this.w.set(s)
    this.arcade.sync(s)
    if (first) {
      $('#login').hidden = true
      for (const k of ['header', 'footer', '#cameras', '#hint', '#info']) $(k).hidden = false
      this.w.resize()
      this.cameras()
    }
    $('#invite b').textContent = s.room.code
    $('#manage').hidden = s.profile.role !== 'admin'
    $('#profile').textContent = s.profile.name
    $('#people').textContent =
      '●  ' + s.players.filter((v) => v.online).length + (innerWidth < 660 ? '' : ' en línea')
    html(
      $('#money'),
      `<div><small>Saldo</small><b>${fmt(s.profile.chips)}</b></div><div><small>Apuesta</small><b>${fmt(s.profile.held)}</b></div>`,
    )
    if (this.n < s.settings.min || this.n > s.settings.max)
      this.n = DENOMS.find((n) => n >= s.settings.min && n <= s.settings.max)
    this.controls()
    this.hint()
    if (this.panel === 'chat') this.chat()
    if (this.panel === 'people') this.open('people')
  }
  hint() {
    const k = this.k,
      spot = this.w.spot
    if (!this.s) return
    let msg =
      this.w.mode === 'free'
        ? 'WASD · Espacio para subir · Mayús para bajar'
        : this.w.dest
          ? 'Caminando hacia ' + zoneName(this.w.dest.k) + ' · WASD para cancelar'
          : 'WASD para caminar · F para mirar · C cambia la vista'
    if (!k) {
      const near = nearby(this.me.x, this.me.z)
      if (near) msg = 'E para jugar · ' + zoneName(near) + '   /   V para observar'
    } else if (this.me.seat < 0) msg = 'Espectador · Elige un asiento disponible para jugar'
    else if (k === 'roulette') {
      msg = spot
        ? stakeLabel(spot) +
          '  ·  ' +
          (spot.m - 1) +
          ' a 1  ·  Tu apuesta ' +
          fmt(
            this.t.bets
              .filter((b) => b.id === this.me.id && b.spot === spot.key)
              .reduce((a, b) => a + b.n, 0),
          )
        : 'Clic para apostar · Líneas y cruces para combinar · Clic derecho para quitar'
    } else if (k.startsWith('slot'))
      msg = 'Botones 1, 3 o 5 líneas · Rojo para girar · Jackpot ' + fmt(this.s.settings.jackpot)
    else
      msg =
        this.t.hands
          .map(
            (h) => h.name + ' ' + (h.fold ? '×' : fmt(h.total ?? h.bet)) + (h.id === this.t.turn ? ' ◀' : ''),
          )
          .join('   ·   ') || 'Puedes observar la mesa sin apostar'
    if (navigator.maxTouchPoints || innerWidth < 750) {
      if (!k)
        msg = this.w.dest ? 'Caminando hacia ' + zoneName(this.w.dest.k) : 'Usa el joystick o toca una mesa'
      if (k === 'roulette' && !spot && this.me.seat >= 0)
        msg = 'Toca para apostar · Mantén pulsado para quitar'
      if (this.w.mode === 'free') msg = 'Arrastra para mirar · Usa las flechas de altura'
    }
    $('#hint').textContent =
      document.pointerLockElement || this.w.loose
        ? 'Mueve el ratón para mirar · Esc para liberar · E para jugar'
        : msg
  }
  chips() {
    return (
      '<div class="chips">' +
      DENOMS.map((n, i) =>
        btn(
          'chip',
          fmt(n),
          'chip ' + (n === this.n ? 'selected' : ''),
          `style="--c:${chipColors[i]};--edge:${i ? '#ffebc5' : '#453728'};${i ? '' : 'color:#302815'}" data-n="${n}" aria-label="Ficha de ${n}"`,
        ),
      ).join('') +
      '</div>'
    )
  }
  controls() {
    const s = this.s,
      t = this.t,
      k = this.k,
      id = this.me.id,
      held = s.profile.held
    let b = ''
    if (!k) {
      b =
        btn('arcade', 'Arcade', 'arcade-entry') +
        btn('dances', 'Bailes') +
        `<small class="extra">Ir a</small>` +
        Object.entries(games)
          .map(([k, g]) =>
            btn(
              'go',
              g.name +
                '  ·  ' +
                s.players.filter((v) => v.table === k && v.seat >= 0).length +
                '/' +
                s.caps[k],
              '',
              `data-k="${k}" ${s.settings.games[k] ? '' : 'disabled'}`,
            ),
          )
          .join('')
      b += btn('zones', 'Observar')
    } else {
      if (this.me.seat < 0) {
        b = Array.from({ length: s.caps[k] }, (_, i) =>
          btn(
            'seat',
            'Asiento ' + (i + 1),
            '',
            `data-n="${i}" ${s.players.some((v) => v.table === k && v.seat === i) ? 'disabled' : ''}`,
          ),
        ).join('')
      } else if (t.paused) b = 'Mesa en pausa'
      else if (k === 'roulette') {
        const closed = !['open', 'last'].includes(t.phase)
        b =
          this.chips() +
          act('undo', 'Deshacer', '', !held || closed) +
          act('redo', 'Rehacer', '', !s.canRedo || closed) +
          act('clear', 'Limpiar', '', !held || closed) +
          act('repeat', 'Repetir apuesta', 'primary', !s.canRepeat || closed) +
          btn('pad', 'Tapete +', 'pad-trigger')
      } else if (k === 'blackjack') {
        if (t.phase === 'open') b = this.chips() + act('clear', 'Retirar fichas', '', !held)
        else if (t.turn === id) {
          const h = t.hands[t.index],
            can = h.cards.length === 2 && held + h.bet <= s.settings.max && s.profile.chips >= h.bet
          b =
            act('hit', 'Pedir carta', 'primary') +
            act('stand', 'Plantarse') +
            act('double', 'Doblar', '', !can) +
            act('split', 'Dividir', '', !can || h.split || h.cards[0] % 13 !== h.cards[1] % 13)
        } else b = 'Espera al crupier'
      } else if (k === 'poker') {
        if (['waiting', 'countdown', 'paid'].includes(t.phase))
          b =
            act('ready', t.ready.includes(id) ? 'Dejar de jugar' : 'Estoy listo', 'primary') +
            `<small>${t.ready.length} listos · Ciegas ${Math.max(10, s.settings.min)} / ${Math.max(20, s.settings.min * 2)}</small>`
        else if (t.turn === id) {
          const h = t.hands.find((h) => h.id === id),
            due = t.price - h.bet,
            limit = h.bet + h.left,
            min = t.price + t.raise
          const raise =
            (!h.acted || due >= t.raise) && t.hands.some((v) => v.id !== id && !v.fold && v.left > 0)
          b =
            act('fold', 'Retirarse', 'danger') +
            (due
              ? act('call', 'Igualar ' + fmt(Math.min(h.left, due)), 'primary')
              : act('check', 'Pasar', 'primary'))
          if (raise && limit >= min)
            b +=
              `<input type="number" aria-label="Subir hasta" id="raise" min="${min}" max="${limit}" value="${min}">` +
              act('raise', t.price ? 'Subir a' : 'Apostar')
          if (raise || limit <= t.price) b += act('allin', 'All-in · ' + fmt(h.left))
        } else b = 'Espera tu turno'
      } else {
        b =
          this.chips() +
          [1, 3, 5]
            .map((n) =>
              btn(
                'line',
                n + (n === 1 ? ' línea' : ' líneas'),
                this.lines === n ? 'selected' : '',
                `data-n="${n}"`,
              ),
            )
            .join('') +
          act('spin', 'Girar · ' + fmt(this.lines * this.n), 'primary', t.phase === 'spin')
      }
      b += btn('help', 'Reglas') + btn('leave', 'Salir')
    }
    html($('footer'), b)
    this.pad?.update()
  }
  info(time) {
    const t = this.t,
      k = this.k,
      s = this.s
    if (!t) {
      html(
        $('#info'),
        `<small class="kicker">${s.room.visible ? 'Sala pública' : 'Sala privada'}</small><h3>${esc(s.room.title)}</h3><span class="extra">Elige una mesa o explora el salón</span>`,
      )
      return
    }
    const at = t.paused || time
    const sec = t.end > t.start ? Math.ceil(Math.max(0, t.end - at) / 1000) : 0
    let msg = t.paused
      ? 'En pausa'
      : t.turn
        ? t.turn === this.me.id
          ? 'Tu turno'
          : 'Turno de ' + t.hands.find((h) => h.id === t.turn)?.name
        : phases[t.phase]
    let body = ''
    if (k === 'roulette') {
      if (['paid', 'result'].includes(t.phase)) {
        const mine = t.bets.filter((v) => v.id === this.me.id)
        const wins = mine.filter((v) => multiplier(v.spot, t.result))
        const types = [...new Set(wins.map((v) => stakeLabel(spots.get(v.spot))))]
        body = `<br><b>${t.result} ${tone(t.result)}</b> · ${wins.length} aciertos · ${mine.length - wins.length} fallos`
        if (types.length) body += '<br>Premiadas · ' + types.join(' · ')
      }
      body +=
        '<div class="numbers">' +
        t.history
          .slice(0, 10)
          .map((n) => `<span style="background:${color(n)}">${n}</span>`)
          .join('') +
        '</div>'
    } else if (k === 'blackjack') {
      body = t.dealer.length
        ? '<br>Crupier · ' + bjValue(t.dealer).sum
        : '<br>' + (this.me.seat < 0 ? 'Observando la mesa' : 'Pulsa una ficha para apostar')
      t.hands.forEach((h, i) => {
        body +=
          '<br>' +
          (t.turn && t.index === i ? '▶ ' : '') +
          h.name +
          ' · ' +
          (h.cards.length ? bjValue(h.cards).sum + ' · ' : '') +
          (h.payout !== undefined ? signed(h.payout - h.bet) : fmt(h.bet) + ' fichas')
      })
    } else if (k === 'poker') {
      body =
        '<br><b>' +
        (t.phase === 'paid'
          ? t.hands.filter((h) => !h.fold).length > 1
            ? 'Showdown'
            : 'Sin oposición'
          : t.street || 'Mesa abierta') +
        '</b> · Bote ' +
        fmt(t.pot)
      const mine = t.hands.find((h) => h.id === this.me.id)
      if (mine)
        body +=
          '<br>' +
          mine.cards.map(cardName).join('  ') +
          (t.phase === 'paid' ? '' : ' · Stack ' + fmt(mine.left))
      if (t.board.length) body += '<br>Comunes · ' + t.board.map(cardName).join(' ')
      if (t.phase === 'paid') {
        const winners = t.hands.filter((h) => t.winners.includes(h.name))
        body +=
          '<br>' + winners.map((h) => 'Gana ' + h.name + ' · ' + h.label + ' · ' + fmt(h.payout)).join('<br>')
        if (mine && !winners.includes(mine)) body += '<br>Tu mano · ' + (mine.label || 'Retirada')
      }
      if (t.hands.length)
        body +=
          '<br><small>' +
          t.hands
            .map(
              (h, i) =>
                h.name +
                (i === t.button ? ' Ⓓ' : '') +
                (h.id === t.sb ? ' SB' : '') +
                (h.id === t.bb ? ' BB' : '') +
                ' ' +
                (h.last || ''),
            )
            .join(' · ') +
          '</small>'
    } else if (t.phase === 'paid')
      body =
        '<br>Pago ' +
        fmt(t.win) +
        ' · ' +
        (t.wins.length ? 'Línea ' + t.wins.map((v) => v.line).join(', ') : 'Sin premio')
    html(
      $('#info'),
      `<small class="kicker">${games[k].name} · ${s.settings.min} – ${fmt(s.settings.max)}</small><h3>${msg} ${sec ? ' · ' + sec + ' s' : ''}</h3>${body.replace(/^<br>/, '')}`,
    )
  }
  show(panel, title, content, wide = false) {
    this.w.releaseLook()
    this.panel = panel
    this.w.locked = true
    this.w.keys.clear()
    this.w.dest = null
    this.modal.className = wide ? 'wide' : ''
    this.modal.innerHTML = `<div class="top line"><h2>${title}</h2>${btn('close', '✕')}</div>${content}<div id="err"></div>`
    if (!this.modal.open) this.modal.showModal()
    this.modal.scrollTop = 0
  }
  chat() {
    const el = $('#log')
    if (!el) return
    const messages = this.s.chat
      .map((m) => `<p><b class="gold">${esc(m.name)}</b> · ${esc(m.text)}</p>`)
      .join('')
    if (el._html !== messages) {
      html(el, messages)
      el.scrollTop = el.scrollHeight
    }
  }
  open(panel) {
    const p = this.s.profile
    if (panel === 'invite') {
      const r = this.s.room
      this.show(
        'invite',
        'Invitar a la sala',
        `<div class="stack"><p>${esc(r.title)} · ${r.visible ? 'Pública' : 'Privada'}</p><strong class="roomcode">${r.code}</strong>
      <input id="invite-link" readonly aria-label="Enlace de invitación" value="${esc(invitation(r.code))}">
      <div class="row">${btn('copy', 'Copiar enlace', 'primary')}${navigator.share ? btn('share', 'Compartir') : ''}</div>
      <small>Cualquier persona que tenga este código puede entrar. Tu permiso de administrador se guarda solo en tu navegador si eres el creador.</small></div>`,
      )
    }
    if (panel === 'chat') {
      this.show(
        panel,
        'Chat del salón',
        '<div id="log"></div><form id="message"><input name="text" required maxlength="200" placeholder="Escribe aquí…"><button class="primary">Enviar</button></form>',
      )
      this.chat()
      $('#message input').focus()
    }
    if (panel === 'menu')
      this.show(
        panel,
        'Menú',
        '<div class="stack">' +
          (!this.k ? btn('arcade', 'Arcade', 'arcade-entry') + btn('dances', 'Bailes') : '') +
          btn('invite', 'Invitar a la sala') +
          btn('profile', 'Perfil e inventario') +
          btn('history', 'Movimientos') +
          btn('prefs', 'Ajustes') +
          btn('people', 'Jugadores') +
          (p.role === 'admin' ? btn('admin', 'Administrar') : '') +
          btn('logout', 'Salir de la sala', 'danger') +
          '</div>',
      )
    if (panel === 'people')
      this.show(
        panel,
        'Jugadores',
        this.s.players
          .map(
            (v) =>
              `<div class="line"><strong>${v.name}</strong>${zoneName(v.table)} · ${v.online ? 'En línea' : 'Reconectando'}</div>`,
          )
          .join(''),
      )
    if (panel === 'zones')
      this.show(
        panel,
        'Observar mesa',
        '<div class="stack">' +
          Object.entries(games)
            .filter(([k]) => this.s.settings.games[k])
            .map(([k, g]) => btn('watch', g.name, '', `data-k="${k}"`))
            .join('') +
          '</div>',
      )
    if (panel === 'zones')
      this.modal
        .querySelectorAll('button')
        .forEach((b) => b.addEventListener('click', () => this.modal.close()))
    if (panel === 'profile')
      this.show(
        panel,
        'Perfil · ' + p.name,
        `<div class="stack"><p>${p.role === 'admin' ? 'Administrador' : 'Jugador'} · ${fmt(p.chips)} fichas · ${fmt(p.held)} en juego</p>
  <h3>Fichas disponibles</h3>${this.chips().replaceAll('data-ui="chip"', 'disabled')}
  ${btn('history', 'Historial de apuestas y saldo')}
  ${btn('logout', 'Salir de la sala', 'danger')}</div>`,
      )
    if (panel === 'prefs')
      this.show(
        panel,
        'Ajustes',
        `<form id="prefs"><label>Resolución de renderizado<select name="quality">${[
          [0.6, 'Rendimiento'],
          [0.93, 'Equilibrada'],
          [1.3, 'Alta'],
        ]
          .map(
            ([n, name]) => `<option value="${n}" ${options.quality === n ? 'selected' : ''}>${name}</option>`,
          )
          .join('')}</select></label>
   <label>Movimiento<select name="keys">${['WASD', 'ZQSD'].map((v) => `<option ${v === options.keys ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
   ${field('Sensibilidad del ratón', 'sense', options.sense, 'range', 'min=".25" max="3" step=".05"')}
   <div class="row"><label>Invertir Y<input type="checkbox" name="invert" ${options.invert ? 'checked' : ''}></label><label>Mando · sticks<input type="checkbox" name="pad" ${options.pad ? 'checked' : ''}></label></div>
   ${field('Voz de los crupieres', 'voice', audio.voice, 'range') + field('Música', 'music', audio.music, 'range') + field('Efectos', 'fx', audio.fx, 'range')}
   <label>Silenciar<input type="checkbox" name="mute" ${audio.mute ? 'checked' : ''}></label>
   <small>Arrastra para mirar y usa la rueda para acercarte. Pulsa C para cambiar de vista. En cámara libre, sube con Espacio y baja con Mayús.</small><button class="primary">Aplicar</button></form>`,
      )
    if (panel === 'help') {
      const content = {
        roulette:
          'Pulsa una ficha y después el tapete. Pleno 35 a 1. Línea entre dos números 17 a 1. Cruce entre cuatro 8 a 1. Borde de la fila inferior para calle o seisena, 11 o 5 a 1. Docenas y columnas 2 a 1. Resto 1 a 1. El cero solo paga combinaciones que lo incluyen. Clic derecho quita una ficha propia. Rehacer recupera la última retirada. Repetir suma la última ronda apostada.',
        blackjack:
          'Pulsa fichas antes de que termine el contador. Clic en tu pila para sumar otra. Clic derecho para recuperarla entera antes del reparto. Pide cartas hasta 21 o plántate. Con dos cartas puedes doblar y recibir una más, o separar una pareja del mismo rango una vez. Los ases divididos reciben una carta. Blackjack natural paga 3 a 2 redondeado hacia abajo. Si se agota el tiempo te plantas.',
        poker:
          'Selecciona Estoy listo. Juegas las siguientes manos hasta desmarcarlo. El máximo de la sala limita tu stack en cada mano. Las subidas indican el total de la calle. Combina tus dos cartas y las cinco comunes. Sin respuesta pasas si puedes, o te retiras. SB y BB son las ciegas.',
      }
      this.show(
        panel,
        'Reglas · ' + games[this.k].name,
        `<p>${content[this.k] || 'Cada línea cuesta una ficha del valor elegido. Línea central, superior, inferior y dos diagonales. Una pareja devuelve la apuesta de línea. Tres sietes en la línea central pagan el jackpot fijo de ' + fmt(this.s.settings.jackpot) + ' fichas.'}</p>` +
          (this.k.startsWith('slot')
            ? symbols
                .map((v, i) => `<div class="line"><strong>${v} ${v} ${v}</strong>×${pay[i]}</div>`)
                .join('')
            : ''),
      )
    }
  }
  history(rows) {
    this.show(
      'history',
      this.all ? 'Auditoría de la sala' : 'Mis movimientos',
      `<table><thead><tr><th>Fecha local</th><th>Usuario · Autor</th><th>Operación</th><th>Importe</th><th>Saldo</th><th>Detalle</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${new Date(r.stamp).toLocaleString('es-ES')}</td><td>${esc(r.name)} · ${esc(r.actor)}</td><td>${esc(r.kind)} ${r.zone ? zoneName(r.zone) : ''}</td><td>${signed(r.amount)}</td><td>${fmt(r.balance)}</td><td>${esc(r.reason)}</td></tr>`).join('')}</tbody></table>${rows.length === 40 ? btn('older', 'Anteriores', '', `data-n="${rows.at(-1).seq}"`) : ''}${this.all ? btn('admin', 'Volver al panel') : ''}`,
      true,
    )
  }
  admin(list) {
    this.list = list
    const cfg = this.s.settings
    this.show(
      'admin',
      'Administrar · ' + esc(this.s.room.title),
      `<div class="stack"><div class="row">${btn('audit', 'Auditoría') + btn('admin', 'Actualizar')}</div>
  <details open><summary>Jugadores · ${list.length}</summary>${list.map((p) => `<div class="line"><strong>${p.name} ${p.role === 'admin' ? '♛' : ''}</strong><small>${p.blocked ? 'Bloqueado' : this.s.players.some((v) => v.id === p.id && v.online) ? 'En línea' : 'Desconectado'}</small>${fmt(p.chips)} fichas ${btn('edit', 'Gestionar', '', `data-id="${p.id}"`)}</div>`).join('')}</details>
  <details><summary>Límites y saldo inicial</summary>${this.form('settings', ['min', 'max', 'starting', 'jackpot'].map((k, i) => field(['Mínimo', 'Máximo', 'Saldo inicial', 'Jackpot'][i], k, cfg[k], 'number')).join(''), 'Aplicar')}</details>
  <h3>Mesas</h3><input id="reason" placeholder="Motivo obligatorio para la operación de mesa" maxlength="180">
  ${Object.entries(games)
    .map(
      ([k, g]) =>
        `<div class="line"><strong>${g.name}</strong>${(cfg.games[k] ? [this.s.tables[k].paused ? ['resume', 'Reanudar'] : ['pause', 'Pausar'], ['reset', 'Reiniciar'], ['disable', 'Cerrar']] : [['enable', 'Abrir']]).map(([cmd, label]) => btn('tableop', label, '', `data-k="${k}" data-cmd="${cmd}"`)).join('')}</div>`,
    )
    .join('')}<h3>Arcade</h3>${Object.entries(arcadeGames)
    .map(
      ([key, name]) =>
        `<div class="line"><strong>${name}</strong>${(cfg.games[key]
          ? [
              ['reset', 'Reiniciar'],
              ['disable', 'Cerrar'],
            ]
          : [['enable', 'Abrir']]
        )
          .map(([cmd, label]) => btn('tableop', label, '', `data-k="${key}" data-cmd="${cmd}"`))
          .join('')}</div>`,
    )
    .join('')}${btn('closeRoom', 'Cerrar sala para todos', 'danger')}</div>`,
      true,
    )
  }
  form(op, fields, caption, id = '') {
    return `<form data-op="${op}"><input type="hidden" name="id" value="${id}"><div class="row">${fields}${field('Motivo', 'reason', '', 'text', 'minlength=3 maxlength=180')}</div><button class="${op === 'delete' ? 'danger' : 'primary'}">${caption}</button></form>`
  }
  edit(id) {
    const p = this.list.find((u) => u.id === id)
    const sub = (title, op, fields = '') =>
      `<details><summary>${title}</summary>${this.form(op, fields, title, id)}</details>`
    this.show(
      'edit',
      p.name + ' · ' + fmt(p.chips),
      `<div class="stack">${this.form('balance', field('Ajuste (+ o −)', 'amount', '', 'number'), 'Aplicar al saldo', id)}
  ${btn('audit', 'Historial de jugador', '', `data-id="${id}"`)}
  ${sub('Cambiar nombre', 'rename', field('Nuevo apodo', 'name'))}
  ${p.role === 'admin' ? '' : sub(p.blocked ? 'Desbloquear' : 'Bloquear', p.blocked ? 'unblock' : 'block') + sub('Eliminar perfil', 'delete')}
  ${btn('admin', 'Volver al panel')}</div>`,
    )
  }
}
