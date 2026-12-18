import { T, pi, group, badge } from './kit.js'
import { interior } from './interior.js'
import { person } from './people.js'
import { games, hitSpot, spots, nearby, dist } from './rules.js'
import { build, seat } from './tables.js'
const V = T.Vector3
export const modes = {
  first: '1ª persona',
  third: '3ª persona',
  free: 'Libre',
  table: 'Mesa',
  close: 'Detalle',
  dealer: 'Crupier',
  film: 'Cine',
}
export const options = Object.assign(
  { quality: navigator.maxTouchPoints ? 0.6 : 0.93, sense: 1, invert: false, keys: 'WASD', pad: false },
  JSON.parse(localStorage.graphics || '{}'),
)
export class World {
  constructor(canvas, notify, action, move) {
    this.canvas = canvas
    this.action = action
    this.move = move
    this.notify = notify
    this.r = new T.WebGLRenderer({
      canvas,
      antialias: !navigator.maxTouchPoints,
      powerPreference: 'high-performance',
    })
    this.scene = new T.Scene()
    this.cam = new T.PerspectiveCamera(51, 1, 0.022, 56)
    this.ray = new T.Raycaster()
    this.mouse = new T.Vector2()
    this.keys = new Set()
    this.yaw = 0
    this.pitch = 0.14
    this.mode = 'first'
    this.avatars = new Map()
    this.zones = {}
    this.time = 0
    this.zoom = 1
    this.pos = new V(0, 0, 3.3)
    interior(this.scene)
    this.ceiling = this.scene.getObjectByName('ceiling')
    for (const [k, g] of Object.entries(games)) {
      const zone = (this.zones[k] = build(this.scene, k))
      const tag = badge(g.name)
      zone.p.add(tag)
      tag.position.set(0, k.startsWith('slot') ? 2.54 : 2.33, 0)
      tag.scale.set(2.35, 0.37, 1)
      zone.tag = tag
    }
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
    canvas.oncontextmenu = (e) => e.preventDefault()
    document.addEventListener('pointerlockchange', () => {
      this.drag = null
      this.loose = false
      if (document.pointerLockElement && (this.locked || this.me?.table)) document.exitPointerLock()
      this.onHover?.()
    })
    document.addEventListener('pointerlockerror', () => this.fallbackLook())
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas && !this.locked) this.turn(e.movementX, e.movementY)
    })
    canvas.onpointerdown = (e) => {
      if (document.pointerLockElement === canvas) return
      this.drag = {
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
        at: performance.now(),
      }
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = (e) => {
      if (document.pointerLockElement === canvas) return
      if (this.loose && e.pointerType === 'mouse' && !this.drag && !this.locked) {
        this.turn(e.movementX, e.movementY)
        return
      }
      const d = this.drag
      if (d && (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || d.moved)) {
        d.moved = true
        if (['first', 'third', 'free'].includes(this.mode)) {
          this.turn(e.clientX - d.lastX, e.clientY - d.lastY)
        }
        d.lastX = e.clientX
        d.lastY = e.clientY
      } else if (e.pointerType !== 'touch') this.pick(e, false)
    }
    canvas.onpointerup = (e) => {
      if (this.drag && !this.drag.moved && (e.button === 0 || e.button === 2)) {
        const remove = e.pointerType === 'touch' && performance.now() - this.drag.at > 450
        this.pick(remove ? { clientX: e.clientX, clientY: e.clientY, button: 2 } : e, true)
      }
      this.drag = null
    }
    canvas.onpointercancel = () => (this.drag = null)
    canvas.onpointerleave = () => this.hover(null)
    canvas.onwheel = (e) => {
      this.zoom = T.MathUtils.clamp(this.zoom + Math.sign(e.deltaY) * 0.08, 0.57, 1.42)
      e.preventDefault()
    }
  }
  turn(x, y) {
    this.yaw += x * 0.004 * options.sense
    this.pitch = T.MathUtils.clamp(
      this.pitch + y * 0.004 * options.sense * (options.invert ? -1 : 1),
      -1.25,
      1.42,
    )
  }
  fallbackLook() {
    if (this.locked || this.me?.table) return
    this.loose = true
    this.onHover?.()
  }
  releaseLook() {
    this.loose = false
    if (document.pointerLockElement) document.exitPointerLock()
    this.onHover?.()
  }
  async look() {
    if (document.pointerLockElement || this.loose) return this.releaseLook()
    if (this.locked || this.me?.table) return
    this.dest = null
    try {
      await this.canvas.requestPointerLock()
    } catch {
      this.fallbackLook()
    }
  }
  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h) return
    const ratio = Math.min(1.6, devicePixelRatio) * options.quality
    if (this.r.getPixelRatio() !== ratio) this.r.setPixelRatio(ratio)
    if (
      this.r.domElement.width !== Math.floor(w * this.r.getPixelRatio()) ||
      this.r.domElement.height !== Math.floor(h * this.r.getPixelRatio())
    )
      this.r.setSize(w, h, false)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
  }
  available() {
    const k = this.me?.table
    return k
      ? ['table', 'close', 'first', 'third', 'free', ...(!k.startsWith('slot') ? ['dealer'] : []), 'film']
      : ['first', 'third', 'free']
  }
  camera(mode) {
    this.zoom = 1
    if (mode === 'free') {
      this.free = this.cam.position.clone()
      const dir = this.cam.getWorldDirection(new V())
      this.yaw = Math.atan2(dir.x, -dir.z)
      this.pitch = -Math.asin(dir.y)
    } else if (mode === 'first' || mode === 'third') {
      this.pitch = this.me?.table ? 0.35 : 0.115
      this.yaw = 0
    }
    this.hover(null)
    this.mode = mode
    this.onCamera?.()
  }
  go(k, chair, watch = false) {
    if (this.me.table === k) {
      this.action('enter', { key: k, seat: chair, watch })
      return
    }
    if (this.me.table) return
    this.keys.clear()
    if (this.mode === 'free') this.camera('first')
    this.dest = { k, chair, watch }
    this.onDestination?.()
  }
  hover(spot) {
    if (this.spot === spot) return
    this.spot = spot
    this.zones.roulette.select(spot)
    this.onHover?.(spot)
  }
  pick(e, click) {
    if (!this.me) return
    const b = this.canvas.getBoundingClientRect()
    this.mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2)
    this.ray.setFromCamera(this.mouse, this.cam)
    const k = this.me.table
    const hits = this.ray.intersectObjects(
      k ? [this.zones[k].p] : Object.values(this.zones).map((v) => v.p),
      true,
    )
    let hit = hits.find((v) => v.object.userData.pick) || hits[0]
    this.hover(null)
    if (!hit) return
    const info = hit.object.userData
    if (k === 'roulette' && info.pick && this.me.seat >= 0) {
      const spot =
        info.pick === 'chip' ? spots.get(info.bet.spot) : hitSpot(hit.uv.x * 14, (1 - hit.uv.y) * 5)
      this.hover(spot)
      if (spot && click)
        this.onSpot(spot, e.button === 2, info.bet?.id === this.me.id ? info.bet.uid : undefined)
      return
    }
    if (!click) return
    if (
      k === 'blackjack' &&
      info.pick === 'stack' &&
      info.owner === this.me.id &&
      this.s.tables[k].phase === 'open'
    ) {
      this.onStack(e.button === 2)
      return
    }
    if (k?.startsWith('slot') && info.pick === 'lines' && this.me.seat >= 0) {
      this.onLines(info.lines)
      return
    }
    if (k?.startsWith('slot') && info.pick === 'spin' && this.me.seat >= 0) {
      this.onSpin()
      return
    }
    let seatId,
      o = hit.object
    while (o) {
      if (o.userData.chair !== undefined) seatId = o.userData.chair
      if (o.userData.zone) {
        if (!k || (this.me.seat === -1 && seatId !== undefined))
          this.go(o.userData.zone, seatId, e.button === 2)
        return
      }
      o = o.parent
    }
  }
  set(s) {
    const was = this.me?.table
    this.s = s
    this.me = s.players.find((v) => v.id === s.profile.id)
    if (!this.entered) {
      this.pos.set(this.me.x, 0, this.me.z)
      this.entered = true
    }
    if (was !== this.me.table) {
      this.dest = null
      this.keys.clear()
      this.hover(null)
      this.releaseLook()
      this.camera(this.me.table ? 'table' : 'first')
    }
  }
  input(dt, ms) {
    const me = this.me
    const pressed = (key) => Number(this.keys.has(key))
    const alt = options.keys === 'ZQSD'
    let dx = pressed('KeyD') + pressed('ArrowRight') - pressed(alt ? 'KeyQ' : 'KeyA') - pressed('ArrowLeft')
    let dz = pressed('KeyS') + pressed('ArrowDown') - pressed(alt ? 'KeyZ' : 'KeyW') - pressed('ArrowUp')
    if (options.pad && !this.locked) {
      const pad = navigator.getGamepads?.()[0]
      if (pad) {
        const val = (i) => (Math.abs(pad.axes[i]) > 0.15 ? pad.axes[i] : 0)
        dx += val(0)
        dz += val(1)
        this.yaw += dt * val(2) * 2
        this.pitch = T.MathUtils.clamp(this.pitch + dt * val(3) * 2, -1.2, 1.4)
      }
    }
    dx += this.joyX || 0
    dz += this.joyZ || 0
    const sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw)
    let x = dx * cos - dz * sin,
      z = dx * sin + dz * cos
    if (dx || dz) this.dest = null
    if (this.mode === 'free') {
      const v = this.free
      v.x = T.MathUtils.clamp(v.x + x * 4 * dt, -10.7, 10.7)
      v.z = T.MathUtils.clamp(v.z + z * 4 * dt, -7.5, 7.5)
      v.y = T.MathUtils.clamp(
        v.y + (pressed('Space') - pressed('ShiftLeft') + Math.sin(this.pitch) * dz) * dt * 3,
        0.21,
        4.99,
      )
      x = z = 0
    }
    if (me.table) return
    if (this.dest) {
      const { k, chair, watch } = this.dest,
        g = games[k]
      if (dist(me.x, me.z, g) < 1.12) {
        this.action('enter', { key: k, seat: chair, watch })
        this.dest = null
        return
      }
      // Ruta sobre una cuadrícula local. El servidor vuelve a validar cada desplazamiento.
      if (!this.dest.path) this.dest.path = pathTo(me, g)
      let path = this.dest.path
      while (path.length && Math.hypot(path[0].x - me.x, path[0].z - me.z) < 0.29) path.shift()
      const goal = path[0] || g
      x = goal.x - me.x
      z = goal.z - me.z
      const n = Math.hypot(x, z) || 1
      x /= n
      z /= n
      this.yaw = Math.atan2(x, -z)
      this.pitch = 0.17
    }
    const dir = x.toFixed(2) + ',' + z.toFixed(2)
    if (ms - this.sent > 125 || !this.sent || (dir !== this.dir && ms - this.sent > 42)) {
      if (x || z || this.dir !== dir || this.yaw !== this.sentYaw) this.move(x, z, this.yaw)
      this.sent = ms
      this.sentYaw = this.yaw
      this.dir = dir
    }
  }
  draw(ms, time) {
    const dt = Math.max(0.001, Math.min(0.1, (ms - this.time) / 1000))
    this.time = ms
    const me = this.me,
      k = me?.table,
      g = games[k],
      s = this.s,
      cam = this.cam

    for (const [key, zone] of Object.entries(this.zones)) {
      zone.p.visible = me
        ? !k || k === key || (this.mode !== 'table' && this.mode !== 'close')
        : key === 'roulette'
      zone.tag.visible = !!me && !k
      if (key.startsWith('slot'))
        for (const obj of zone.p.children)
          if (obj.userData.chair !== undefined)
            obj.visible = key !== k || ['third', 'free'].includes(this.mode)
      zone.animate(s?.tables[key], time, this.speaker === key)
    }
    const f = 1 - Math.exp(-dt * 15)
    if (me) this.pos.lerp(new V(me.x, 0, me.z), f)
    for (const [id, a] of this.avatars)
      if (!s?.players.some((v) => v.id === id && v.table === a.table && v.seat === a.seat)) {
        a.root.removeFromParent()
        this.avatars.delete(id)
      }
    for (const v of s?.players || []) {
      const mine = v.id === me.id
      if (v.table && v.seat < 0) continue
      let a = this.avatars.get(v.id)
      if (!a) {
        a = person(this.scene, 3 + v.name.length, !!v.table, v.name)
        a.table = v.table
        a.seat = v.seat
        this.avatars.set(v.id, a)
        a.root.position.set(v.x, 0, v.z)
      }
      a.root.visible = !(
        (mine || (k?.startsWith('slot') && v.table === k)) &&
        ['first', 'table', 'close', 'dealer', 'film'].includes(this.mode)
      )
      if (!a.root.visible) continue
      if (a.label) a.label.visible = !(k && ['table', 'close', 'dealer'].includes(this.mode))
      if (v.table) {
        const [x, z, r] = seat(v.table, v.seat),
          obj = games[v.table]
        a.root.position.set(obj.x + x, 0, obj.z + z)
        a.root.rotation.y = r
        const table = s.tables[v.table]
        a.animate(table.paused || time, 0, {
          gesture: table.actor === v.id ? table.gesture : 0,
          lastAction: table.lastAction,
        })
      } else {
        const goal = new V(v.x, 0, v.z),
          walk = Math.min(1, a.root.position.distanceTo(goal) * 5)
        a.root.position.lerp(goal, f)
        a.root.rotation.y = pi - (mine ? this.yaw : v.yaw)
        a.animate(time, walk, { emote: v.emote })
      }
    }
    const eye = (x, y, z, tx, ty, tz) => {
      cam.position.set(x, y, z)
      cam.lookAt(tx, ty, tz)
    }
    const mode = this.mode
    for (const a of this.scene.children)
      if (a.name === 'lamp') a.visible = !k || !['close', 'table'].includes(mode)
    let fov = 51 * this.zoom
    if (!me) {
      fov = 35
      eye(-2.39 + Math.cos(ms * 0.00014) * 0.09, 2.13, -2.16, -2.05, 1.05, -3.47)
    } else if (mode === 'free' || !k) {
      const v = mode === 'free' ? this.free : this.pos
      const aim = new V(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        -Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      const origin = v.clone()
      if (mode !== 'free') origin.y = 1.69
      cam.position.copy(origin)
      if (mode === 'third') {
        cam.position.addScaledVector(aim, me.emote ? -2.85 : -2.35)
        if (me.emote) origin.y -= 0.74
        cam.position.y += 0.62
        cam.position.x = T.MathUtils.clamp(cam.position.x, -10.68, 10.68)
        cam.position.z = T.MathUtils.clamp(cam.position.z, -7.53, 7.53)
      }
      cam.lookAt(origin.add(aim))
      if (mode === 'first') fov = 68 * this.zoom
    } else {
      const t = s.tables[k],
        clock = t.paused || time,
        slot = k.startsWith('slot'),
        r = k === 'roulette'
      let a = mode
      if (mode === 'film') {
        if (t.phase === 'spin') a = 'close'
        else if (t.phase === 'deal') a = 'dealer'
        else a = 'orbit'
      }
      const x = g.x,
        z = g.z,
        fit = Math.max(
          1,
          (slot ? (a === 'close' ? 1.1 : 0.58) : r && a === 'close' ? 1.06 : 1.75) / cam.aspect,
        )
      if (a === 'first' || a === 'third') {
        const [sx, sz] = seat(k, Math.max(0, me.seat))
        const angle = Math.atan2(sx, sz) + this.yaw,
          rad = Math.hypot(sx, sz) + (a === 'third' ? 1.32 : 0)
        const y = a === 'first' ? 1.46 : 2.46
        eye(
          x + Math.sin(angle) * rad,
          y,
          z + Math.cos(angle) * rad,
          x,
          (slot ? 1.39 : 0.92) + 0.35 - this.pitch,
          z + (slot ? 0.41 : 0),
        )
        fov = (a === 'first' ? 78 : 59) * this.zoom
      } else if (a === 'dealer') eye(x, 1.83, z + 1.38, x, 1.27, z - 0.99)
      else if (a === 'orbit') {
        let m = Math.sin(clock * 0.00037)
        eye(x + 1.35 * m, slot ? 1.64 : 2.35, z + (slot ? 2.64 : 2.95), x, slot ? 1.3 : 0.95, z)
      } else if (slot) {
        const shake = t.phase === 'spin' ? Math.sin(clock * 0.069) * 0.007 : 0
        eye(
          x + shake,
          a === 'close' ? 1.38 : 1.55,
          z + (a === 'close' ? 0.51 + 1.17 * fit : 0.25 + 2.9 * fit),
          x,
          a === 'close' ? 1.38 : 1.15,
          z + 0.41,
        )
      } else if (a === 'close' && r) {
        eye(x - 1.43, 1.06 + 1.61 * fit, z + 0.92 * fit, x - 1.43, 1.06, z)
      } else {
        const d = (r ? 2.94 : a === 'close' ? 1.83 : 2.67) * fit
        eye(x, 0.92 + d, z + d * (r ? 0.22 : a === 'close' ? 0.18 : 0.52), x, 0.92, z)
      }
    }
    if (fov !== cam.fov) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
    this.ceiling.visible = cam.position.y < 5.12
    this.r.render(this.scene, cam)
  }
}
function pathTo(start, goal) {
  const q = [{ x: start.x, z: start.z, path: [] }],
    seen = new Set()
  for (let i = 0; i < q.length; i++) {
    const p = q[i]
    if (dist(p.x, p.z, goal) < 0.92) return p.path
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const x = p.x + dx * 0.5,
        z = p.z + dz * 0.5,
        key = Math.round(x * 2) + ',' + Math.round(z * 2)
      if (seen.has(key) || Math.abs(x) > 10 || Math.abs(z) > 7) continue
      seen.add(key)
      if (Object.values(games).every((g) => dist(x, z, g) > 0.82))
        q.push({ x, z, path: [...p.path, { x, z }] })
    }
  }
  return []
}
