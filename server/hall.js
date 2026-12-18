import { Arcade } from './arcade.js'
import { arcadeGames, dances } from '../public/js/odds.js'
import { check, release, inTable } from './economy.js'
import { games, dist } from '../public/js/rules.js'
import { config } from './settings.js'
import * as roulette from './roulette.js'
import * as blackjack from './blackjack.js'
import * as poker from './poker.js'
import * as slots from './slots.js'
export const engines = { roulette, blackjack, poker, slot1: slots, slot2: slots }
export function send(ws, data) {
  if (ws?.readyState === 1 && ws.bufferedAmount < 2e6) ws.send(JSON.stringify(data))
}
export const busy = (u) =>
  !!u.profile.held ||
  (u.table === 'poker' &&
    ['play', 'reveal'].includes(u.room.tables.poker.phase) &&
    u.room.tables.poker.hands.some((h) => h.id === u.id))
export class Hall {
  constructor(bank, dealers = {}) {
    // Un controlador puede decidir cuándo avanzar una mesa. El motor conserva cartas y pagos.
    this.dealers = dealers
    this.bank = bank
    this.settings = bank.settings
    this.players = new Map()
    this.chat = []
    this.tables = {}
    this.caps = {}
    this.arcade = new Arcade(this)
    for (const [k, e] of Object.entries(engines)) {
      this.tables[k] = e.make()
      this.caps[k] = k === 'blackjack' ? config.blackjackSeats : games[k].cap
    }
  }
  attach(p, ws) {
    let u = this.players.get(p.id)
    if (!u) {
      check(this.players.size < (this.info?.capacity ?? config.capacity), 'Salón completo')
      u = {
        id: p.id,
        profile: p,
        x: Math.random() * 1.8 - 0.9,
        z: 3.3,
        yaw: 0,
        dx: 0,
        dz: 0,
        room: this,
        table: null,
        seat: -1,
      }
      u.record = (amount, detail, kind) =>
        this.bank.record(p, amount, detail, kind, u.table || u.arcade || null)
      this.players.set(u.id, u)
    }
    u.ws?.close(4001)
    u.ws = ws
    u.last = Date.now()
    return u
  }
  leave(u) {
    check(!busy(u), 'Termina la mano o retira tu apuesta antes de salir')
    const t = this.tables.poker
    t.ready = t.ready.filter((id) => id !== u.id)
    u.table = null
    u.seat = -1
    u.dx = u.dz = 0
  }
  reset(k, actor, why) {
    if (k === 'roulette') for (const v of this.players.values()) v.redo = []
    for (const u of this.players.values())
      if (u.table === k) {
        if (u.profile.held) release(u, u.profile.held, 'Reinicio por ' + actor + ' · ' + why)
        this.leave(u)
      }
    this.tables[k] = engines[k].make()
  }
  control(k, op, actor, why, now) {
    if (typeof k === 'string' && Object.hasOwn(arcadeGames, k)) return this.arcade.control(k, op, actor, why)
    check(typeof k === 'string' && Object.hasOwn(engines, k))
    const t = this.tables[k]
    if (op === 'reset' || op === 'disable') {
      // Anular la ronda antes de liberar las reservas pendientes.
      t.phase = 'void'
      this.reset(k, actor, why)
      if (op === 'disable') this.settings.games[k] = false
    } else if (op === 'enable') this.settings.games[k] = true
    else if (op === 'pause') {
      check(this.settings.games[k] && !t.paused)
      t.paused = now
    } else if (op === 'resume') {
      check(t.paused)
      const gap = now - t.paused
      for (const a of ['start', 'end', 'gesture', 'dealAt']) if (t[a]) t[a] += gap
      for (const b of t.bets || []) b.at += gap
      delete t.paused
    } else check(false)
    this.bank.save()
  }
  action(u, a, now) {
    if (a.type === 'arcade') return this.arcade.act(u, a, now)
    if (a.type === 'emote') {
      check(!u.table && !u.arcade, 'Levántate para bailar')
      check(a.style === 'stop' || (typeof a.style === 'string' && Object.hasOwn(dances, a.style)))
      check(a.style === 'stop' || !u.emote || now - u.emote.at > 400, 'Espera un instante')
      u.dx = u.dz = 0
      u.emote = a.style === 'stop' ? null : { style: a.style, at: now }
      return
    }
    if (a.type === 'move') {
      if (u.arcade) return
      check(!u.table && [a.x, a.z, a.yaw].every(Number.isFinite))
      const len = Math.max(1, Math.hypot(a.x, a.z))
      if (a.x || a.z) u.emote = null
      u.dx = a.x / len
      u.dz = a.z / len
      this.rotated = true
      u.yaw = a.yaw % (2 * Math.PI)
      u.last = now
      return
    }
    if (a.type === 'chat') {
      check(
        typeof a.text === 'string' && a.text.trim() && now - (u.chatAt || 0) > 750,
        'Mensaje vacío o demasiado rápido',
      )
      u.chatAt = now
      this.chat.push({ name: u.profile.name, text: a.text.trim().slice(0, 200), at: now })
      this.chat = this.chat.slice(-35)
      return
    }
    check(!u.arcade, 'Sal de Arcade primero')
    if (a.type === 'leave') return this.leave(u)
    const k = a.key
    check(typeof k === 'string' && Object.hasOwn(engines, k) && this.settings.games[k], 'Mesa cerrada')
    const t = this.tables[k]
    if (a.type === 'enter') {
      check(!u.table || (u.table === k && u.seat < 0), 'Ya estás sentado')
      check(dist(u.x, u.z, games[k]) < 2.1, 'Acércate más a la mesa')
      const taken = inTable(this, k).map((v) => v.seat)
      const free = Array.from({ length: this.caps[k] }, (_, i) => i).filter((i) => !taken.includes(i))
      const preferred = {
        roulette: [4, 3, 5, 2, 1, 0, 6, 7],
        poker: [2, 3, 1, 4, 0, 5],
        blackjack: [2, 1, 3, 0, 4],
      }[k]
      const seat = a.watch ? -1 : (a.seat ?? preferred?.find((i) => free.includes(i)) ?? free[0] ?? -1)
      check(seat === -1 || free.includes(seat), 'Asiento ocupado')
      u.emote = null
      u.table = k
      u.seat = seat
      u.dx = u.dz = 0
      return
    }
    check(a.type === 'game' && u.table === k && u.seat >= 0, 'Toma asiento primero')
    check(!t.paused, 'Mesa en pausa')
    check(typeof a.action?.type === 'string')
    engines[k].act(this, u, a.action, now)
    t.gesture = now
    t.lastAction = a.action.type
    t.actor = u.id
  }
  tick(now, dt) {
    let changed = this.arcade.tick(now),
      moved = false
    for (const [k, e] of Object.entries(engines)) {
      const t = this.tables[k]
      if (!t.paused && this.settings.games[k] && (!t.end || t.end <= now || k === 'poker')) {
        const controller = this.dealers[k]
        if (!controller || controller.advance({ key: k, phase: t.phase, now, deadline: t.end })) {
          if (e.tick(this, now, k)) changed = true
        }
      }
    }
    for (const u of this.players.values()) {
      if (u.emote && now - u.emote.at >= 10000) {
        u.emote = null
        changed = true
      }
      if (!u.ws && now - u.last > 45000 && !busy(u)) {
        this.leave(u)
        this.players.delete(u.id)
        changed = true
        continue
      }
      if (!u.ws || u.table || now - u.last > 450 || !(u.dx || u.dz)) continue
      const legal = (x, z) =>
        Math.abs(x) < 10.3 && Math.abs(z) < 7.1 && Object.values(games).every((g) => dist(x, z, g) > 0.46)
      let x = u.x + dt * 0.0033 * u.dx,
        z = u.z + dt * 0.0033 * u.dz
      if (legal(x, u.z)) u.x = x
      if (legal(u.x, z)) u.z = z
      moved = true
    }
    return { changed, moved }
  }
  broadcast(posOnly = false) {
    const all = [...this.players.values()]
    const players = all.map((v) => ({
      id: v.id,
      name: v.profile.name,
      x: v.x,
      z: v.z,
      yaw: v.yaw,
      table: v.table,
      seat: v.seat,
      online: !!v.ws,
      emote: v.emote,
      held: v.profile.held,
    }))
    for (const u of all)
      if (u.ws) {
        if (posOnly) {
          send(u.ws, { type: 'pos', players })
          continue
        }
        const tables = {}
        for (const [k, e] of Object.entries(engines)) {
          const t = this.tables[k]
          tables[k] = e.view ? e.view(t, u.id) : t
        }
        send(u.ws, {
          type: 'state',
          room: this.info,
          players,
          profile: u.profile,
          tables,
          arcade: this.arcade.view(u),
          settings: this.settings,
          caps: this.caps,
          chat: this.chat,
          notice: u.notice,
          canRedo: !!u.redo?.length,
          canRepeat: !!u.previous?.length,
          busy: busy(u),
          now: Date.now(),
        })
      }
  }
}
