import { cardName } from '../public/js/rules.js'
export function check(ok, msg = 'Operación no permitida') {
  if (!ok) throw new Error(msg)
}
export const inTable = (r, key) => [...r.players.values()].filter((u) => u.table === key && u.seat >= 0)
export function phase(t, state, ms, now) {
  Object.assign(t, { phase: state, start: now, end: now + ms })
}
export function addHistory(t, n) {
  t.history.unshift(n)
  t.history.length = Math.min(20, t.history.length)
}
export function safeBet(u, n, total = 0) {
  const { min, max } = u.room.settings
  check(
    Number.isSafeInteger(n) && n >= min && n + total <= max,
    'Límites de ' + min + ' a ' + max + ' fichas',
  )
}
export function debit(u, n, note = 'Apuesta') {
  check(Number.isSafeInteger(n) && n >= 0 && u.profile.chips >= n, 'Saldo insuficiente')
  u.profile.chips -= n
  u.profile.held += n
  u.record?.(-n, note)
}
export function release(u, n, note = 'Retirada de ficha') {
  check(Number.isSafeInteger(n) && n >= 0 && u.profile.held >= n)
  u.profile.chips += n
  u.profile.held -= n
  u.record?.(n, note)
}
export function settle(u, stake, payout, game, now, natural = false) {
  const p = u.profile,
    t = u.room.tables[u.table]
  check(p.held >= stake && Number.isSafeInteger(payout) && payout >= 0)
  p.held -= stake
  p.chips += payout
  const net = payout - stake
  let detail = ''
  if (game === 'roulette')
    detail =
      'Número ' +
      t.result +
      ' · ' +
      t.bets
        .filter((b) => b.id === u.id)
        .map((b) => b.spot + '×' + b.n)
        .join(', ')
  if (game === 'blackjack')
    detail =
      t.hands
        .filter((h) => h.id === u.id)
        .map((h) => h.cards.map(cardName).join(' '))
        .join(' / ') +
      ' vs ' +
      t.dealer.map(cardName).join(' ')
  if (game === 'poker') {
    const h = t.hands.find((h) => h.id === u.id)
    detail =
      h.cards.map(cardName).join(' ') +
      ' · ' +
      t.board.map(cardName).join(' ') +
      ' · ' +
      (h.label || 'Retirado') +
      ' · Bote ' +
      t.pot
  }
  if (game === 'slots') detail = 'Rodillos ' + t.reels.join('/') + ' · ' + t.lines + ' líneas'
  u.record?.(payout, detail + ' · Neto ' + net, 'resultado')
  u.notice = { at: now, net, payout, stake, detail }
}
