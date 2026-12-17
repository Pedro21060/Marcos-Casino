import { bjValue } from './rules.js'

// Límites en segundos, dentro de los silencios de las cuatro grabaciones originales.
export const clips = {}
function track(file, parts) {
  for (const [key, [start, end]] of Object.entries(parts)) clips[key] = { file, start, end }
}
track('Ruleta', {
  bets: [0, 1.35],
  ten: [1.36, 3.75],
  last: [3.8, 7.36],
  closed: [7.4, 10.36],
  rolls: [10.4, 11.86],
  lands: [11.88, 12.95],
  zero: [12.98, 16.85],
  eleven: [16.9, 20.36],
  prize: [20.42, 23.91],
  repeat: [23.98, 27.23],
  options: [27.24, 30.75],
  felt: [30.79, 34.92],
})
track('Blackjack', {
  open: [0, 2.88],
  openShort: [0, 1.27],
  placed: [2.91, 5.28],
  deal: [5.31, 8.43],
  sixteen: [8.46, 10.1],
  choice: [10.14, 12.39],
  natural: [12.42, 15.1],
  stand17: [15.14, 17.34],
  push: [17.37, 19.58],
  bust: [19.61, 22.69],
  pair: [22.7, 25.81],
  clock: [25.85, 29.8],
})
track('Poker', {
  welcome: [0, 4.76],
  hello: [0, 2.31],
  blinds: [4.8, 7.92],
  cards: [7.96, 11.13],
  betting: [11.18, 12.57],
  choices: [11.18, 15.76],
  flop: [15.8, 17.81],
  turn: [17.83, 20.88],
  river: [20.92, 23.06],
  showdown: [23.09, 26.75],
  tie: [26.77, 30.21],
  fold: [30.24, 33.48],
  short: [33.51, 37.64],
})
track('Reacciones', {
  good: [0, 1.14],
  luck: [1.17, 3.25],
  near: [3.29, 5.59],
  applause: [5.61, 7.68],
  exchange: [7.73, 9.87],
  noWins: [9.89, 12.74],
  paid: [12.78, 15.81],
  again: [15.85, 18.12],
})

// Solo cambia la narración si cambia la fase, el turno o una acción de la mesa.
// Un mensaje de chat o el movimiento de otro jugador no repite los diálogos.
export function cues(k, t, old, s) {
  if (!t || t.paused || !['roulette', 'blackjack', 'poker'].includes(k)) return []
  const id = s.profile.id,
    change = t.phase !== old?.phase,
    fresh = t.start !== old?.start
  const left = t.end - s.now,
    mine = t.hands?.find((h) => h.id === id)
  const net = s.notice && s.notice.at === t.start ? s.notice.net : undefined
  const choose = (list) => list[(t.round || 0) % list.length]
  const common = () => (net > 0 ? choose(['good', 'luck', 'applause', 'paid']) : net < 0 ? 'near' : 'again')
  if (k === 'roulette') {
    if (!change) return []
    if (t.phase === 'open') {
      if (left > 14100 && t.round % 3 === 2) return ['felt']
      if (left > 14500 && t.round % 3 === 0) return ['bets', s.canRepeat ? 'repeat' : 'options']
      if (left > 12000) return ['bets']
    }
    if (t.phase === 'last' && left > 3600) return ['last']
    if (t.phase === 'closed') return ['closed']
    if (t.phase === 'result') {
      if (t.result === 0) return ['zero']
      if (t.result === 11) return ['eleven']
    }
    if (t.phase === 'paid' && old) {
      if (!t.bets.length) return []
      if (t.result === 0 || t.result === 11) return [] // dejar terminar el anuncio
      if (!t.bets.some((b) => s.winner(b.spot, t.result))) return ['noWins']
      if (net > 0 && t.round % 2 === 1) return ['prize']
      return [net === undefined ? 'applause' : common()]
    }
  } else if (k === 'blackjack') {
    if (change && t.phase === 'open') return left > 11400 ? ['open'] : left > 1800 ? ['openShort'] : []
    if (t.phase === 'open' && mine && !old?.hands.some((h) => h.id === id) && left > 2700) return ['placed']
    if (change && t.phase === 'deal' && left > 2600) return ['deal']
    if (t.phase === 'play' && t.turn === id && fresh) {
      const h = t.hands[t.index],
        two = h.cards.length === 2,
        canDouble = two && s.profile.held + h.bet <= s.settings.max && s.profile.chips >= h.bet
      if (canDouble && !h.split && h.cards[0] % 13 === h.cards[1] % 13) return ['pair']
      return [...(bjValue(h.cards).sum === 16 ? ['sixteen'] : []), ...(canDouble ? ['choice'] : [])]
    }
    if (change && t.phase === 'paid' && mine && old) {
      const own = t.hands.filter((h) => h.id === id)
      if (!mine.split && mine.cards.length === 2 && bjValue(mine.cards).sum === 21 && net > 0)
        return ['natural']
      if (own.every((h) => bjValue(h.cards).sum > 21)) return ['bust']
      if (own.every((h) => h.payout === h.bet)) return ['push']
      if (bjValue(t.dealer).sum === 17) return ['stand17', ...(net > 0 ? ['good'] : [])]
      return [common()]
    }
  } else {
    if (!old) return [t.phase === 'waiting' ? 'welcome' : 'hello']
    if (change && t.phase === 'countdown' && s.settings.min <= 10) return ['blinds']
    if (change && t.phase === 'paid') {
      const live = t.hands.filter((h) => !h.fold)
      if (live.length === 1) return ['fold', net > 0 ? 'good' : 'exchange']
      if (
        t.winners.length > 1 &&
        live.every((h) => h.total === live[0].total) &&
        live
          .filter((h) => t.winners.includes(h.name))
          .every((h) => h.score === Math.max(...live.map((v) => v.score)))
      )
        return ['tie']
      return ['showdown', net === undefined ? 'applause' : common()]
    }
    if (t.turn === id && fresh && mine && mine.left < t.price - mine.bet) return ['short']
    if (t.street !== old.street) {
      if (t.street === 'Preflop') return mine ? ['cards'] : ['betting']
      if (t.street) return [t.street.toLowerCase()]
    }
    if (t.lastAction === 'fold' && t.gesture !== old.gesture) return ['fold']
    if (t.turn === id && fresh && t.phase === 'play' && mine) {
      if (
        t.price === mine.bet &&
        mine.left >= t.raise &&
        t.hands.some((h) => h !== mine && !h.fold && h.left > 0)
      )
        return ['choices']
      return ['betting']
    }
  }
  return []
}
export function timed(k, t, id) {
  if (k === 'roulette') {
    if (t.phase === 'open') return [[10000, 'ten']]
    if (t.phase === 'spin')
      return [
        [5150, 'rolls'],
        [950, 'lands'],
      ]
  }
  if (k === 'blackjack' && t.phase === 'play' && t.turn === id) return [[5500, 'clock']]
  return []
}
