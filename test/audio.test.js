import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { cues, timed, clips } from '../public/js/dialogue.js'
import { multiplier } from '../public/js/rules.js'

const s = {
  profile: { id: 'me', chips: 300, held: 25 },
  settings: { max: 5000, min: 1 },
  now: 0,
  winner: multiplier,
}
test('Los fragmentos de voz respetan la duración de cada grabación', () => {
  const duration = { Poker: 37.642, Blackjack: 29.805, Ruleta: 34.925, Reacciones: 18.128 }
  for (const file of Object.keys(duration)) {
    assert.ok(statSync(new URL('../public/audio/' + file + '.mp3', import.meta.url)).size > 200000)
    assert.ok(Object.values(clips).some((c) => c.file === file))
  }
  for (const { file, start, end } of Object.values(clips))
    assert.ok(start >= 0 && end > start && end <= duration[file])
})
test('Ruleta · los anuncios específicos solo coinciden con su número', () => {
  for (let result = 0; result <= 36; result++) {
    const t = { phase: 'result', result }
    assert.deepEqual(
      cues('roulette', t, { phase: 'spin' }, s),
      result === 0 ? ['zero'] : result === 11 ? ['eleven'] : [],
    )
    assert.deepEqual(cues('roulette', t, t, s), [])
  }
  const open = { phase: 'open', end: 15000 }
  assert.deepEqual(timed('roulette', open, 'me'), [[10000, 'ten']])
  assert.deepEqual(cues('roulette', { ...open, paused: 1 }, null, s), [])
  assert.deepEqual(cues('roulette', { ...open, round: 2 }, null, s), ['felt'])
  assert.deepEqual(cues('roulette', { ...open, round: 3 }, null, { ...s, canRepeat: true }), [
    'bets',
    'repeat',
  ])
  assert.deepEqual(
    cues('roulette', { phase: 'paid', result: 2, bets: [{ spot: 'red' }] }, { phase: 'result' }, s),
    ['noWins'],
  )
})
test('Blackjack · decisiones solo para el jugador en turno y si están disponibles', () => {
  const t = { phase: 'play', turn: 'me', index: 0, hands: [{ id: 'me', cards: [8, 4], bet: 25 }], start: 1 }
  assert.deepEqual(cues('blackjack', t, { phase: 'deal' }, s), ['sixteen', 'choice'])
  assert.deepEqual(cues('blackjack', t, t, s), [])
  t.hands[0].cards = [6, 19]
  assert.deepEqual(cues('blackjack', t, null, s), ['pair'])
  t.hands[0].cards = [3, 5, 0]
  assert.deepEqual(cues('blackjack', t, null, s), [])
  t.turn = 'another'
  assert.deepEqual(timed('blackjack', t, 'me'), [])
})
test('Póker · ciegas, cambios de calle, manos retiradas y empate', () => {
  const next = { phase: 'countdown', hands: [] }
  assert.deepEqual(cues('poker', next, { phase: 'waiting' }, s), ['blinds'])
  assert.deepEqual(cues('poker', next, { phase: 'waiting' }, { ...s, settings: { min: 15 } }), [])
  let street = 'Preflop'
  for (const round of ['Flop', 'Turn', 'River']) {
    assert.deepEqual(cues('poker', { phase: 'play', street: round }, { street }, s), [round.toLowerCase()])
    street = round
  }
  const t = {
    phase: 'paid',
    hands: [
      { name: 'Ana', total: 25, score: 777 },
      { name: 'Leo', total: 25, score: 777 },
    ],
    winners: ['Ana', 'Leo'],
  }
  assert.deepEqual(cues('poker', t, { phase: 'play' }, s), ['tie'])
  t.hands[0].fold = true
  assert.equal(cues('poker', t, { phase: 'play' }, s)[0], 'fold')
})
test('Las tres mesas pueden utilizar las reacciones comunes', () => {
  const session = { ...s, notice: { at: 800, net: 25 } }
  const t = { phase: 'paid', start: 800, round: 2, turn: null }
  const lists = [
    cues('roulette', { ...t, bets: [{ spot: 'red' }], result: 1 }, { phase: 'result' }, session),
    cues(
      'blackjack',
      { ...t, hands: [{ id: 'me', cards: [9, 5], bet: 25, payout: 50 }], dealer: [8, 4] },
      { phase: 'dealer' },
      session,
    ),
    cues(
      'poker',
      {
        ...t,
        hands: [
          { name: 'A', total: 25, score: 77 },
          { name: 'B', total: 25, score: 1 },
        ],
        winners: ['A'],
      },
      { phase: 'play' },
      session,
    ),
  ]
  for (const list of lists) assert.ok(list.some((k) => clips[k].file === 'Reacciones'))
})
