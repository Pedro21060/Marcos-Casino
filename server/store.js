import { arcadeGames } from '../public/js/odds.js'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID, createHash } from 'node:crypto'
export const digest = (token) => createHash('sha256').update(token).digest('hex')
import { check } from './economy.js'
import { config } from './settings.js'
import { games, DENOMS } from '../public/js/rules.js'
export function validName(name) {
  check(
    typeof name === 'string' && /^[a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_-]{3,18}$/.test(name),
    'Usa entre 3 y 18 letras, números, guiones o _',
  )
  return name.toLowerCase()
}
export function validate(cfg) {
  for (const [key, min, max] of [
    ['starting', 0, 1e8],
    ['min', 1, 1000],
    ['max', 20, 1e6],
    ['jackpot', 1, 1e7],
  ]) {
    check(Number.isSafeInteger(cfg[key]) && cfg[key] >= min && cfg[key] <= max, 'Revisa el valor de ' + key)
  }
  check(
    cfg.max >= 2 * cfg.min && DENOMS.some((n) => n >= cfg.min && n <= cfg.max),
    'Máximo de al menos el doble del mínimo. Incluye una ficha válida.',
  )
  for (const k of Object.keys({ ...games, ...arcadeGames })) check(typeof cfg.games[k] === 'boolean')
}
export class Bank {
  constructor(file) {
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE; COMMIT')
    this.db.exec(`PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,login TEXT UNIQUE,secret TEXT,role TEXT,chips INTEGER CHECK(chips>=0),held INTEGER CHECK(held>=0),blocked INTEGER DEFAULT 0);
   CREATE TABLE IF NOT EXISTS ledger(seq INTEGER PRIMARY KEY,stamp TEXT,actor TEXT,uid TEXT,name TEXT,kind TEXT,zone TEXT,amount INTEGER,balance INTEGER,reason TEXT);
   CREATE INDEX IF NOT EXISTS by_user ON ledger(uid,seq);
   CREATE UNIQUE INDEX IF NOT EXISTS session_lookup ON users(secret);
   CREATE TABLE IF NOT EXISTS lobby(id INTEGER PRIMARY KEY,title TEXT,visible INTEGER,touched INTEGER);
   CREATE TABLE IF NOT EXISTS setup(id INTEGER PRIMARY KEY,json TEXT);`)
    const { min, max, starting, games, jackpot } = config
    const saved = this.db.prepare('select json from setup').get()
    this.settings = saved ? JSON.parse(saved.json) : { min, max, starting, games: { ...games }, jackpot }
    this.settings.games = { ...games, ...this.settings.games }
    validate(this.settings)
    this.tx(() => {
      for (const p of this.db.prepare('select * from users where held>0').all()) {
        const n = p.held
        p.chips += n
        p.held = 0
        this.record(p, n, 'Ronda interrumpida', 'devolución')
      }
    })
  }
  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const val = fn()
      this.db.exec('COMMIT')
      return val
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  member(token) {
    if (typeof token !== 'string' || token.length !== 43) return
    const id = this.db.prepare('select id from users where secret=?').get(digest(token))?.id
    if (id) return this.get(id)
  }
  info() {
    return this.db.prepare('select * from lobby where id=1').get()
  }
  touch(now = Date.now()) {
    this.db.prepare('update lobby set touched=? where id=1').run(now)
  }
  get(id) {
    return this.db.prepare('select id,name,chips,held,role,blocked from users where id=?').get(id)
  }
  list() {
    return this.db.prepare('select id,name,chips,held,role,blocked from users order by login').all()
  }
  create(name, secret, actor, reason, role = 'player') {
    const login = validName(name)
    check(
      !this.db.prepare('select id from users where login=?').get(login),
      'Apodo reservado en esta sala. Prueba otro o vuelve desde tu navegador anterior.',
    )
    const id = randomUUID()
    this.db
      .prepare('insert into users(id,name,login,secret,role,chips,held) values(?,?,?,?,?,?,0)')
      .run(id, name, login, secret, role, this.settings.starting)
    this.record(this.get(id), this.settings.starting, reason, 'alta', '', actor)
    return id
  }
  record(p, n, why, kind = 'apuesta', zone = '', actor = p.name) {
    this.db.prepare('update users set chips=?,held=? where id=?').run(p.chips, p.held, p.id)
    this.db
      .prepare(
        'insert into ledger(stamp,actor,uid,name,kind,zone,amount,balance,reason) values(?,?,?,?,?,?,?,?,?)',
      )
      .run(new Date().toISOString(), actor, p.id, p.name, kind, zone, n, p.chips, why)
  }
  history(id, before) {
    const cursor = Number.isSafeInteger(before) ? before : Number.MAX_SAFE_INTEGER
    return this.db
      .prepare('select * from ledger where seq<? and (? is null or uid=?) order by seq desc limit 40')
      .all(cursor, id, id)
  }
  save() {
    validate(this.settings)
    this.db.prepare('insert or replace into setup values(1,?)').run(JSON.stringify(this.settings))
  }
}
