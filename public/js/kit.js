import * as T from '/three/three.module.js'
export { T }
export const pi = Math.PI,
  tau = 2 * pi
export function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  p?.add(g)
  g.position.set(x, y, z)
  return g
}
export function texture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function text(c, s, x, y, size, ink = '#ffe6ac', font = 'Georgia') {
  c.fillStyle = ink
  c.font = 'bold ' + size + 'px ' + font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(s, x, y)
}
export function grain(c, w, h, strength = 12) {
  const data = c.getImageData(0, 0, w, h)
  for (let i = 0; i < data.data.length; i += 4) {
    const n = (Math.random() - 0.5) * strength
    for (let j = 0; j < 3; j++) data.data[i + j] += n
  }
  c.putImageData(data, 0, 0)
}
export const basic = (color, props = {}) => new T.MeshBasicMaterial({ color, ...props })
export const lit = (color, props = {}) => new T.MeshStandardMaterial({ color, roughness: 0.65, ...props })
const materials = new Map()
function mat(m) {
  if (typeof m !== 'string') return m
  if (!materials.has(m)) materials.set(m, lit(m))
  return materials.get(m)
}
const cube = new T.BoxGeometry(),
  tube = new T.CylinderGeometry(1, 1, 1, 40),
  sphere = new T.SphereGeometry(1, 20, 16),
  sheet = new T.PlaneGeometry()
export function mesh(p, geo, m, x, y, z, w = 1, h = 1, d = 1) {
  const v = new T.Mesh(geo, mat(m))
  v.position.set(x, y, z)
  v.scale.set(w, h, d)
  p.add(v)
  return v
}
export const box = (p, m, x, y, z, w, h, d) => mesh(p, cube, m, x, y, z, w, h, d)
export const cyl = (p, m, x, y, z, r, h, d = r) => mesh(p, tube, m, x, y, z, r, h, d)
export const ball = (p, m, x, y, z, r, h = r, d = r) => mesh(p, sphere, m, x, y, z, r, h, d)
export function ring(p, m, x, y, z, r, t, d = r) {
  const a = mesh(p, new T.TorusGeometry(r, t, 10, 96), m, x, y, z)
  a.rotation.x = -pi / 2
  a.scale.y = d / r
  return a
}
export const plane = (p, m, x, y, z, w, h, flat = false) => {
  const v = mesh(p, sheet, m, x, y, z, w, h, 1)
  if (flat) v.rotation.x = -pi / 2
  return v
}
export function decal(p, map, x, y, z, w, h, flat = false, light = true) {
  return plane(p, (light ? basic : lit)('#ffffff', { map, transparent: true }), x, y, z, w, h, flat)
}
export const gold = lit('#eab461', { roughness: 0.27, metalness: 0.8 }),
  darkGold = lit('#995022', { roughness: 0.32, metalness: 0.68 }),
  black = lit('#161216', { roughness: 0.31 }),
  leather = lit('#571921', { roughness: 0.4 }),
  light = basic('#ffdf97')
export const timber = lit('#ffffff', {
  map: texture(512, 256, (c, w, h) => {
    c.fillStyle = '#542415'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 600; i++) {
      c.strokeStyle = i % 2 ? '#29080d44' : '#e48a402a'
      c.beginPath()
      const y = Math.random() * h
      c.moveTo(0, y)
      c.bezierCurveTo(150, y + Math.sin(y) * 7, 400, y + 4, 512, y)
      c.stroke()
    }
    grain(c, w, h)
  }),
  roughness: 0.39,
})
const shadowMap = texture(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 5, 64, 64, 64)
  g.addColorStop(0, '#000d')
  g.addColorStop(0.6, '#0008')
  g.addColorStop(1, '#0000')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
const shade = basic('#ffffff', { map: shadowMap, transparent: true, depthWrite: false })
export const shadow = (p, x, y, z, w, d) => plane(p, shade, x, y, z, w, d, true)
export function sign(p, s, x, y, z, w, h, ink = '#f6d79d', bg = '#121514') {
  const map = texture(1024, 180, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, 1024, 180)
    c.strokeStyle = ink
    c.lineWidth = 4
    c.strokeRect(8, 8, 1008, 164)
    text(c, s, 512, 94, Math.min(96, 1500 / s.length), ink)
  })
  return decal(p, map, x, y, z, w, h)
}
export function badge(s, ink = '#ffda91') {
  const map = texture(512, 80, (c) => {
    c.fillStyle = '#090e12ea'
    c.beginPath()
    c.roundRect(2, 2, 508, 76, 32)
    c.fill()
    text(c, s, 256, 43, 38, ink, 'Arial')
  })
  const a = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
  a.scale.set(1.38, 0.22, 1)
  return a
}
// Agrupa la decoración repetida para que cada material pueda dibujarse en una pasada.
export function batch(parent) {
  parent.updateWorldMatrix(true, true)
  const inv = parent.matrixWorld.clone().invert(),
    sets = new Map()
  parent.traverse((o) => {
    if (!o.isMesh || o.material.transparent || o.children.length || o.userData.pick) return
    const k = o.geometry.uuid + o.material.uuid
    if (!sets.has(k)) sets.set(k, [])
    sets.get(k).push(o)
  })
  for (const list of sets.values()) {
    if (list.length < 3) continue
    const inst = new T.InstancedMesh(list[0].geometry, list[0].material, list.length)
    list.forEach((v, i) => {
      inst.setMatrixAt(i, inv.clone().multiply(v.matrixWorld))
      v.removeFromParent()
    })
    parent.add(inst)
  }
}
