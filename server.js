import express from 'express'
import { WebSocketServer } from 'ws'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isIPv4 } from 'node:net'
import { Rooms } from './server/rooms.js'
import { send } from './server/hall.js'
import { manage } from './server/admin.js'
import { check } from './server/economy.js'
import { config } from './server/settings.js'
process.umask(0o077)
const root = path.dirname(fileURLToPath(import.meta.url))
const host = process.env.HOST_IP || config.host,
  port = Number(process.env.PORT ?? config.port)
check(isIPv4(host) && Number.isInteger(port) && port >= 0 && port <= 65535, 'Revisa el host y el puerto')
const rooms = new Rooms(path.join(process.env.CASINO_DATA || path.join(root, 'data'), 'rooms'))
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  )
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Referrer-Policy', 'no-referrer')
  next()
})
app.get(['/healthz', '/lan-check'], (_, res) => res.type('text/plain').send('Casino Imperial OK'))
app.use('/three', express.static(root + '/node_modules/three/build'))
app.use('/title', express.static(root + '/node_modules/@fontsource/cinzel/files'))
app.use('/body', express.static(root + '/node_modules/@fontsource-variable/manrope/files'))
app.use('/audio', express.static(root + '/public/audio', { maxAge: '1d' }))
app.use(express.static(root + '/public'))
const server = createServer(app)
const wss = new WebSocketServer({
  server,
  path: '/play',
  maxPayload: 4096,
  verifyClient: ({ origin, req }) => {
    const base = req.headers.host
    return (
      origin === 'https://' + base ||
      (!process.env.RENDER && origin === 'http://' + base) ||
      (!!process.env.RENDER_EXTERNAL_HOSTNAME && origin === 'https://' + process.env.RENDER_EXTERNAL_HOSTNAME)
    )
  },
})
const attempts = new Map()
function admit(req, creating) {
  const ip = process.env.RENDER
    ? String(req.headers['x-forwarded-for'] || req.socket.remoteAddress)
        .split(',')
        .at(-1)
        .trim()
    : req.socket.remoteAddress
  let rec = attempts.get(ip)
  if (!rec || rec.until < Date.now()) {
    rec = { until: Date.now() + 60000, joins: 0, creates: 0 }
    attempts.set(ip, rec)
  }
  check(++rec.joins <= 90 && (!creating || ++rec.creates <= 8), 'Demasiados intentos. Espera un minuto.')
}
let listed = ''
function publicRooms() {
  const data = { type: 'rooms', list: rooms.list(), emptyMinutes: config.emptyMinutes }
  const stamp = JSON.stringify(data)
  if (stamp === listed) return
  listed = stamp
  for (const ws of wss.clients) if (!ws.seated) send(ws, data)
}
wss.on('connection', (ws, req) => {
  let h,
    u,
    budget = 50,
    last = Date.now()
  ws.live = true
  send(ws, { type: 'rooms', list: rooms.list(), emptyMinutes: config.emptyMinutes })
  ws.on('pong', () => (ws.live = true))
  ws.on('error', () => ws.terminate())
  ws.on('close', () => {
    if (u?.ws !== ws) return
    u.ws = null
    u.dx = u.dz = 0
    u.last = Date.now()
    rooms.touch(h)
    h.broadcast()
  })
  function revoke(id) {
    const target = h.players.get(id)
    if (target) {
      target.ws?.close(4003, 'Perfil desactivado')
      target.ws = null
      target.last = 0
      target.dx = target.dz = 0
    }
  }
  ws.on('message', (raw) => {
    const now = Date.now()
    budget = Math.min(50, budget + 0.032 * (now - last))
    last = now
    if (budget < 1 || ws.readyState !== 1) return
    budget--
    try {
      const a = JSON.parse(raw.toString())
      check(a && typeof a.type === 'string', 'Solicitud inválida')
      if (a.type === 'ping') return send(ws, { type: 'pong', at: a.at, now })
      if (!u) {
        check(['create', 'join', 'resume'].includes(a.type), 'Entra en una sala.')
        admit(req, a.type === 'create')
        let entered
        try {
          entered = rooms.enter(a, ws)
        } catch (e) {
          if (a.type === 'resume') return send(ws, { type: 'expired', text: e.message })
          throw e
        }
        h = entered.h
        u = entered.u
        ws.seated = true
        send(ws, { type: 'session', token: entered.token, code: entered.code, name: u.profile.name })
        h.broadcast()
        console.log(
          new Date().toISOString(),
          a.type === 'create' ? 'Sala creada' : 'Entrada',
          h.info.visible ? 'pública' : 'privada',
        )
        return
      }
      if (u.ws !== ws || u.profile.blocked) return ws.close(4003)
      const bank = h.bank
      if (a.type === 'logout') {
        ws.close(4002, 'Salir')
        return
      }
      if (a.type === 'history') {
        const target = u.profile.role === 'admin' && a.all ? a.id || null : u.id
        check(target === null || typeof target === 'string')
        return send(ws, { type: 'history', rows: bank.history(target, a.before) })
      }
      if (['admin', 'users', 'closeRoom'].includes(a.type)) {
        check(u.profile.role === 'admin', 'Solo el creador de esta sala')
        if (a.type === 'closeRoom') {
          rooms.close(h)
          return
        }
        if (a.type === 'admin') {
          bank.tx(() => manage(h, u, a, revoke))
          send(ws, { type: 'success', text: 'Operación registrada' })
          h.broadcast()
        }
        return send(ws, { type: 'users', list: bank.list() })
      }
      if (a.type === 'move') {
        if (!u.table) h.action(u, a, now)
        return
      }
      bank.tx(() => h.action(u, a, now))
      h.broadcast()
    } catch (e) {
      if (e.code?.startsWith('ERR_SQLITE')) {
        console.error(e)
        return send(ws, { type: 'error', text: 'Error al guardar la partida.' })
      }
      send(ws, { type: 'error', text: e instanceof SyntaxError ? 'Solicitud inválida' : e.message })
    }
  })
})
let previous = Date.now()
setInterval(() => {
  const now = Date.now()
  for (const h of rooms.all.values())
    if (h.players.size) {
      const { changed, moved } = h.bank.tx(() => h.tick(now, Math.min(100, now - previous)))
      if (changed || moved || h.rotated) h.broadcast(!changed)
      h.rotated = false
    }
  previous = now
}, 50)
setInterval(publicRooms, 750)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.live) {
      ws.terminate()
      continue
    }
    ws.live = false
    ws.ping()
  }
  for (const [k, v] of attempts) if (v.until < Date.now()) attempts.delete(k)
  rooms.sweep()
}, 10000)
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? 'Puerto ocupado. Cambia PORT.' : e.message)
  process.exit(1)
})
server.listen(port, host, () => {
  const actual = server.address().port
  console.log('Casino Imperial ·', host, actual, '· http://localhost:' + actual)
  if (process.env.RENDER_EXTERNAL_HOSTNAME) console.log('https://' + process.env.RENDER_EXTERNAL_HOSTNAME)
  else
    try {
      for (const iface of Object.values(os.networkInterfaces()))
        for (const ip of iface)
          if (ip.family === 'IPv4' && !ip.internal) console.log('LAN http://' + ip.address + ':' + actual)
    } catch {}
})
