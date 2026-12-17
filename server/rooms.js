import { randomBytes, randomInt } from 'node:crypto'
import { join } from 'node:path'
import fs from 'node:fs'
import { Bank, validName, digest } from './store.js'
import { Hall } from './hall.js'
import { check } from './economy.js'
import { config } from './settings.js'

const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode = () => Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join('')
const online = (h) => [...h.players.values()].filter((p) => p.ws).length
const canFit = (h, admin = false) =>
  h.players.size <
  config.capacity - (admin || [...h.players.values()].some((p) => p.profile.role === 'admin') ? 0 : 1)

export class Rooms {
  constructor(dir) {
    this.dir = dir
    this.all = new Map()
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    for (const name of fs.readdirSync(dir)) {
      if (!/^[A-HJ-NP-Z2-9]{8}\.sqlite$/.test(name)) continue
      const code = name.slice(0, 8),
        bank = new Bank(join(dir, name))
      if (bank.info()) this.restore(code, bank)
      else bank.db.close()
    }
    this.sweep()
  }
  restore(code, bank) {
    const h = new Hall(bank)
    const { title, visible, touched } = bank.info()
    h.info = { code, title, visible: !!visible, capacity: config.capacity }
    h.touched = touched
    this.all.set(code, h)
    return h
  }
  touch(h, now = Date.now()) {
    h.bank.touch(now)
    h.touched = now
  }
  list() {
    return [...this.all.values()]
      .filter((h) => h.info.visible)
      .map((h) => ({ ...h.info, online: online(h), full: !canFit(h) }))
      .sort((a, b) => b.online - a.online)
  }
  enter(a, ws) {
    const creating = a.type === 'create'
    let code = String(a.code || '')
      .trim()
      .toUpperCase()
    let h = this.all.get(code)
    let token = a.token,
      profile
    if (creating) {
      check(this.all.size < config.maxRooms, 'Se ha alcanzado el límite de salas. Vuelve más tarde.')
      const title = typeof a.title === 'string' ? a.title.trim().replace(/\s+/g, ' ') : ''
      check(
        /^[\p{L}\d _.-]{2,36}$/u.test(title),
        'Elige un nombre de sala de 2 a 36 letras, números o espacios.',
      )
      validName(a.name)
      do {
        code = makeCode()
      } while (this.all.has(code))
      const bank = new Bank(join(this.dir, code + '.sqlite'))
      token = randomBytes(32).toString('base64url')
      const id = bank.tx(() => {
        bank.db
          .prepare('insert into lobby values(1,?,?,?)')
          .run(title, Number(a.visible === true), Date.now())
        return bank.create(a.name, digest(token), a.name, 'Creación de sala', 'admin')
      })
      h = this.restore(code, bank)
      profile = bank.get(id)
    } else {
      check(h, 'Código incorrecto o sala cerrada.')
      profile = h.bank.member(token)
      if (!profile) {
        check(a.type === 'join', 'La sesión ya no existe.')
        check(canFit(h), 'Sala completa. Hay plazas reservadas para la reconexión.')
        validName(a.name)
        check(
          h.bank.db.prepare('select count(*) as n from users').get().n < 500,
          'Esta sala ha agotado sus plazas de invitados.',
        )
        token = randomBytes(32).toString('base64url')
        const id = h.bank.tx(() => h.bank.create(a.name, digest(token), a.name, 'Entrada a la sala'))
        profile = h.bank.get(id)
      }
    }
    check(!profile.blocked, 'El administrador ha bloqueado este perfil.')
    check(h.players.has(profile.id) || canFit(h, profile.role === 'admin'), 'Sala completa.')
    const u = h.attach(profile, ws)
    this.touch(h)
    return { h, u, token, code }
  }
  close(h) {
    const code = h.info.code
    if (!this.all.delete(code)) return
    for (const p of h.players.values()) {
      p.ws?.close(4004, 'Sala cerrada')
      p.ws = null
    }
    h.bank.db.close()
    for (const suffix of ['', '-wal', '-shm'])
      fs.rmSync(join(this.dir, code + '.sqlite' + suffix), { force: true })
  }
  sweep(now = Date.now()) {
    for (const h of this.all.values()) {
      if (online(h)) {
        if (now - h.touched >= 60000) this.touch(h, now)
      } else if (now - h.touched > config.emptyMinutes * 60000) this.close(h)
    }
  }
}
