import test from 'node:test'
import assert from 'node:assert/strict'
import { games, spots, hitSpot, WHEEL, multiplier, prize } from '../public/js/rules.js'
import { simulate } from '../public/js/motion.js'
import { Hall, engines } from '../server/hall.js'
import { best, divide } from '../server/poker.js'
import { manage } from '../server/admin.js'
function prep(k, n = 2) {
  const r = new Hall({
    settings: {
      min: 1,
      max: 5000,
      jackpot: 25000,
      games: Object.fromEntries(Object.keys(games).map((k) => [k, true])),
    },
    save() {},
  })
  const g = games[k],
    game = engines[k],
    t = r.tables[k]
  const players = Array.from({ length: n }, (_, i) => {
    let u = r.attach({ name: 'Test' + i, id: 'u' + i, chips: 10000, held: 0, role: 'player' }, {})
    u.record = () => {}
    u.x = g.x
    u.z = g.z + g.d / 2 + 0.6
    r.action(u, { type: 'enter', key: k, seat: i }, 100)
    return u
  })
  const act = (i, type, opts = {}) =>
    r.action(players[i], { type: 'game', key: k, action: { type, ...opts } }, (t.start || 100) + 1)
  const tick = () => game.tick(r, t.end || 100, k)
  tick()
  return { t, r, game, players, act, tick }
}
test('Todos los centros, bordes y cruces son seleccionables y pagan solo sus números', () => {
  for (const s of spots.values()) {
    assert.equal(hitSpot(s.x, s.y).key, s.key)
    for (const n of WHEEL) assert.equal(multiplier(s.key, n), s.nums.includes(n) ? 36 / s.nums.length : 0)
  }
  assert.equal(hitSpot(2, 2).key, '1-2-4-5')
  assert.equal(multiplier('0-2', 2), 18)
  assert.equal(multiplier('0-1-2-3', 0), 9)
  assert.equal(multiplier('black', 0), 0)
  assert.equal(multiplier('1-36', 36), 0)
})
test('Giro reproducible, bola y casilla coinciden para todas las posiciones de arranque', () => {
  const reached = new Set()
  for (let j = 0; j < 320; j++) {
    const seed = { a: 1, b: (2 * Math.PI * j) / 320, w: 5.9, v: 17.2, f: 0.82 }
    const { frames, result } = simulate(seed),
      [theta, phi, r, h] = frames.at(-1)
    reached.add(result)
    assert.ok(Math.abs(r - 0.431) < 1e-4 && h === 0)
    assert.ok(Math.cos(phi - theta - (WHEEL.indexOf(result) * 2 * Math.PI) / 37) > 0.99999)
  }
  assert.equal(reached.size, 37)
})
test('Clic derecho, deshacer, rehacer y repetir respetan dueño, límites y saldo', () => {
  const {
    act,
    players: [p, q],
    t,
    tick,
  } = prep('roulette')
  act(0, 'bet', { n: 100, spot: '16-17-19-20' })
  act(1, 'bet', { n: 25, spot: '16-17-19-20' })
  assert.throws(() => act(0, 'remove', { spot: '16-17-19-20', uid: t.bets[1].uid }))
  act(0, 'remove', { spot: '16-17-19-20', uid: t.bets[0].uid })
  assert.equal(p.profile.held, 0)
  assert.equal(q.profile.held, 25)
  act(0, 'redo')
  act(0, 'bet', { spot: '0-1', n: 5 })
  act(0, 'clear')
  act(0, 'redo')
  act(0, 'undo')
  act(0, 'redo')
  assert.equal(p.profile.held, 105)
  assert.throws(() => act(1, 'bet', { spot: '1-36', n: 25 }))
  tick()
  tick()
  assert.throws(() => act(0, 'undo'))
  tick()
  tick()
  tick()
  const expected = 9895 + 100 * multiplier('16-17-19-20', t.result) + 5 * multiplier('0-1', t.result)
  assert.equal(p.profile.chips, expected)
  tick()
  act(0, 'repeat')
  assert.equal(p.profile.held, 105)
  const count = t.bets.length
  p.profile.chips = 99
  assert.throws(() => act(0, 'repeat'))
  assert.equal(t.bets.length, count)
  assert.equal(p.profile.chips, 99)
})
test('Pausa, reanudación, cierre y devolución de saldo', () => {
  const {
    act,
    r,
    players: [p],
    t,
  } = prep('roulette')
  act(0, 'bet', { spot: 'red', n: 100 })
  const end = t.end
  r.control('roulette', 'pause', 'admin', 'pañuelo', 500)
  r.tick(end + 50, 40)
  assert.equal(t.phase, 'open')
  assert.throws(() => act(0, 'clear'))
  r.control('roulette', 'resume', 'admin', 'fin', 500 + end)
  assert.equal(t.end, 2 * end)
  r.control('roulette', 'disable', 'admin', 'cierre', 10000)
  assert.equal(p.profile.chips, 10000)
  assert.equal(p.table, null)
  assert.throws(() => manage(r, p, { op: 'balance', amount: 10, reason: 'test' }))
})
test('Blackjack · reparto oculto, división, turnos y pagos independientes', () => {
  const {
    act,
    players: [p],
    t,
    tick,
    game,
  } = prep('blackjack', 1)
  act(0, 'bet', { n: 25 })
  tick()
  t.hands[0].cards = [6, 19]
  t.dealer = [5, 9]
  t.shoe = [8, 7, 9]
  assert.deepEqual(game.view(t).dealer, [5, null])
  assert.ok(!('shoe' in game.view(t)))
  tick()
  act(0, 'split')
  assert.equal(t.hands.length, 2)
  assert.equal(t.index, 0)
  assert.equal(p.profile.held, 50)
  act(0, 'stand')
  assert.equal(t.index, 1)
  act(0, 'stand')
  tick()
  assert.equal(p.profile.held, 0)
  assert.equal(p.profile.chips, 10025)
})
test('Blackjack · doblar en turno y pago de natural', () => {
  const {
    act,
    players: [a, b],
    tick,
    t,
  } = prep('blackjack')
  act(0, 'bet', { n: 100 })
  act(1, 'bet', { n: 100 })
  tick()
  t.dealer = [5, 9]
  t.hands[0].cards = [3, 4]
  t.hands[1].cards = [12, 10]
  t.shoe = [8]
  tick()
  assert.throws(() => act(1, 'hit'))
  act(0, 'double')
  tick()
  assert.equal(a.profile.chips, 10200)
  assert.equal(b.profile.chips, 10150)
})
test('Máquinas · reserva por línea, ganador, parada única y jackpot', () => {
  for (const k of ['slot1', 'slot2']) {
    const {
      act,
      t,
      tick,
      players: [u],
    } = prep(k, 1)
    act(0, 'spin', { n: 25, lines: 5 })
    assert.equal(u.profile.chips, 9875)
    assert.throws(() => act(0, 'spin', { n: 25, lines: 1 }))
    const pay = prize(t.reels, 5, 25, 25000)
    tick()
    tick()
    assert.equal(u.profile.chips, 9875 + pay.amount)
  }
  assert.equal(prize([4, 5, 2], 1, 100, 99999).amount, 99999)
})
test('Hold’em · asiento de espectador, cartas privadas y cuatro calles', () => {
  const { act, players, t, tick, game, r } = prep('poker', 3)
  const spec = r.attach({ name: 'Test', id: 'spectator', chips: 30, held: 0 }, {})
  spec.x = 6
  spec.z = 0
  r.action(spec, { type: 'enter', key: 'poker', watch: true }, 10)
  assert.throws(() => r.action(spec, { type: 'game', key: 'poker', action: { type: 'ready' } }, 10))
  for (let i = 0; i < 3; i++) act(i, 'ready')
  tick()
  tick()
  const v = game.view(t, players[2].id)
  assert.deepEqual(v.hands[0].cards, [null, null])
  assert.ok(!('shoe' in v))
  assert.deepEqual(v.hands[2].cards, t.hands[2].cards)
  assert.throws(() => act(0, 'check'))
  act(0, 'raise', { n: 90 })
  act(1, 'fold')
  act(2, 'call')
  for (const n of [3, 4, 5]) {
    tick()
    assert.equal(t.board.length, n)
    act(2, 'check')
    act(0, 'check')
  }
  assert.equal(t.phase, 'paid')
  assert.equal(t.pot, 190)
  const publicHands = game.view(t, spec.id).hands
  assert.deepEqual(publicHands[1].cards, [null, null])
  for (const i of [0, 2]) assert.deepEqual(publicHands[i].cards, t.hands[i].cards)
  assert.equal(
    players.reduce((n, u) => n + u.profile.chips, 0),
    30000,
  )
})
test('Botes secundarios, empates, escalera baja y color', () => {
  const h = [
    { total: 50, score: 10 },
    { total: 100, score: 8 },
    { total: 250, score: 5 },
    { total: 250, fold: true },
  ]
  divide(h, 2)
  assert.deepEqual(
    h.map((v) => v.payout),
    [200, 150, 300, 0],
  )
  const draw = [
    { total: 5, score: 4 },
    { total: 5, score: 4 },
    { total: 5, fold: true },
  ]
  divide(draw, 0)
  assert.deepEqual(
    draw.map((v) => v.payout),
    [7, 8, 0],
  )
  assert.equal(best([12, 13, 27, 41, 3, 9, 7]).label, 'Escalera')
  assert.equal(best([8, 9, 10, 11, 12, 27, 7]).label, 'Escalera de color')
})
test('All-in de dos a seis jugadores conserva las fichas', () => {
  for (let count = 2; count <= 6; count++)
    for (let n = 1; n < 10; n++) {
      const { players, act, t, tick } = prep('poker', count)
      players.forEach((v, i) => {
        v.profile.chips = n * (i + 1) * 3
        act(i, 'ready')
      })
      const sum = () => players.reduce((a, u) => a + u.profile.chips, 0),
        before = sum()
      tick()
      tick()
      for (let i = 0; i < 30 && t.phase !== 'paid'; i++) {
        if (t.phase === 'reveal') tick()
        else {
          const j = players.findIndex((v) => v.id === t.turn),
            h = t.hands[j]
          if (t.hands.some((v) => v !== h && v.left > 0) && (!h.acted || t.price - h.bet >= t.raise))
            act(j, 'allin')
          else act(j, t.price === h.bet ? 'check' : 'call')
        }
      }
      assert.equal(t.phase, 'paid')
      assert.equal(before, sum())
      assert.ok(players.every((u) => u.profile.held === 0))
    }
})
