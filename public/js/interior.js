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
  black,
  leather,
  light,
  timber,
  shadow,
  batch,
} from './kit.js'
function carpet() {
  const tex = texture(512, 512, (c, w, h) => {
    c.fillStyle = '#571627'
    c.fillRect(0, 0, w, h)
    for (let x = 0; x <= w; x += 128)
      for (let y = 0; y <= h; y += 128) {
        c.save()
        c.translate(x, y)
        c.rotate(pi / 4)
        c.strokeStyle = '#995035'
        c.lineWidth = 2
        c.strokeRect(-44, -44, 88, 88)
        c.strokeRect(-38, -38, 76, 76)
        c.fillStyle = '#b17749'
        c.fillRect(-6, -6, 12, 12)
        for (let i = 0; i < 4; i++) {
          c.rotate(pi / 2)
          c.beginPath()
          c.ellipse(20, 0, 9, 4, 0, 0, tau)
          c.stroke()
        }
        c.restore()
      }
    grain(c, w, h, 28)
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(10, 7)
  return lit('#ffffff', { map: tex })
}
export function interior(scene) {
  const p = group(scene)
  scene.background = new T.Color('#180e14')
  scene.fog = new T.FogExp2('#24141b', 0.025)
  scene.add(new T.HemisphereLight('#fff0df', '#b38b85', 1.18))
  const sun = new T.DirectionalLight('#fff0ce', 1.65)
  sun.position.set(3, 8, 4)
  scene.add(sun)
  const env = texture(1024, 512, (c, w, h) => {
    c.fillStyle = '#392521'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 24; i++) {
      c.fillStyle = i % 3 ? '#ffe4a8' : '#e2eefc'
      c.fillRect(i * 43, 75, 8 + (i % 4) * 3, 135 + (i % 5) * 21)
    }
    c.fillStyle = '#f9cd93'
    c.fillRect(0, 60, w, 35)
    c.fillRect(0, 340, w, 8)
  })
  env.mapping = T.EquirectangularReflectionMapping
  scene.environment = env
  plane(p, carpet(), 0, 0, 0, 23, 16, true)
  box(scene, '#21161d', 0, 5.25, 0, 23, 0.12, 16).name = 'ceiling'
  for (const x of [-10.65, -9.6, 9.6, 10.65]) box(p, gold, x, 0.003, 0, 0.033, 0.005, 16)
  for (const z of [-7, 6.85]) box(p, gold, 0, 0.003, z, 22, 0.005, 0.033)
  const panel = lit('#182629'),
    line = basic('#ffbd65')
  for (let j = 0; j < 4; j++) {
    const w = j % 2 ? 16 : 22,
      wall = group(p)
    wall.rotation.y = (j * pi) / 2
    const side = group(wall, 0, 0, j % 2 ? -11 : -8)
    box(side, panel, 0, 2.6, -0.12, w, 5.3, 0.24)
    box(side, timber, 0, 0.54, 0, w, 1.08, 0.12)
    for (const y of [0.12, 0.98, 1.07, 4.27, 4.48, 4.87]) box(side, gold, 0, y, 0.07, w, 0.033, 0.12)
    box(side, line, 0, 4.55, 0.09, w, 0.047, 0.09)
    for (let i = 0; i < Math.round(w / 2); i++) {
      const x = -w / 2 + i * 2 + 1
      box(side, black, x - 1, 2.5, 0.1, 0.25, 5, 0.25)
      for (const dx of [-1.1, -0.9, -0.76, 0.76]) box(side, gold, x + dx, 2.62, 0.12, 0.021, 3, 0.04)
      for (const y of [1.12, 4.12]) box(side, gold, x, y, 0.12, 1.52, 0.022, 0.04)
      if (j === 0 && Math.abs(x) < 3) continue
      const frame = group(side, x, 2.62, 0.09)
      for (const a of [-0.54, 0.54]) box(frame, gold, 0, 0, 0.03, 0.025, 1.8, 0.025).rotation.z = a
      box(frame, black, 0, 0, 0.1, 0.22, 1.32, 0.19)
      cyl(frame, light, 0, 0, 0.21, 0.067, 0.91)
      for (const y of [-0.51, 0.51]) cyl(frame, gold, 0, y, 0.21, 0.085, 0.12)
    }
  }
  sign(p, '♠    C A S I N O    I M P E R I A L    ♠', 0, 2.91, -7.73, 5.2, 0.96)
  for (const x of [-6, 0, 6]) {
    const z = x === 0 ? -3.6 : -1.6
    const glow = new T.PointLight('#ffcb81', 19, 7, 2)
    glow.position.set(x, 3.8, z + 0.35)
    scene.add(glow)
    const lamp = group(scene, x, 0, z)
    lamp.name = 'lamp'
    for (let i = 0; i < 3; i++) {
      const r = 1.48 - i * 0.35,
        y = 4.62 - i * 0.33
      ring(lamp, gold, 0, y, 0, r, 0.051)
      ring(lamp, light, 0, y - 0.06, 0, r, 0.026)
      for (let j = 0; j < 36; j++) {
        const a = (j * tau) / 36
        cyl(lamp, j % 3 === 0 ? light : gold, r * Math.sin(a), y - 0.17, r * Math.cos(a), 0.018, 0.24)
      }
    }
    cyl(lamp, light, 0, 3.87, 0, 0.63, 0.07)
    batch(lamp)
    for (const r of [2.83, 2.9]) ring(p, gold, x, 0.004, z, r, 0.014, 2.28)
  }
  for (const x of [-9.55, 9.55])
    for (const z of [-6.4, 1.1, 6.36]) {
      const pot = group(p, x, 0, z)
      cyl(pot, black, 0, 0.38, 0, 0.38, 0.76)
      cyl(pot, gold, 0, 0.7, 0, 0.405, 0.1)
      shadow(pot, 0, 0.015, 0, 1.6, 1.6)
      for (let i = 0; i < 25; i++) {
        const stem = group(pot, 0, 0.6, 0)
        stem.rotation.y = i * 2.39
        const leaf = ball(
          stem,
          i % 2 ? '#186044' : '#294a24',
          0,
          0.75,
          0.23,
          0.09,
          0.65 + (i % 6) * 0.1,
          0.07,
        )
        leaf.rotation.x = 0.1 + (i % 7) * 0.105
      }
    }
  // Barra de nogal y latón con botellas de vidrio de colores.
  box(p, timber, 0, 0.55, 7.36, 8, 1.1, 0.9)
  box(p, black, 0, 1.14, 7.35, 8.2, 0.12, 1.15)
  for (const y of [0.15, 1.04]) box(p, gold, 0, y, 6.89, 8, 0.04, 0.06)
  for (let i = -16; i <= 16; i++) {
    const x = i * 0.215
    cyl(p, ['#3d1615', '#25503c', '#a36629'][Math.abs(i) % 3], x, 1.39, 7.45, 0.076, 0.38)
    cyl(p, gold, x, 1.64, 7.45, 0.033, 0.13)
    cyl(p, '#f1dab0', x, 1.38, 7.45, 0.077, 0.12)
  }
  batch(p)
}
export function chair(p, x, z, a) {
  const b = group(p, x, 0, z)
  b.rotation.y = a
  shadow(b, 0, 0.012, 0, 0.94, 0.94)
  cyl(b, black, 0, 0.055, 0, 0.29, 0.07)
  cyl(b, gold, 0, 0.26, 0, 0.065, 0.45)
  ring(b, gold, 0, 0.24, 0, 0.2, 0.018)
  cyl(b, leather, 0, 0.51, 0, 0.285, 0.14)
  cyl(b, gold, 0, 0.444, 0, 0.29, 0.022)
  box(b, leather, 0, 0.79, 0.25, 0.49, 0.42, 0.085)
  box(b, gold, 0, 1, 0.25, 0.48, 0.015, 0.09)
  return b
}
