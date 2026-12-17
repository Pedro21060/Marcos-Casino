import { randomInt } from 'node:crypto'
import { DENOMS, prize } from '../public/js/rules.js'
import { phase, debit, check, safeBet, settle, addHistory } from './economy.js'
export function make() {
  return { phase: 'idle', reels: [0, 1, 2], history: [], round: 0 }
}
export function act(r, u, a, now) {
  const t = r.tables[u.table]
  check(a.type === 'spin' && t.phase !== 'spin' && DENOMS.includes(a.n) && [1, 3, 5].includes(a.lines))
  const cost = a.n * a.lines
  safeBet(u, cost)
  debit(u, cost)
  Object.assign(t, {
    id: u.id,
    stake: a.n,
    lines: a.lines,
    cost,
    round: t.round + 1,
    win: null,
    wins: [],
    jackpot: r.settings.jackpot,
    from: t.reels,
    reels: Array.from({ length: 3 }, () => randomInt(12)),
  })
  phase(t, 'spin', 3100, now)
}
export function tick(r, now, k) {
  const t = r.tables[k]
  if (t.phase !== 'spin' || t.end > now) return false
  const p = prize(t.reels, t.lines, t.stake, t.jackpot)
  t.win = p.amount
  t.wins = p.wins
  settle(r.players.get(t.id), t.cost, t.win, 'slots', now)
  addHistory(t, t.win)
  phase(t, 'paid', 0, now)
  return true
}
