import { randomInt, randomUUID } from 'node:crypto'
import { check, debit, release, safeBet } from './economy.js'
import { arcadeGames, buckets, flight, gems, diceOdds, prize, dropTime } from '../public/js/odds.js'

const range = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
function finish(u, payout, detail, now) {
  const r = u.round,
    p = u.profile
  check(r.active && p.held === r.stake && Number.isSafeInteger(payout) && payout >= 0)
  p.held -= r.stake
  p.chips += payout
  Object.assign(r, { active: false, payout, ended: now, net: payout - r.stake })
  u.record(payout, detail + ' · Neto ' + r.net, 'resultado')
}
function collect(u, now) {
  const r = u.round
  finish(
    u,
    prize(r.stake, gems(r.mines, r.open.length)),
    'Minas · ' + r.open.length + ' gemas · ' + r.mines + ' minas',
    now,
  )
}
export class Arcade {
  constructor(h) {
    this.h = h
    this.history = []
  }
  launch(now) {
    this.crash = {
      id: randomUUID(),
      phase: 'wait',
      start: now + 8000,
      players: [],
      limit: Math.max(100, Math.min(10000, Math.floor((97 * 1e9) / randomInt(1, 1e9 + 1)))),
    }
  }
  control(key, op, actor, why) {
    check(['reset', 'disable', 'enable'].includes(op))
    if (op !== 'enable') {
      for (const u of this.h.players.values()) {
        if (u.arcade !== key) continue
        if (u.round?.active) release(u, u.round.stake, 'Anulación por ' + actor + ' · ' + why)
        u.round = null
        u.arcade = null
      }
      if (key === 'crash') {
        this.crash = null
        this.history = []
      }
    }
    if (op !== 'reset') this.h.settings.games[key] = op === 'enable'
    this.h.bank.save()
  }
  act(u, a, now) {
    check(!u.table, 'Deja la mesa para entrar en Arcade')
    const { op, key, n } = a
    if (op === 'close' || op === 'open') {
      check(!u.round?.active, 'Termina la ronda antes de salir')
      if (op === 'close') {
        u.arcade = null
        u.round = null
        return
      }
      check(
        typeof key === 'string' && Object.hasOwn(arcadeGames, key) && this.h.settings.games[key],
        'Juego cerrado',
      )
      u.dx = u.dz = 0
      u.emote = null
      u.round = null
      u.arcade = key
      if (key === 'crash' && !this.crash) this.launch(now)
      return
    }
    check(u.arcade && key === u.arcade && this.h.settings.games[key])
    const c = this.crash
    if (op === 'bet') {
      check(!u.profile.held && !u.round?.active && now >= (u.nextPlay || 0), 'Espera al final de la jugada')
      safeBet(u, n)
      const r = { id: randomUUID(), key, stake: n, at: now, active: true }
      let payout,
        detail,
        delay = 0
      if (key === 'plinko') {
        const { rows, risk, count } = a
        check(range(rows, 8, 16) && range(risk, 0, 2) && [1, 5, 10].includes(count))
        safeBet(u, n * count)
        const odds = buckets(rows, risk)
        const paths = Array.from({ length: count }, () => Array.from({ length: rows }, () => randomInt(2)))
        const wins = paths.map((path) => odds[path.reduce((a, b) => a + b, 0)])
        payout = wins.reduce((total, x) => total + prize(n, x), 0)
        detail = 'Plinko · ' + rows + ' filas · ' + wins.map((x) => x / 100 + '×').join(' / ')
        delay = dropTime(rows, count)
        Object.assign(r, { stake: n * count, paths, risk, rows, count, wins })
      } else if (key === 'dice') {
        const { chance, high } = a
        check(range(chance, 2, 95) && typeof high === 'boolean')
        const roll = randomInt(10000)
        const win = high ? roll >= 10000 - chance * 100 : roll < chance * 100
        payout = win ? prize(n, diceOdds(chance)) : 0
        detail = 'Dados · ' + (roll / 100).toFixed(2) + (high ? ' ≥ ' + (100 - chance) : ' < ' + chance)
        delay = 650
        Object.assign(r, { chance, high, roll })
      } else if (key === 'mines') {
        check(range(a.mines, 1, 24))
        const cells = Array.from({ length: 25 }, (_, i) => i)
        const bombs = Array.from({ length: a.mines }, () => cells.splice(randomInt(cells.length), 1)[0])
        Object.assign(r, { mines: a.mines, open: [], bombs })
      } else {
        check(c.phase === 'wait' && now < c.start && a.id === c.id, 'Espera la próxima cuenta atrás')
        check(!c.players.some((v) => v.id === u.id), 'Ya has apostado')
        r.id = c.id
      }
      debit(u, r.stake, arcadeGames[key] + ' · Apuesta')
      u.round = r
      if (key === 'crash') c.players.push({ id: u.id, name: u.profile.name, n })
      if (payout !== undefined) {
        finish(u, payout, detail, now)
        u.nextPlay = now + delay
      }
      return
    }
    const r = u.round
    check(r?.active && r.id === a.id, 'Esta ronda ya ha terminado')
    if (key === 'mines') {
      if (op === 'take') {
        check(r.open.length, 'Descubre una gema primero')
        return collect(u, now)
      }
      check(op === 'pick' && range(a.cell, 0, 24) && !r.open.includes(a.cell), 'Casilla no disponible')
      if (r.bombs.includes(a.cell)) {
        r.hit = a.cell
        return finish(u, 0, 'Minas · Bomba tras ' + r.open.length + ' gemas', now)
      }
      r.open.push(a.cell)
      if (r.open.length === 25 - r.mines) collect(u, now)
    } else {
      const rate = flight(now - c.start)
      check(
        key === 'crash' && op === 'take' && now >= c.start && c.phase !== 'end' && rate < c.limit,
        'Fuera de tiempo',
      )
      c.players.find((v) => v.id === u.id).rate = rate
      r.rate = rate
      finish(u, prize(r.stake, rate), 'Crash · Retirada a ' + rate / 100 + '×', now)
    }
  }
  tick(now) {
    const viewers = [...this.h.players.values()].filter((u) => u.arcade)
    let changed = false
    for (const u of viewers) {
      if (u.arcade === 'mines' && u.round?.active && !u.ws && now - u.last > 45000) {
        if (u.round.open.length) collect(u, now)
        else release(u, u.round.stake, 'Minas · Sin descubrir casillas')
        u.round = null
        changed = true
      }
    }
    const c = this.crash
    if (!c) return changed
    if (!viewers.some((u) => u.arcade === 'crash')) {
      this.crash = null
      return changed
    }
    if (c.phase === 'end') {
      if (now >= c.end + 3600) {
        this.launch(now)
        return true
      }
    } else if (now >= c.start) {
      if (flight(now - c.start) >= c.limit) {
        c.phase = 'end'
        c.end = now
        this.history = [c.limit, ...this.history].slice(0, 8)
        for (const u of viewers) {
          if (u.arcade === 'crash' && u.round?.active) finish(u, 0, 'Crash · ' + c.limit / 100 + '×', now)
        }
        return true
      }
      if (c.phase === 'wait') {
        c.phase = 'live'
        return true
      }
    }
    return changed
  }
  view(u) {
    if (!u.arcade) return null
    const c = this.crash
    const round = u.round ? { ...u.round } : null
    if (round?.active) delete round.bombs
    const crash =
      u.arcade === 'crash'
        ? {
            id: c.id,
            phase: c.phase,
            start: c.start,
            players: c.players,
            history: this.history,
            limit: c.phase === 'end' ? c.limit : undefined,
          }
        : null
    return { key: u.arcade, round, crash }
  }
}
