import { simulate } from '../public/js/motion.js'
import { randomInt } from 'node:crypto'
import { spots, multiplier, DENOMS } from '../public/js/rules.js'
import { check, phase, settle, addHistory, debit, release, safeBet, inTable } from './economy.js'
export function make() {
  return { phase: 'idle', serial: 0, start: 0, end: 0, bets: [], result: null, history: [], round: 0 }
}
export function act(r, u, a, now) {
  const t = r.tables.roulette
  check(['open', 'last'].includes(t.phase) && now < t.end, 'Apuestas cerradas')

  const own = t.bets.filter((b) => b.id === u.id)
  if (['undo', 'remove', 'clear'].includes(a.type)) {
    const selected =
      a.type === 'clear'
        ? own
        : own.filter((b) => a.type === 'undo' || (b.spot === a.spot && (!a.uid || a.uid === b.uid))).slice(-1)
    check(selected.length, 'No hay una ficha tuya ahí')
    t.bets = t.bets.filter((b) => !selected.includes(b))
    ;(u.redo ??= []).push(selected)
    release(
      u,
      selected.reduce((sum, b) => sum + b.n, 0),
      'Retirada · ' + selected.map((b) => b.spot).join(', '),
    )
    return
  }
  check(['bet', 'redo', 'repeat'].includes(a.type))
  const list =
    a.type === 'repeat' ? u.previous : a.type === 'redo' ? u.redo?.at(-1) : [{ spot: a.spot, n: a.n }]
  check(list?.length, 'Sin apuesta anterior')
  check(own.length + list.length <= 120, 'Máximo 120 fichas')
  let sum = 0
  for (const b of list) {
    check(spots.has(b.spot) && DENOMS.includes(b.n), 'Casilla o ficha no válida')
    safeBet(u, b.n, u.profile.held + sum)
    sum += b.n
  }
  debit(u, sum, 'Apuesta · ' + list.map((b) => b.spot + '×' + b.n).join(', '))
  for (const b of list) t.bets.push({ id: u.id, spot: b.spot, n: b.n, at: now, uid: ++t.serial })
  if (a.type === 'redo') u.redo.pop()
  else u.redo = []
}
export function tick(r, now) {
  const t = r.tables.roulette
  if (t.end > now) return false
  switch (t.phase) {
    case 'paid':
    case 'idle':
      if (!inTable(r, 'roulette').length || !r.settings.games.roulette) {
        if (t.phase === 'idle') return false
        phase(t, 'idle', 0, now)
        t.bets = []
        return true
      }
      t.round++
      for (const u of r.players.values()) u.redo = []
      t.bets = []
      t.result = null
      phase(t, 'open', 15000, now)
      break
    case 'open':
      phase(t, 'last', 5000, now)
      break
    case 'last':
      phase(t, 'closed', 1100, now)
      break
    case 'closed':
      const rand = () => randomInt(2 ** 30) / 2 ** 30
      t.seed = {
        a: t.seed ? simulate(t.seed).frames.at(-1)[0] % (2 * Math.PI) : 0,
        b: rand() * Math.PI * 2,
        w: 5 + rand(),
        v: 13 + rand() * 5,
        f: 0.8 + rand() * 0.1,
      }
      t.result = simulate(t.seed).result
      phase(t, 'spin', 8200, now)
      break
    case 'spin':
      addHistory(t, t.result)
      phase(t, 'result', 2100, now)
      break
    case 'result': {
      const money = new Map()
      for (const b of t.bets) {
        const m = money.get(b.id) || { stake: 0, win: 0 }
        m.stake += b.n
        m.win += b.n * multiplier(b.spot, t.result)
        money.set(b.id, m)
      }
      for (const [id, m] of money) {
        const u = r.players.get(id)
        u.previous = t.bets.filter((b) => b.id === id)
        settle(u, m.stake, m.win, 'roulette', now)
      }
      phase(t, 'paid', 3500, now)
      break
    }
  }
  return true
}
