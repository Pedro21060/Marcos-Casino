import { deck } from './cards.js'
import { turnMs } from './settings.js'
import { check, phase, settle, addHistory, debit, inTable } from './economy.js'
const ranks = [
  'Carta alta',
  'Pareja',
  'Doble pareja',
  'Trío',
  'Escalera',
  'Color',
  'Full',
  'Póquer',
  'Escalera de color',
]
// Orden lexicográfico codificado en base 15. El as bajo solo cuenta en A-2-3-4-5.
function five(cards) {
  const vals = cards.map((c) => (c % 13) + 2).sort((a, b) => b - a)
  const flush = cards.every((c) => Math.floor(c / 13) === Math.floor(cards[0] / 13))
  const unique = [...new Set(vals)]
  const straight =
    unique.length === 5 ? (vals[0] - vals[4] === 4 ? vals[0] : vals.join() === '14,5,4,3,2' ? 5 : 0) : 0
  const count = (v) => vals.filter((x) => x === v).length
  const sorted = unique.sort((a, b) => count(b) - count(a) || b - a)
  const a = count(sorted[0]),
    b = count(sorted[1])
  const rank =
    flush && straight
      ? 8
      : a === 4
        ? 7
        : a === 3 && b === 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : a === 3
                ? 3
                : a === 2 && b === 2
                  ? 2
                  : a === 2
                    ? 1
                    : 0
  let score = rank
  for (let i = 0; i < 5; i++) score = score * 15 + (straight ? (i ? 0 : straight) : sorted[i] || 0)
  return { score, label: ranks[rank] }
}
export function best(cards) {
  let high = { score: -1 }
  for (let i = 0; i < 7; i++)
    for (let j = i + 1; j < 7; j++) {
      const f = five(cards.filter((_, k) => k !== i && k !== j))
      if (f.score > high.score) high = f
    }
  return high
}
export function make() {
  return {
    phase: 'waiting',
    start: 0,
    end: 0,
    turn: null,
    ready: [],
    hands: [],
    board: [],
    shoe: [],
    pot: 0,
    button: -1,
    sb: null,
    bb: null,
    blind: 0,
    price: 0,
    raise: 0,
    history: [],
    street: '',
    round: 0,
    winners: [],
  }
}
export function view(t, id) {
  const { shoe, hands, ...v } = t
  const showdown = t.phase === 'paid' && hands.filter((h) => !h.fold).length > 1
  v.hands = hands.map((h) => ({ ...h, cards: h.id === id || (showdown && !h.fold) ? h.cards : [null, null] }))
  return v
}
function after(t, i, condition) {
  for (let k = 1; k <= t.hands.length; k++) {
    const h = t.hands[(i + k) % t.hands.length]
    if (condition(h)) return h
  }
}
function put(r, t, h, n) {
  check(Number.isSafeInteger(n) && n >= 0 && n <= h.left)
  debit(r.players.get(h.id), n)
  h.left -= n
  h.bet += n
  h.total += n
  t.pot += n
}
const live = (h) => !h.fold
const able = (h) => live(h) && h.left > 0
const waiting = (t, h) => able(h) && (!h.acted || h.bet < t.price)
export function canRaise(t, h) {
  return t.hands.some((v) => v !== h && able(v)) && (!h.acted || t.price - h.bet >= t.raise)
}
// Cada tramo del bote se reparte entre quienes lo cubrieron y siguen en la mano.
export function divide(hands, button) {
  for (const h of hands) h.payout = 0
  const levels = [...new Set(hands.map((h) => h.total))].sort((a, b) => a - b)
  let prev = 0
  for (const l of levels) {
    const paid = hands.filter((h) => h.total >= l)
    const amount = (l - prev) * paid.length
    prev = l
    if (!amount) continue
    let list = paid.filter(live)
    if (!list.length) {
      for (const h of paid) h.payout += amount / paid.length
      continue
    }
    const high = Math.max(...list.map((h) => h.score))
    const pos = (h) => (hands.indexOf(h) - button - 1 + hands.length) % hands.length
    list = list.filter((h) => h.score === high).sort((a, b) => pos(a) - pos(b))
    list.forEach(
      (h, i) => (h.payout += Math.floor(amount / list.length) + (i < amount % list.length ? 1 : 0)),
    )
  }
}
function finish(r, t, now) {
  const active = t.hands.filter(live)
  for (const h of active) {
    const v = active.length === 1 ? { score: 0, label: 'Sin oposición' } : best([...h.cards, ...t.board])
    h.score = v.score
    h.label = v.label
  }
  divide(t.hands, t.button)
  t.winners = active.filter((h) => h.payout > 0 && h.payout >= h.total).map((h) => h.name)
  for (const h of t.hands) settle(r.players.get(h.id), h.total, h.payout, 'poker', now)
  addHistory(t, t.pot)
  t.turn = null
  phase(t, 'paid', 6500, now)
}
function advance(r, t, i, now) {
  const active = t.hands.filter(live),
    actors = active.filter(able)
  if (active.length === 1) return finish(r, t, now)
  const next = after(t, i, (h) => waiting(t, h))
  if (next && (actors.length > 1 || next.bet < t.price)) {
    t.turn = next.id
    phase(t, 'play', turnMs, now)
    return
  }
  t.turn = null
  if (t.board.length === 5) return finish(r, t, now)
  phase(t, 'reveal', 1200, now)
}
function begin(r, t, seats, now) {
  const { min, max } = r.settings
  t.round++
  t.shoe = deck()
  t.board = []
  t.pot = 0
  t.winners = []
  t.street = 'Preflop'
  t.dealAt = now
  t.hands = seats.map((u) => ({
    id: u.id,
    name: u.profile.name,
    seat: u.seat,
    cards: [t.shoe.pop(), t.shoe.pop()],
    left: Math.min(u.profile.chips, max),
    total: 0,
    bet: 0,
    acted: false,
    fold: false,
    last: '',
  }))
  const next = t.hands.find((h) => h.seat > t.lastButton) || t.hands[0]
  t.button = t.hands.indexOf(next)
  t.lastButton = next.seat
  t.blind = Math.min(max, Math.max(20, min * 2))
  const sb = t.hands.length === 2 ? next : after(t, t.button, live)
  const bb = after(t, t.hands.indexOf(sb), live)
  t.sb = sb.id
  t.bb = bb.id
  t.price = t.raise = t.blind
  put(r, t, sb, Math.min(sb.left, Math.floor(t.blind / 2)))
  put(r, t, bb, Math.min(bb.left, t.blind))
  advance(r, t, t.hands.indexOf(bb), now)
}
export function act(r, u, a, now) {
  const t = r.tables.poker
  if (a.type === 'ready') {
    check(['waiting', 'countdown', 'paid'].includes(t.phase), 'Espera a que termine la mano')
    if (t.ready.includes(u.id)) t.ready = t.ready.filter((id) => id !== u.id)
    else {
      check(u.profile.chips > 0, 'Sin saldo')
      t.ready.push(u.id)
    }
    return
  }
  check(t.phase === 'play' && t.turn === u.id && t.end > now, 'Espera tu turno')
  const h = t.hands.find((h) => h.id === u.id),
    due = t.price - h.bet
  if (a.type === 'fold') {
    h.fold = true
    h.last = 'Retirado'
  } else if (a.type === 'check') {
    check(due === 0)
    h.last = 'Pasa'
  } else if (a.type === 'call' || (a.type === 'allin' && h.left <= due)) {
    check(due > 0)
    put(r, t, h, Math.min(h.left, due))
    h.last = 'Iguala'
  } else {
    check((a.type === 'allin' || a.type === 'raise') && canRaise(t, h), 'No se puede volver a subir')
    const n = a.type === 'allin' ? h.bet + h.left : a.n
    check(
      Number.isSafeInteger(n) &&
        n <= h.left + h.bet &&
        n > t.price &&
        (n >= t.price + t.raise || n === h.left + h.bet),
      'Subida no válida',
    )
    put(r, t, h, n - h.bet)
    if (n >= t.price + t.raise) t.raise = n - t.price
    t.price = n
    h.last = 'Sube'
  }
  h.acted = true
  advance(r, t, t.hands.indexOf(h), now)
}
export function tick(r, now) {
  const t = r.tables.poker
  const seats = inTable(r, 'poker')
    .filter((u) => t.ready.includes(u.id) && u.profile.chips > 0 && u.ws)
    .sort((a, b) => a.seat - b.seat)
  if (t.phase === 'paid' && t.end <= now) {
    t.hands = []
    t.board = []
    t.pot = 0
    t.winners = []
    t.street = ''
    t.sb = t.bb = null
    t.ready = seats.map((u) => u.id)
    phase(t, 'waiting', 0, now)
    return true
  }
  if (['waiting', 'countdown'].includes(t.phase)) {
    if (!r.settings.games.poker || seats.length < 2) {
      if (t.phase === 'waiting') return false
      phase(t, 'waiting', 0, now)
      return true
    }
    if (t.phase === 'waiting') {
      phase(t, 'countdown', 5000, now)
      return true
    }
    if (t.end <= now) {
      begin(r, t, seats, now)
      return true
    }
  }
  if (t.end > now) return false
  if (t.phase === 'play') {
    const h = t.hands.find((h) => h.id === t.turn)
    h.fold = h.bet < t.price
    h.acted = true
    h.last = h.fold ? 'Retirado' : 'Pasa'
    advance(r, t, t.hands.indexOf(h), now)
    return true
  }
  if (t.phase === 'reveal') {
    t.shoe.pop()
    for (let i = t.board.length === 0 ? 3 : 1; i > 0; i--) t.board.push(t.shoe.pop())
    t.dealAt = now
    t.street = ['Flop', 'Turn', 'River'][t.board.length - 3]
    for (const h of t.hands) {
      h.bet = 0
      h.acted = false
      if (!h.fold) h.last = ''
    }
    t.price = 0
    t.raise = t.blind
    advance(r, t, t.button, now)
    return true
  }
  return false
}
