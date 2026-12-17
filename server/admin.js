import { validName, validate } from './store.js'
import { check } from './economy.js'
import { busy } from './hall.js'
export function manage(h, u, a, revoke) {
  const bank = h.bank,
    actor = u.profile.name,
    why = typeof a.reason === 'string' ? a.reason.trim() : '',
    op = a.op
  check(u.profile.role === 'admin', 'Solo administración')
  check(
    typeof why === 'string' && why.length >= 3 && why.length <= 180,
    'Indica un motivo de 3 a 180 caracteres',
  )
  if (op === 'settings') {
    const cfg = { ...bank.settings, min: a.min, max: a.max, jackpot: a.jackpot, starting: a.starting }
    validate(cfg)
    Object.assign(bank.settings, cfg)
    bank.save()
    bank.record(u.profile, 0, why + ' · ' + JSON.stringify(cfg), 'configuración', '', actor)
    return
  }
  if (op === 'table') {
    h.control(a.key, a.command, actor, why, Date.now())
    bank.record(u.profile, 0, why, 'mesa ' + a.command, a.key, actor)
    return
  }
  check(typeof a.id === 'string', 'Jugador desconocido')
  const v = h.players.get(a.id),
    p = v?.profile || bank.get(a.id)
  check(p, 'Jugador desconocido')
  let delta = 0
  if (op === 'balance') {
    delta = a.amount
    check(
      Number.isSafeInteger(delta) &&
        delta !== 0 &&
        Math.abs(delta) <= 1e8 &&
        p.chips + delta >= 0 &&
        p.chips + delta <= 1e12,
      'Ajuste fuera de rango o saldo insuficiente',
    )
    check(!v || !busy(v), 'Espera a que termine su apuesta')
    p.chips += delta
  } else if (op === 'rename') {
    const login = validName(a.name)
    check(!v || !v.table, 'El usuario debe dejar la mesa')
    check(!bank.db.prepare('select id from users where login=? and id!=?').get(login, p.id), 'Nombre ocupado')
    bank.db.prepare('update users set name=?,login=? where id=?').run(a.name, login, p.id)
    bank.record(p, 0, why + ' → ' + a.name, 'nombre', '', actor)
    p.name = a.name
    return
  } else {
    check(p.role !== 'admin', 'El creador está protegido')
    if (op === 'block' || op === 'unblock') {
      p.blocked = +(op === 'block')
      bank.db.prepare('update users set blocked=? where id=?').run(p.blocked, p.id)
    } else if (op === 'delete') {
      check(!v || !busy(v), 'Hay una partida pendiente')
      bank.record(p, -p.chips, why, 'eliminación', '', actor)
      revoke(p.id)
      if (v) h.leave(v)
      h.players.delete(p.id)
      bank.db.prepare('delete from users where id=?').run(p.id)
      return
    } else check(false)
    if (op !== 'unblock') revoke(p.id)
  }
  bank.record(p, delta, why, op, '', actor)
}
