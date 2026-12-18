import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Rooms } from '../server/rooms.js'
import { WebSocket } from 'ws'
import { Bank } from '../server/store.js'

async function connect(port) {
  const origin = 'http://127.0.0.1:' + port
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/play', {
    origin,
  })
  const queue = []
  ws.on('message', (m) => {
    const data = JSON.parse(m)
    if (data.type !== 'pos') queue.push(data)
  })
  await once(ws, 'open')
  return {
    send(type, body = {}) {
      ws.send(JSON.stringify({ ...body, type }))
    },
    async take(type, fn = () => true) {
      for (let tries = 0; tries < 300; tries++) {
        const i = queue.findIndex((m) => m.type === type && fn(m))
        if (i !== -1) return queue.splice(i, 1)[0]
        await delay(20)
      }
      throw new Error('Falta ' + type + ' · ' + queue.map((m) => m.text || m.type).join(', '))
    },
    async close() {
      if (ws.readyState === 1) {
        ws.close()
        await once(ws, 'close')
      }
    },
  }
}
test(
  'Salas por WebSocket · roles, crédito, chat, reservas, reconexión y control de mesa',
  { timeout: 30000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'casino-lan-'))
    const server = spawn(process.execPath, ['server.js'], {
      env: {
        ...process.env,
        CASINO_DATA: dir,
        HOST_IP: '0.0.0.0',
        PORT: '0',
        RENDER: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = '',
      err = ''
    server.stdout.on('data', (d) => (out += d))
    server.stderr.on('data', (d) => (err += d))
    t.after(async () => {
      if (server.exitCode === null && server.signalCode === null) {
        server.kill()
        await once(server, 'exit')
      }
      rmSync(dir, { recursive: true, force: true })
    })
    for (let i = 0; i < 300 && !out.includes('localhost:') && server.exitCode === null; i++) await delay(20)
    assert.match(out, /Casino Imperial · 0\.0\.0\.0/, err)
    const port = Number(out.match(/localhost:(\d+)/)[1])
    const admin = await connect(port)
    let guest = await connect(port)
    assert.equal((await fetch('http://127.0.0.1:' + port + '/healthz')).status, 200)
    admin.send('create', { title: 'Noche de casino', visible: false, name: 'admin' })
    const { code, token: ownerToken } = await admin.take('session')
    assert.match(code, /^[A-Z2-9]{8}$/)
    const me = (await admin.take('state')).profile
    assert.equal(me.role, 'admin')
    const second = await connect(port)
    assert.equal((await second.take('rooms')).list.length, 0)
    second.send('create', { title: 'Para todos', visible: true, name: 'admin' })
    const pub = await second.take('session')
    assert.notEqual(pub.code, code)
    assert.equal((await second.take('state')).profile.role, 'admin')
    const list = (await guest.take('rooms', (m) => m.list.length)).list
    assert.deepEqual(
      list.map((r) => r.title),
      ['Para todos'],
    )
    guest.send('join', { code: code.toLowerCase(), name: 'JugadorTest', role: 'admin', chips: 1e9 })
    const { token } = await guest.take('session')
    const { profile: p, players } = await guest.take('state')
    assert.equal(players.length, 2)
    assert.equal(p.role, 'player')
    assert.equal(p.chips, 10000)
    assert.ok(!('secret' in p))
    guest.send('admin', { op: 'balance', id: p.id, amount: 500, reason: 'prueba' })
    assert.match((await guest.take('error')).text, /Solo el creador/)
    second.send('admin', { op: 'balance', id: p.id, amount: 900, reason: 'prueba de ámbito' })
    assert.match((await second.take('error')).text, /desconocido/)
    guest.send('chat', { text: 'Buenas noches' })
    assert.equal((await admin.take('state', (s) => s.chat.length)).chat[0].text, 'Buenas noches')
    async function manage(op, data) {
      admin.send('admin', { op, reason: 'Control de la sala', ...data })
      await admin.take('success')
      return (await admin.take('users')).list
    }
    const find = (list, id) => list.find((p) => p.id === id)
    assert.equal(find(await manage('balance', { id: me.id, amount: 20 }), me.id).chips, 10020)
    assert.equal(find(await manage('balance', { id: p.id, amount: -30 }), p.id).chips, 9970)
    guest.send('enter', { key: 'roulette' })
    assert.match((await guest.take('error')).text, /Acércate/)
    for (let i = 0; i < 9; i++) {
      guest.send('move', { x: 0, z: -1, yaw: 0 })
      await delay(190)
    }
    guest.send('enter', { key: 'roulette' })
    await guest.take('state', (s) => s.tables.roulette.phase === 'open')
    guest.send('game', { key: 'roulette', action: { type: 'bet', spot: '16-17-19-20', n: 25 } })
    const shared = await admin.take('state', (s) => s.tables.roulette.bets.length)
    assert.equal(shared.tables.roulette.bets[0].id, p.id)
    assert.equal((await guest.take('state', (s) => s.profile.held === 25)).profile.chips, 9945)
    await guest.close()
    guest = await connect(port)
    guest.send('resume', { code, token })
    assert.equal((await guest.take('session')).token, token)
    const resumed = await guest.take('state')
    assert.equal(resumed.profile.held, 25)
    assert.equal(find(resumed.players, p.id).table, 'roulette')
    await manage('table', { key: 'roulette', command: 'pause' })
    guest.send('game', { key: 'roulette', action: { type: 'clear' } })
    assert.match((await guest.take('error')).text, /pausa/)
    await manage('table', { key: 'roulette', command: 'reset' })
    assert.equal((await guest.take('state', (s) => !s.profile.held)).profile.chips, 9970)
    guest.send('history', { all: true })
    const { rows } = await guest.take('history')
    assert.ok(rows.every((r) => r.uid === p.id))
    assert.ok(
      rows.some(
        (r) =>
          r.actor === 'admin' && r.amount === -30 && r.reason === 'Control de la sala' && Date.parse(r.stamp),
      ),
    )
    guest.send('emote', { style: 'wave' })
    const dance = await admin.take('state', (s) => find(s.players, p.id)?.emote?.style === 'wave')
    assert.ok(find(dance.players, p.id).emote.at)
    for (const ws of [guest, admin]) ws.send('arcade', { op: 'open', key: 'crash' })
    const flight = (await guest.take('state', (s) => s.arcade?.crash)).arcade.crash
    guest.send('arcade', { op: 'bet', key: 'crash', n: 35, id: flight.id })
    const watched = (await admin.take('state', (s) => s.arcade?.crash?.players.length === 1)).arcade
    assert.equal(watched.crash.id, flight.id)
    assert.equal(watched.crash.players[0].n, 35)
    assert.equal(watched.round, null)
    assert.ok(!('limit' in watched.crash))
    admin.send('arcade', { op: 'close' })
    const refunded = await manage('table', { key: 'crash', command: 'reset' })
    assert.equal(find(refunded, p.id).chips, 9970)
    guest.send('arcade', { op: 'open', key: 'mines' })
    guest.send('arcade', { op: 'bet', key: 'mines', mines: 3, n: 50 })
    const pending = (await guest.take('state', (s) => s.arcade?.round?.mines === 3)).arcade.round
    assert.ok(!('bombs' in pending))
    await guest.close()
    guest = await connect(port)
    guest.send('resume', { code, token })
    const reopened = await guest.take('state')
    assert.equal(reopened.arcade.round.id, pending.id)
    assert.ok(!('bombs' in reopened.arcade.round))
    assert.equal(reopened.profile.held, 50)
    await manage('table', { key: 'mines', command: 'disable' })
    const aux = await connect(port)
    aux.send('join', { code, name: 'OtraCuenta' })
    const newUser = (await aux.take('state')).profile
    assert.equal(
      find(await manage('rename', { id: newUser.id, name: 'CuentaNueva' }), newUser.id).name,
      'CuentaNueva',
    )
    assert.equal(find(await manage('block', { id: newUser.id }), newUser.id).blocked, 1)
    assert.equal(find(await manage('unblock', { id: newUser.id }), newUser.id).blocked, 0)
    assert.equal(find(await manage('delete', { id: newUser.id }), newUser.id), undefined)
    await manage('settings', { starting: 7500, min: 5, max: 3000, jackpot: 30000 })
    admin.send('history', { all: true })
    assert.ok(
      (await admin.take('history')).rows.some((r) => r.kind === 'configuración' && r.actor === 'admin'),
    )
    second.send('users')
    assert.equal((await second.take('users')).list.length, 1)
    await guest.close()
    await admin.close()
    const owner = await connect(port)
    owner.send('resume', { code, token: ownerToken })
    const after = await owner.take('state')
    assert.equal(after.profile.id, me.id)
    assert.equal(after.profile.role, 'admin')
    assert.equal(after.profile.chips, 10020)
    owner.send('closeRoom')
    await delay(100)
    const observer = await connect(port)
    observer.send('join', { code, name: 'Otro' })
    assert.match((await observer.take('error')).text, /cerrada/)
    await second.close()
    await observer.close()
  },
)
test('Persistencia SQLite · devolución única de una ronda interrumpida', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'casino-sqlite-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  let b = new Bank(join(dir, 'test.sqlite'))
  const id = b.tx(() => b.create('PruebaDB', 'sin uso', 'test', 'alta de prueba'))
  const p = b.get(id)
  b.tx(() => {
    p.held = 100
    p.chips -= 100
    b.record(p, -100, 'Apuesta')
    b.settings.starting = 1300
    b.save()
  })
  b.db.close()
  for (let n = 0; n < 2; n++) {
    b = new Bank(join(dir, 'test.sqlite'))
    assert.equal(b.settings.starting, 1300)
    assert.equal(b.get(id).chips, 10000)
    assert.equal(b.get(id).held, 0)
    assert.equal(b.history(id).filter((r) => r.kind === 'devolución').length, 1)
    b.db.close()
  }
})
test('Recuperar sala tras reinicio y caducar solo las salas vacías', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'imperial-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const rooms = new Rooms(dir)
  const { h, u, token, code } = rooms.enter(
    { type: 'create', name: 'Ana', title: 'Domingo', visible: true },
    {},
  )
  h.bank.db.close()
  const after = new Rooms(dir)
  const result = after.enter({ type: 'resume', code, token }, {})
  assert.equal(result.u.profile.role, 'admin')
  assert.equal(result.u.profile.id, u.id)
  assert.equal(result.h.info.title, 'Domingo')
  after.sweep(Date.now() + 1e9)
  assert.equal(after.list().length, 1)
  result.u.ws = null
  after.sweep(Date.now() + 2e9)
  assert.equal(after.list().length, 0)
})
