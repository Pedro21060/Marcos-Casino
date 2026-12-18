import test from 'node:test'
import assert from 'node:assert/strict'
import { Hall } from '../server/hall.js'
import { Bank } from '../server/store.js'
import { buckets, flight, gems, diceOdds, prize } from '../public/js/odds.js'

function setup(t, key) {
  const bank = new Bank(':memory:')
  t.after(() => bank.db.close())
  const room = new Hall(bank)
  const players = ['Luna', 'Nico'].map((name) => {
    const id = bank.create(name, 'hash' + name, 'Test', 'Inicio')
    const u = room.attach(bank.get(id), { close() {} })
    if (key) room.action(u, { type: 'arcade', op: 'open', key }, 1000)
    return u
  })
  const act = (u, op, data = {}, now = 1100) =>
    bank.tx(() => room.action(u, { type: 'arcade', key, op, ...data }, now))
  return { room, bank, players, act }
}
test('Plinko · distribución simétrica, caminos, límite de lote y registro', (t) => {
  for (let rows = 8; rows <= 16; rows++)
    for (let risk = 0; risk <= 2; risk++) {
      const odds = buckets(rows, risk)
      assert.equal(odds.length, rows + 1)
      assert.deepEqual(odds, odds.toReversed())
      if (risk) assert.ok(odds[0] > buckets(rows, risk - 1)[0])
    }
  const {
    act,
    bank,
    players: [u],
  } = setup(t, 'plinko')
  const bet = { n: 25, rows: 16, count: 10, risk: 2 }
  for (const arg of [{ n: 501 }, { rows: 7 }, { rows: 17 }, { risk: 3 }, { count: 3 }, { n: 1.5 }]) {
    assert.throws(() => act(u, 'bet', { ...bet, ...arg }))
  }
  act(u, 'bet', bet)
  let payout = 0
  for (const path of u.round.paths) {
    assert.equal(path.length, 16)
    payout += prize(25, buckets(16, 2)[path.reduce((a, b) => a + b, 0)])
  }
  assert.equal(bank.get(u.id).chips, 9750 + payout)
  assert.equal(bank.history(u.id)[0].zone, 'plinko')
  assert.throws(() => act(u, 'bet', bet))
})
test('Minas · privacidad, reconexión, cobro único y anulación', (t) => {
  const {
    room,
    bank,
    act,
    players: [u, v],
  } = setup(t, 'mines')
  for (const mines of [0, 25, -1, 2.4]) assert.throws(() => act(u, 'bet', { mines, n: 20 }))
  act(u, 'bet', { mines: 3, n: 100 })
  const { id, bombs } = u.round
  assert.equal(room.arcade.view(v).round, null)
  assert.equal('bombs' in room.arcade.view(u).round, false)
  assert.throws(() => act(u, 'take', { id }))
  const cell = Array.from({ length: 25 }, (_, i) => i).find((i) => !bombs.includes(i))
  act(u, 'pick', { id, cell })
  assert.throws(() => act(u, 'pick', { id, cell }))
  assert.throws(() => act(u, 'close'))
  assert.throws(() => act(u, 'open', { key: 'dice' }))
  assert.throws(() => room.action(u, { type: 'enter', key: 'roulette' }, 1200))
  const back = room.attach(bank.get(u.id), {})
  assert.deepEqual(room.arcade.view(back).round.open, [cell])
  act(back, 'take', { id })
  assert.equal(bank.get(u.id).chips, 9900 + gems(3, 1))
  assert.throws(() => act(back, 'take', { id }))
  act(v, 'bet', { mines: 4, n: 250 })
  room.control('mines', 'disable', 'Luna', 'Cierre', 2000)
  assert.equal(bank.get(v.id).chips, 10000)
  assert.equal(bank.get(v.id).held, 0)
  assert.throws(() => act(v, 'open'))
})
test('Minas · bomba, última gema y cobro tras desconexión prolongada', (t) => {
  const {
    room,
    act,
    players: [u],
  } = setup(t, 'mines')
  act(u, 'bet', { mines: 1, n: 100 })
  act(u, 'pick', { id: u.round.id, cell: u.round.bombs[0] })
  assert.equal(u.profile.chips, 9900)
  act(u, 'bet', { mines: 24, n: 100 })
  const safe = () => Array.from({ length: 25 }, (_, i) => i).find((i) => !u.round.bombs.includes(i))
  act(u, 'pick', { id: u.round.id, cell: safe() })
  assert.equal(u.profile.chips, 9800 + 2425)
  act(u, 'bet', { mines: 5, n: 100 })
  act(u, 'pick', { id: u.round.id, cell: safe() })
  u.ws = null
  u.last = 1100
  room.tick(48000, 50)
  assert.equal(u.profile.held, 0)
  assert.equal(u.profile.chips, 12125 + gems(5, 1))
})
test('Crash · vuelo compartido, límite oculto, retirada y rechazo en el instante del impacto', (t) => {
  const {
    room,
    act,
    players: [u, v],
  } = setup(t, 'crash')
  const c = room.arcade.crash
  c.limit = 200
  const { id, start } = c
  for (const player of [u, v]) act(player, 'bet', { n: 100, id })
  assert.equal(room.arcade.view(v).crash.players.length, 2)
  assert.equal(JSON.stringify(room.arcade.view(v)).includes('limit'), false)
  assert.throws(() => act(u, 'take', { id }, start - 1))
  room.tick(start, 50)
  act(u, 'take', { id }, start + 1000)
  assert.equal(u.profile.chips, 9900 + flight(1000))
  assert.throws(() => act(u, 'take', { id }, start + 1200))
  assert.throws(() => act(v, 'take', { id }, start + 4800))
  room.tick(start + 4800, 50)
  assert.equal(v.profile.chips, 9900)
  assert.equal(v.profile.held, 0)
  assert.equal(room.arcade.view(u).crash.limit, 200)
  room.tick(start + 8500, 50)
  assert.throws(() => act(u, 'bet', { n: 100, id }, start + 8600))
  assert.notEqual(room.arcade.crash.id, id)
})
test('Dados · dos direcciones y validación de probabilidad', (t) => {
  const { act, players } = setup(t, 'dice')
  for (const [i, u] of players.entries()) {
    const high = !!i
    assert.throws(() => act(u, 'bet', { n: 100, high, chance: 100 }))
    act(u, 'bet', { n: 100, high, chance: 40 })
    const roll = u.round.roll
    assert.ok(roll >= 0 && roll < 10000)
    assert.equal(u.profile.chips, 9900 + ((high ? roll >= 6000 : roll < 4000) ? diceOdds(40) : 0))
    assert.equal(u.profile.held, 0)
  }
})
test('Bailes · visibles en la sala, se detienen al caminar o a los diez segundos', (t) => {
  const {
    room,
    players: [u, v],
  } = setup(t)
  let packet
  v.ws = { readyState: 1, bufferedAmount: 0, send: (s) => (packet = JSON.parse(s)) }
  const dance = (style) => room.action(u, { type: 'emote', style }, 1200)
  assert.throws(() => dance('desconocido'))
  dance('robot')
  room.broadcast()
  assert.equal(packet.players.find((p) => p.id === u.id).emote.style, 'robot')
  room.action(u, { type: 'move', x: 1, z: 0, yaw: 0 }, 1300)
  assert.equal(u.emote, null)
  dance('disco')
  room.tick(11200, 50)
  assert.equal(u.emote, null)
})
