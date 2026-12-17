import { deck } from './cards.js'
import { bjValue, DENOMS } from '../public/js/rules.js'
import { check, phase, settle, addHistory, debit, release, safeBet, inTable } from './economy.js'
import { blackjackRules as rules, turnMs } from './settings.js'
export function make() {
  return {
    phase: 'idle',
    start: 0,
    end: 0,
    hands: [],
    dealer: [],
    shoe: [],
    turn: null,
    history: [],
    rules,
  }
}
export function view(t) {
  const { shoe, ...v } = t
  if (['deal', 'play'].includes(t.phase)) v.dealer = t.dealer.map((c, i) => (i === 1 ? null : c))
  return v
}
const total = (hand) => bjValue(hand).sum
const natural = (hand) => hand.length === 2 && total(hand) === 21
function next(t, now) {
  const h = t.hands.find((h) => !h.done && total(h.cards) < 21)
  if (h && !natural(t.dealer)) {
    t.index = t.hands.indexOf(h)
    t.turn = h.id
    phase(t, 'play', turnMs, now)
  } else {
    t.turn = null
    phase(t, 'dealer', 1000, now)
  }
}
export function act(r, u, a, now) {
  const t = r.tables.blackjack
  let h = t.phase === 'play' ? t.hands[t.index] : t.hands.find((h) => h.id === u.id)
  check(t.end > now, 'Tiempo agotado')
  if (t.phase === 'open') {
    if (a.type === 'clear' && h) {
      release(u, h.bet)
      t.hands = t.hands.filter((x) => x !== h)
      return
    }
    check(a.type === 'bet' && DENOMS.includes(a.n))
    safeBet(u, a.n, h?.bet || 0)
    debit(u, a.n)
    if (!h) {
      h = { id: u.id, name: u.profile.name, bet: 0, cards: [], done: false }
      t.hands.push(h)
    }
    h.bet += a.n
    t.hands.sort((a, b) => r.players.get(a.id).seat - r.players.get(b.id).seat)
    return
  }
  check(t.phase === 'play' && t.turn === u.id && h, 'Espera tu turno')
  if (a.type === 'split') {
    check(
      !h.split &&
        h.cards.length === 2 &&
        h.cards[0] % 13 === h.cards[1] % 13 &&
        u.profile.held + h.bet <= r.settings.max,
      'Necesitas una pareja y saldo para dividir',
    )
    debit(u, h.bet, 'Dividir pareja')
    h.split = true
    h.done = h.cards[0] % 13 === 12
    const twin = { ...h, cards: [h.cards.pop(), t.shoe.pop()] }
    h.cards.push(t.shoe.pop())
    t.hands.splice(t.index + 1, 0, twin)
    next(t, now)
    return
  }
  if (a.type === 'double') {
    check(h.cards.length === 2 && u.profile.held + h.bet <= r.settings.max, 'No puedes doblar esta mano')
    debit(u, h.bet)
    h.bet *= 2
  }
  check(['hit', 'double', 'stand'].includes(a.type))
  if (a.type !== 'stand') h.cards.push(t.shoe.pop())
  h.done = a.type !== 'hit' || total(h.cards) >= 21
  next(t, now)
}
export function tick(r, now) {
  const t = r.tables.blackjack
  if (t.end > now) return false
  if (t.phase === 'idle' || t.phase === 'paid' || (t.phase === 'open' && !t.hands.length)) {
    if (!inTable(r, 'blackjack').length || !r.settings.games.blackjack) {
      if (t.phase === 'idle') return false
      Object.assign(t, make(), { history: t.history })
      return true
    }
    t.hands = []
    t.dealer = []
    phase(t, 'open', 12000, now)
  } else if (t.phase === 'open') {
    t.round = (t.round || 0) + 1
    t.shoe = deck(rules.decks)
    for (let i = 0; i < 2; i++) {
      for (const h of t.hands) h.cards.push(t.shoe.pop())
      t.dealer.push(t.shoe.pop())
    }
    phase(t, 'deal', 3200 + 100 * t.hands.length, now)
  } else if (t.phase === 'deal') next(t, now)
  else if (t.phase === 'play') {
    t.hands[t.index].done = true
    next(t, now)
  } else if (t.phase === 'dealer') {
    const { sum, soft } = bjValue(t.dealer)
    if (
      t.hands.some((h) => total(h.cards) <= 21 && (h.split || !natural(h.cards))) &&
      (sum < 17 || (sum === 17 && soft && rules.hitSoft17))
    ) {
      t.dealer.push(t.shoe.pop())
      phase(t, 'dealer', 950, now)
    } else {
      for (const h of t.hands) {
        const n = total(h.cards),
          bj = !h.split && natural(h.cards)
        const factor =
          n > 21
            ? 0
            : natural(t.dealer)
              ? bj
                ? 1
                : 0
              : bj
                ? 1 + rules.natural
                : sum > 21 || n > sum
                  ? 2
                  : n === sum
                    ? 1
                    : 0
        h.payout = Math.floor(h.bet * factor)
      }
      for (const id of new Set(t.hands.map((h) => h.id))) {
        const mine = t.hands.filter((h) => h.id === id)
        settle(
          r.players.get(id),
          mine.reduce((a, h) => a + h.bet, 0),
          mine.reduce((a, h) => a + h.payout, 0),
          'blackjack',
          now,
        )
      }
      addHistory(t, sum)
      phase(t, 'paid', 5300, now)
    }
  }
  return true
}
