import {
  T,
  pi,
  tau,
  group,
  cyl,
  ring,
  ball,
  box,
  plane,
  texture,
  lit,
  basic,
  grain,
  sign,
  gold,
  darkGold,
  black,
  leather,
  light,
  timber,
  shadow,
  batch,
  decal,
  text,
  mesh,
} from './kit.js'
import {
  games,
  WHEEL,
  color,
  spots,
  hitSpot,
  multiplier,
  cardName,
  DENOMS,
  strips,
  symbols,
} from './rules.js'
import { simulate, sample } from './motion.js'
import { person } from './people.js'
import { chair } from './interior.js'
export const green = lit('#096049', { roughness: 0.96 })
const chipMats = new Map(),
  cards = new Map()
export const chipColors = ['#e1cfae', '#ad2433', '#087f63', '#1d2232', '#694299', '#ae721d']
function chip(p, n, x, y, z, r = 0.047) {
  if (!chipMats.has(n)) {
    const col = chipColors[DENOMS.indexOf(n)]
    const map = texture(128, 128, (c) => {
      c.fillStyle = col
      c.fillRect(0, 0, 128, 128)
      c.translate(64, 64)
      const ink = n === 1 ? '#392c1f' : '#fff2c9'
      c.strokeStyle = ink
      c.lineWidth = 4
      c.beginPath()
      c.arc(0, 0, 47, 0, tau)
      c.stroke()
      c.fillStyle = ink
      for (let i = 0; i < 8; i++) {
        c.rotate(pi / 4)
        c.fillRect(-8, 51, 16, 14)
      }
      text(c, n, 0, 3, n > 500 ? 31 : 39, ink)
    })
    chipMats.set(n, [lit(col), lit('#ffffff', { map }), black])
  }
  return cyl(p, chipMats.get(n), x, y, z, r, 0.016)
}
function pile(p, x, z, amount, handId) {
  const n = DENOMS.filter((n) => n <= amount).at(-1) || 1
  for (let i = 0; i < Math.min(7, Math.ceil(amount / 25)); i++) {
    const obj = chip(p, n, x, 0.937 + 0.016 * i, z, 0.062)
    if (handId) {
      obj.userData.pick = 'stack'
      obj.userData.owner = handId
    }
  }
}
function table(g, k, p) {
  const rect = k === 'roulette',
    w = g.w / 2,
    d = g.d / 2
  const b = group(p)
  shadow(b, 0, 0.013, 0, g.w * 1.6, g.d * 1.68)
  for (const x of [-w * 0.57, w * 0.57]) {
    cyl(b, black, x, 0.41, 0, 0.36, 0.78)
    for (const y of [0.07, 0.65]) cyl(b, gold, x, y, 0, 0.39, 0.066)
  }
  for (const [m, y, h, s] of [
    [timber, 0.76, 0.23, 0],
    [gold, 0.84, 0.042, 0.02],
    [black, 0.873, 0.064, 0],
    [green, 0.908, 0.024, -0.07],
  ]) {
    if (rect) box(b, m, 0, y, 0, (w + s) * 2, h, (d + s) * 2)
    else cyl(b, m, 0, y, 0, w + s, h, d + s)
  }
  if (!rect) {
    ring(b, leather, 0, 0.91, 0, w - 0.048, 0.069, d - 0.038)
    ring(b, gold, 0, 0.921, 0, w * 0.86, 0.007, d * 0.82)
    const logo = texture(1024, 180, (c) =>
      text(c, k === 'poker' ? 'TEXAS HOLD’EM' : 'BLACKJACK    3 : 2', 512, 95, 83, '#d7c886'),
    )
    decal(b, logo, 0, 0.924, -0.265, 1.35, 0.235, true)
    box(b, black, -0.82, 0.983, -0.43, 0.31, 0.115, 0.215)
    for (let i = 0; i < 4; i++)
      box(b, i % 2 ? gold : leather, -0.82, 0.993 + i * 0.014, -0.425, 0.253, 0.011, 0.179)
    for (let i = 0; i < 6; i++) pile(b, 0.57 + i * 0.102, -0.377, 50 + i * 25)
  } else {
    for (const z of [-0.87, 0.87]) box(b, gold, 0, 0.922, z, 4.59, 0.01, 0.018)
    for (const x of [-2.27, 2.27]) box(b, gold, x, 0.922, 0, 0.018, 0.01, 1.75)
  }
  batch(b)
}
export function seat(k, i) {
  if (k.startsWith('slot')) return [0, 0.9, pi]
  if (k === 'roulette') {
    if (i < 6) return [(i - 2.5) * 0.695, 1.31, pi]
    return [i === 6 ? -2.68 : 2.68, 0, i === 6 ? pi / 2 : -pi / 2]
  }
  const a = (i / (games[k].cap - 1) - 0.5) * 3.63
  return [Math.sin(a) * (games[k].w / 2 + 0.24), Math.cos(a) * 1.43, pi + a]
}
function wheel(p) {
  const base = group(p, -1.43, 0.93, 0)
  cyl(base, timber, 0, 0.04, 0, 0.732, 0.08)
  for (const [r, h, t, m] of [
    [0.7, 0.117, 0.045, timber],
    [0.727, 0.124, 0.012, gold],
    [0.657, 0.117, 0.015, gold],
    [0.63, 0.092, 0.02, black],
    [0.552, 0.092, 0.008, gold],
  ])
    ring(base, m, 0, h, 0, r, t)
  cyl(base, black, 0, 0.072, 0, 0.652, 0.044)
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12
    box(base, gold, 0.565 * Math.sin(a), 0.101, -0.565 * Math.cos(a), 0.025, 0.014, 0.025).rotation.y =
      -a + 0.79
  }
  const rotor = group(base)
  const face = texture(1600, 1600, (c) => {
    c.translate(800, 800)
    WHEEL.forEach((n, i) => {
      c.save()
      c.rotate((i * tau) / 37)
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, 800, -pi / 2 - pi / 37, -pi / 2 + pi / 37)
      c.closePath()
      c.fillStyle = color(n)
      c.fill()
      c.strokeStyle = '#e3b861'
      c.lineWidth = 3
      c.stroke()
      text(c, n, 0, -737, 70, '#fff6d7')
      c.restore()
    })
  })
  mesh(rotor, new T.CircleGeometry(0.543, 144), basic('#ffffff', { map: face }), 0, 0.103, 0).rotation.x =
    -pi / 2
  for (let i = 0; i < 37; i++) {
    const a = ((i + 0.5) * tau) / 37
    box(rotor, gold, 0.431 * Math.sin(a), 0.119, -0.431 * Math.cos(a), 0.006, 0.032, 0.091).rotation.y = -a
  }
  for (const r of [0.389, 0.474, 0.543]) ring(rotor, gold, 0, 0.114, 0, r, 0.007)
  cyl(rotor, timber, 0, 0.124, 0, 0.383, 0.05)
  for (const r of [0.14, 0.18, 0.346, 0.37]) ring(rotor, gold, 0, 0.15, 0, r, 0.005)
  for (let j = 0; j < 10; j++)
    cyl(rotor, j === 3 || j === 8 ? gold : timber, 0, 0.155 + j * 0.012, 0, 0.143 - j * 0.011, 0.016)
  for (let i = 0; i < 4; i++) {
    const b = group(rotor)
    b.rotation.y = (i * pi) / 2
    cyl(b, gold, 0, 0.263, 0.102, 0.016, 0.205).rotation.x = pi / 2
    ball(b, gold, 0, 0.263, 0.204, 0.031)
  }
  ball(rotor, gold, 0, 0.277, 0, 0.064)
  batch(rotor)
  const pearl = ball(base, lit('#ffffeb', { roughness: 0.16 }), 0, 0.13, -0.597, 0.027)
  const sh = shadow(base, 0, 0.106, 0, 0.112, 0.112)
  let sim, last
  return (t, time) => {
    if (!t.seed) return
    if (last !== t.seed.b) {
      last = t.seed.b
      sim = simulate(t.seed)
    }
    const [a, b, r, h] = sample(sim, t.phase === 'spin' ? time - t.start : 8200)
    rotor.rotation.y = -a
    pearl.position.set(r * Math.sin(b), 0.132 + h, -r * Math.cos(b))
    sh.position.x = pearl.position.x
    sh.position.z = pearl.position.z
  }
}
export const xy = (x, y) => [0.813 + (x - 7) * 0.196, (y - 2.5) * 0.244]
function board(p) {
  const canvas = texture(1960, 750, () => {}),
    c = canvas.image.getContext('2d')
  const panel = decal(p, canvas, 0.813, 0.926, 0, 0.196 * 14, 0.244 * 5, true)
  panel.userData.pick = 'board'
  let hover = null,
    last = '',
    betList = new Map()
  function update(t, time) {
    const show = ['paid', 'result'].includes(t.phase)
    const stamp = hover?.key + ' ' + (show ? t.result : '')
    if (last !== stamp) {
      last = stamp
      c.clearRect(0, 0, 1960, 750)
      c.fillStyle = '#085a42'
      c.fillRect(0, 0, 1960, 750)
      for (const s of spots.values())
        if (s.w) {
          const x = (s.x - s.w / 2) * 140,
            y = (s.y - s.h / 2) * 150,
            w = s.w * 140,
            h = s.h * 150
          if (s.fill) {
            c.fillStyle = s.fill
            c.fillRect(x, y, w, h)
          }
          const glow = hover === s || (s.nums.length === 1 && hover?.nums.includes(s.nums[0]))
          c.strokeStyle = glow ? '#ffffff' : show && multiplier(s.key, t.result) ? '#ffe23c' : '#f0d7a4'
          c.lineWidth = glow || (show && multiplier(s.key, t.result)) ? 13 : 3
          c.strokeRect(x + 2, y + 2, w - 4, h - 4)
          if (glow) {
            c.fillStyle = '#ffde6180'
            c.fillRect(x, y, w, h)
          }
          text(c, s.label, s.x * 140, s.y * 150, s.nums.length === 1 ? 73 : 44, '#fff6db')
        }
      if (hover) {
        c.fillStyle = '#ffe696'
        c.beginPath()
        c.arc(hover.x * 140, hover.y * 150, 13, 0, tau)
        c.fill()
      }
      canvas.needsUpdate = true
    }
    const levels = {},
      present = new Set()
    for (const b of t.bets) {
      present.add(b.uid)
      const s = spots.get(b.spot),
        [x, z] = xy(s.x, s.y)
      let o = betList.get(b.uid)
      if (!o) {
        o = chip(p, b.n, x, 0.94, z)
        betList.set(b.uid, o)
        o.userData.pick = 'chip'
        o.userData.bet = b
      }
      const l = levels[b.spot] || 0
      levels[b.spot] = l + 1
      const f = Math.min(1, Math.max(0, 1 - (time - b.at) / 430))
      const out = t.phase === 'paid' ? Math.max(0, Math.min(1, (time - t.start) / 650)) : 0
      o.visible = out < 1
      o.userData.pick = out ? '' : 'chip'
      o.position.set(
        x + (s.w ? 0.036 : 0),
        0.936 + Math.min(l, 14) * 0.017 + 0.43 * f + 0.3 * Math.sin(out * pi),
        z + f * 0.42 + (s.w ? 0.049 : 0) + out * (multiplier(b.spot, t.result) ? 0.86 : -0.86),
      )
      o.rotation.x = f * 0.3
    }
    for (const [id, o] of betList)
      if (!present.has(id)) {
        o.userData.pick = ''
        o.position.y += 0.036
        o.position.z += 0.075
        if (o.position.y > 1.45) {
          o.removeFromParent()
          betList.delete(id)
        }
      }
  }
  return { update, select: (s) => (hover = s) }
}
function playingCard(parent, v, x, z, time, delay) {
  if (!cards.has(v)) {
    const map = texture(256, 364, (c) => {
      c.fillStyle = '#fff9e6'
      c.fillRect(0, 0, 256, 364)
      if (v == null) {
        c.fillStyle = '#621126'
        c.fillRect(10, 10, 236, 344)
        for (let i = 24; i < 255; i += 24)
          for (let j = 25; j < 350; j += 24) text(c, '♦', i, j, 15, '#edc576')
        return
      }
      const ink = v >= 13 && v < 39 ? '#b01623' : '#101622',
        s = cardName(v)
      for (let i = 0; i < 2; i++) {
        text(c, s.slice(0, -1), 42, 46, 63, ink)
        text(c, s.slice(-1), 42, 102, 49, ink)
        c.translate(256, 364)
        c.rotate(pi)
      }
      text(c, s.slice(-1), 128, 182, 145, ink)
    })
    cards.set(v, basic('#ffffff', { map }))
  }
  const g = group(parent)
  box(g, '#e1d7bc', 0, 0, 0, 0.156, 0.006, 0.22)
  plane(g, cards.get(v), 0, 0.0036, 0, 0.156, 0.22, true)
  box(g, leather, 0, -0.0037, 0, 0.149, 0.001, 0.211)
  g.userData.anim = { x, z, time: time + delay }
  return g
}
function hands(p, k) {
  const community = group(p),
    stacks = group(p)
  // Los dorsos del mazo se animan antes del reparto, sin conocer el orden de las cartas.
  const halves = [-1, 1].map((side) => {
    const g = group(p)
    for (let j = 0; j < 7; j++) box(g, j % 2 ? '#e7d8b7' : leather, 0, j * 0.006, 0, 0.154, 0.006, 0.218)
    const top = playingCard(g, null, 0, 0, 0, 0)
    top.position.y = 0.045
    return { g, side }
  })
  let collectAt = 0,
    placedAt = 0
  let previous = '',
    shown = new Map(),
    stackKey = ''
  return (t, time) => {
    const mixing =
      (t.phase === 'countdown' && t.end - time < 2500) ||
      (t.phase === 'open' && t.hands.length > 0 && t.end - time < 1800)
    for (const { g, side } of halves) {
      g.visible = !!mixing
      if (mixing) {
        const cycle = (t.end - time) * 0.012
        g.position.set(side * (0.12 + 0.043 * Math.sin(cycle)), 1.002 + 0.046 * Math.cos(cycle + side), -0.7)
        g.rotation.set(0.16 * Math.sin(cycle), side * 0.27, 0.21 * side * Math.cos(cycle))
      }
    }
    const signature = JSON.stringify([t.hands.map((h) => h.cards), t.dealer, t.board, t.round])
    if (previous !== signature) {
      previous = signature
      const old = shown
      shown = new Map()
      let j = 0
      function place(hand, x, z, index, scale = 1) {
        const spacing = Math.min(0.172, (index === 'center' ? 0.89 : 0.39) / Math.max(1, hand.length - 1))
        hand.forEach((v, i) => {
          const id = [t.round, index, i, v].join('.')
          const a = x + (i - (hand.length - 1) / 2) * spacing * scale
          const item = old.get(id) || playingCard(community, v, a, z, t.start, j++ * 105)
          item.scale.setScalar(scale)
          item.userData.anim.x = a
          item.userData.anim.z = z
          item.userData.anim.layer = i
          shown.set(id, item)
          old.delete(id)
        })
      }
      place(t.dealer || t.board || [], 0, k === 'poker' ? 0 : -0.475, 'center')
      t.hands.forEach((h, i) => {
        const step = Math.min(0.52, 2.86 / t.hands.length)
        const x = (i - (t.hands.length - 1) / 2) * step
        place(h.cards, x, 0.5 - x * x * 0.21, h.id + '-' + i, Math.min(1, step / 0.44))
      })
      for (const item of old.values()) item.removeFromParent()
    }
    for (const item of shown.values()) {
      const a = item.userData.anim,
        f = Math.min(1, Math.max(0, (time - a.time) / 435))
      item.position.set(
        -0.82 + (a.x + 0.82) * f,
        0.94 + a.layer * 0.009 + 0.15 * (1 - f) + 0.21 * Math.sin(f * pi),
        -0.43 + (a.z + 0.43) * f,
      )
      item.rotation.x = (1 - f) * pi
    }
    const st = t.hands.map((h) => h.id + ':' + h.bet).join('/') + '-' + t.pot
    if (t.phase === 'paid') {
      const f = Math.min(1, Math.max(0, (time - t.start) / 740))
      stacks.position.set(0, 0.15 * Math.sin(pi * f), -0.93 * f)
      stacks.visible = f < 1
      return
    }
    if (!t.hands.length && stacks.children.length) {
      collectAt ||= time
      const f = Math.min(1, (time - collectAt) / 380)
      stacks.position.set(0, 0.1 * f, f * 0.52)
      if (f < 1) return
    }
    if (stackKey !== st) {
      stackKey = st
      stacks.clear()
      stacks.visible = true
      collectAt = 0
      placedAt = t.gesture || t.start || time
      if (t.phase !== 'paid')
        t.hands.forEach((h, i) => {
          let x = (i - (t.hands.length - 1) / 2) * Math.min(0.52, 2.86 / t.hands.length)
          if (h.bet) pile(stacks, x, 0.71 - x * x * 0.22, h.bet, k === 'blackjack' ? h.id : null)
        })
      if (t.pot) pile(stacks, -0.62, 0, t.pot)
    }
    const placing = Math.max(0, 1 - (time - placedAt) / 360)
    stacks.position.set(0, 0.2 * placing, 0.22 * placing)
  }
}
function slot(p, k) {
  const alt = k === 'slot2',
    finish = alt ? leather : lit('#103544')
  shadow(p, 0, 0.02, 0, 2, 1.68)
  box(p, black, 0, 1, -0.13, 1.14, 2, 0.61)
  box(p, finish, 0, 0.51, 0.23, 1.12, 1, 0.46)
  for (const s of [-1, 1]) {
    box(p, gold, s * 0.556, 1.08, 0.16, 0.06, 2.14, 0.36)
    box(p, light, s * 0.554, 1.08, 0.344, 0.021, 1.99, 0.018)
  }
  box(p, finish, 0, 1.935, 0.26, 1.09, 0.45, 0.2)
  sign(p, alt ? '♛   REGALIA   ♛' : '♦   AURORA   ♦', 0, 1.999, 0.374, 1.04, 0.19)
  if (alt) {
    ball(p, gold, 0, 2.177, 0, 0.54, 0.24, 0.14)
    ball(p, leather, 0, 2.174, 0.04, 0.5, 0.21, 0.13)
    for (let i = 0; i < 13; i++) {
      const a = (pi * i) / 12
      ball(p, light, 0.455 * Math.cos(a), 2.168 + 0.177 * Math.sin(a), 0.177, 0.018)
    }
    for (const side of [-1, 1]) {
      cyl(p, gold, 0.645 * side, 0.86, 0.05, 0.083, 1.72)
      ball(p, light, 0.645 * side, 1.74, 0.05, 0.084)
    }
    const handle = group(p, 0.742, 1.06, 0.051)
    cyl(handle, gold, 0, 0.188, 0, 0.03, 0.38)
    ball(handle, leather, 0, 0.412, 0, 0.082).userData.pick = 'spin'
    p.userData.lever = handle
  } else box(p, light, 0, 2.176, 0.01, 1.17, 0.053, 0.51)
  box(p, gold, 0, 1.375, 0.211, 1.065, 0.75, 0.112)
  box(p, black, 0, 1.375, 0.267, 1.046, 0.706, 0.019)
  const rollers = []
  const shine = basic('#ffdc83')
  for (let i = 0; i < 3; i++) {
    const material = basic('#ffffff', {
      map: texture(256, 12 * 196, (c) => {
        for (let j = 0; j < 12; j++) {
          const v = strips[i][j],
            y = j * 196
          c.fillStyle = '#fff3d4'
          c.fillRect(0, y, 256, 196)
          c.fillStyle = '#c2a678'
          c.fillRect(0, y, 256, 3)
          text(
            c,
            symbols[v],
            128,
            y + 104,
            v === 1 ? 89 : 149,
            ['#248875', '#1e2133', '#ad1c22', '#b17c13', '#913551', '#101c21'][v],
          )
        }
      }),
    })
    const a = group(p, (i - 1) * 0.34, 1.375, 0.108)
    // Banda de doce caras cilíndricas. Las filas vecinas definen las otras líneas de pago.
    for (let j = 0; j < 12; j++) {
      const geo = new T.PlaneGeometry(0.317, 0.222)
      const uv = geo.attributes.uv
      for (let n = 0; n < 4; n++) uv.setY(n, (11 - j + uv.getY(n)) / 12)
      const b = group(a)
      b.rotation.x = (j * pi) / 6
      mesh(b, geo, material, 0, 0, 0.408)
    }
    rollers.push(a)
  }
  for (let s of [-1, 1]) {
    box(p, finish, 0, 1.375 + s * 0.41, 0.441, 1.09, 0.208, 0.186)
    box(p, gold, 0, 1.375 + s * 0.311, 0.531, 1.06, 0.02, 0.025)
    box(p, shine, s * 0.501, 1.375, 0.539, 0.058, 0.026, 0.016)
  }
  box(p, black, 0, 0.955, 0.49, 1.16, 0.11, 0.44)
  const button = cyl(p, lit('#d32721', { emissive: '#640908' }), 0.315, 1.037, 0.604, 0.097, 0.055)
  button.userData.pick = 'spin'
  for (let i = 0; i < 3; i++) {
    const lineButton = box(p, gold, i * 0.163 - 0.4, 1.028, 0.621, 0.127, 0.039, 0.096)
    lineButton.userData.pick = 'lines'
    lineButton.userData.lines = 1 + i * 2
    sign(p, String(1 + i * 2), i * 0.163 - 0.4, 0.945, 0.716, 0.137, 0.064)
  }
  sign(p, alt ? '♛    REGALIA    ♛' : '♦    AURORA    ♦', 0, 0.625, 0.469, 0.91, 0.165)
  for (const s of [-1, 1]) box(p, gold, s * 0.481, 0.448, 0.464, 0.014, 0.77, 0.011)
  sign(p, 'SPIN', 0.317, 0.945, 0.716, 0.254, 0.069)
  return (t, time) => {
    const f = t.phase === 'spin' ? Math.min(1, (time - t.start) / 3100) : 1
    rollers.forEach((a, i) => {
      const to = t.reels[i],
        from = t.from?.[i] ?? to
      const d = Math.min(1, Math.max(0, f * (1.55 - i * 0.275)))
      a.rotation.x = (-pi / 6) * (to + (24 + to - from) * (Math.pow(1 - d, 2) * -1))
    })
    if (alt) p.userData.lever.rotation.x = 0.32 + Math.sin(Math.min(1, Math.max(0, f) * 5) * pi) * 1.24
    button.position.y = 1.037 - (f < 0.12 ? 0.035 : 0)
    button.material.emissiveIntensity = t.win > t.cost ? 2 + Math.sin(time / 94) : 0.65
    const flash = t.phase === 'paid' && time - t.start < 2200
    shine.color.set(
      flash ? (t.win > t.cost ? '#4bffad' : t.win === t.cost ? '#ffdc83' : '#ef6652') : '#ffdc83',
    )
    if (flash) shine.color.multiplyScalar(0.75 + 0.25 * Math.sin(time / 68))
    p.position.y = f < 0.91 ? 0.003 * Math.sin(time / 17) : 0
  }
}
export function build(scene, k) {
  const g = games[k],
    p = group(scene, g.x, 0, g.z)
  p.userData.zone = k
  const isSlot = k.startsWith('slot')
  let spin, boardObj, update
  if (isSlot) update = slot(p, k)
  else {
    table(g, k, p)
    if (k === 'roulette') {
      spin = wheel(p)
      boardObj = board(p)
    } else update = hands(p, k)
  }
  const dealer = isSlot ? null : person(p, ['roulette', 'poker', 'blackjack'].indexOf(k), k !== 'roulette')
  if (dealer) {
    dealer.root.position.set(k === 'roulette' ? -0.46 : 0, 0, -g.d * 0.5 - 0.17)
    if (k !== 'roulette') chair(p, 0, -g.d * 0.5 - 0.26, pi)
  }
  for (let i = 0; i < g.cap; i++) {
    const [x, z, a] = seat(k, i)
    const chairObj = chair(p, x, z, a + pi)
    chairObj.userData.chair = i
  }
  return {
    p,
    select: boardObj?.select,
    animate(t, time, speaking) {
      if (!t) t = { reels: [0, 1, 2], hands: [], bets: [], start: 0 }
      const at = t.paused || time
      dealer?.animate(at, 0, t, speaking)
      spin?.(t, at)
      boardObj?.update(t, at)
      update?.(t, at)
    },
  }
}
