import { spots } from './rules.js'
const $ = (s) => document.querySelector(s)
const groups = [
  [1, 'Pleno'],
  [2, 'Caballo'],
  [4, 'Cuadro'],
  [3, 'Calle'],
  [6, 'Seisena'],
  [12, 'Docenas y columnas'],
  [18, 'Sencillas'],
]
// El panel usa los mismos identificadores del tapete 3D y el motor de liquidación.
class BetPad {
  constructor(ui) {
    this.ui = ui
    this.group = 1
  }
  open() {
    const ui = this.ui
    ui.show(
      'pad',
      'Tapete ampliado',
      `<div class="stack">
   <div class="line" id="pad-status"></div>
   ${ui.chips()}
   <select aria-label="Tipo de apuesta" id="kind">${groups.map(([id, name]) => `<option value="${id}" ${this.group === id ? 'selected' : ''}>${name} · ${36 / id - 1} a 1</option>`).join('')}</select>
   <div id="bets"></div>
   <div class="row"><button id="eraser">Quitar ficha</button><button data-ui="close" class="primary">Volver a la mesa</button></div>
  </div>`,
    )
    this.remove = false
    $('#eraser').onclick = (e) => {
      this.remove = !this.remove
      e.target.textContent = this.remove ? 'Quitar · activo' : 'Quitar ficha'
      e.target.classList.toggle('danger', this.remove)
    }
    $('#kind').onchange = (e) => {
      this.group = +e.target.value
      this.grid()
    }
    this.grid()
  }
  grid() {
    const grid = $('#bets')
    grid.replaceChildren()
    grid.style.setProperty('--cols', this.group === 1 ? 6 : this.group === 2 ? 4 : this.group === 4 ? 3 : 2)
    const entries = [...spots.values()]
      .filter((s) => s.nums.length === this.group)
      .sort((a, b) => a.nums[0] - b.nums[0])
    for (const s of entries) {
      const b = document.createElement('button')
      b.dataset.spot = s.key
      b.textContent = s.w ? s.label + (s.key.startsWith('c') ? ' · ' + s.key.at(1) : '') : s.key
      if (s.fill) b.style.backgroundColor = s.fill
      b.onclick = () => this.ui.w.onSpot(s, this.remove)
      b.oncontextmenu = (e) => {
        e.preventDefault()
        this.ui.w.onSpot(s, true)
      }
      grid.append(b)
    }
    this.update()
  }
  update() {
    const { ui } = this
    if (!ui.modal.open || ui.panel !== 'pad') return
    if (ui.k !== 'roulette' || ui.me.seat < 0) {
      ui.modal.close()
      return
    }
    const open = !ui.t.paused && ['open', 'last'].includes(ui.t.phase)
    $('#pad-status').textContent =
      (open ? 'Apuesta abierta' : 'Cerrado') +
      ' · Saldo ' +
      ui.s.profile.chips +
      ' · En juego ' +
      ui.s.profile.held
    ui.modal.querySelectorAll('.chip').forEach((b) => b.classList.toggle('selected', +b.dataset.n === ui.n))
    for (const b of $('#bets').children) {
      b.disabled = !open
      const total = ui.t.bets
        .filter((v) => v.id === ui.me.id && v.spot === b.dataset.spot)
        .reduce((a, v) => a + v.n, 0)
      if (total) b.dataset.placed = total
      else delete b.dataset.placed
    }
  }
}
export function touchControls(ui) {
  ui.pad = new BetPad(ui)
  const world = ui.w,
    stick = $('#stick'),
    knob = stick.firstElementChild
  const reset = () => {
    world.joyX = 0
    world.joyZ = 0
    knob.style.transform = ''
  }
  const slide = (e) => {
    if (!stick.hasPointerCapture(e.pointerId)) return
    const b = stick.getBoundingClientRect()
    let x = (e.clientX - b.left - b.width / 2) / (b.width * 0.32),
      z = (e.clientY - b.top - b.height / 2) / (b.height * 0.32)
    const n = Math.max(1, Math.hypot(x, z))
    world.joyX = x / n
    world.joyZ = z / n
    knob.style.transform = `translate(${world.joyX * b.width * 0.31}px,${world.joyZ * b.height * 0.31}px)`
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    slide(e)
  }
  stick.onpointermove = slide
  stick.onlostpointercapture = reset
  addEventListener('blur', reset)
  for (const [i, b] of [...$('#lift').children].entries()) {
    const key = i ? 'ShiftLeft' : 'Space'
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      world.keys.add(key)
    }
    b.onlostpointercapture = () => world.keys.delete(key)
  }
  const fingers = new Map(),
    canvas = world.canvas
  let start = 0,
    zoom = 1,
    pinching = false
  function distance() {
    const [a, b] = [...fingers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  function gesture(e) {
    if (e.pointerType !== 'touch') return
    if (e.type === 'pointerdown' || e.type === 'pointermove') {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (fingers.size >= 2) {
        if (!pinching) {
          start = distance()
          zoom = world.zoom
          pinching = true
          world.drag = null
        }
        world.zoom = Math.min(1.42, Math.max(0.57, (zoom * start) / Math.max(1, distance())))
      }
    } else fingers.delete(e.pointerId)
    if (pinching) {
      e.stopImmediatePropagation()
      if (!fingers.size) pinching = false
    }
  }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'])
    canvas.addEventListener(type, gesture, true)
  return () => {
    const show =
      !!ui.s &&
      !ui.modal.open &&
      (world.mode === 'free' || !ui.k) &&
      (navigator.maxTouchPoints > 0 || innerWidth < 750)
    if (stick.hidden === show) {
      stick.hidden = !show
      if (!show) reset()
    }
    $('#lift').hidden = !show || world.mode !== 'free'
  }
}
