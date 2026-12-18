import { Lobby } from './lobby.js'
import { DealerVoice } from './voice.js'
import { touchControls } from './touch.js'
import { World } from './view.js'
import { UI, $, notify } from './ui.js'
import { nearby } from './rules.js'
import { sound, startSound } from './audio.js'
let socket,
  offset = 0,
  delay = 600,
  last = 0,
  stamp = 0,
  net = 0
function send(type, data = {}) {
  if (socket?.readyState === 1) socket.send(JSON.stringify({ ...data, type }))
  else notify('Sin conexión al servidor')
}
const world = (() => {
  try {
    return new World($('#world'), notify, send, (x, z, yaw) => send('move', { x, z, yaw }))
  } catch (e) {
    $('#entry-error').textContent =
      'Este dispositivo necesita WebGL 2. Prueba otro navegador o activa la aceleración gráfica.'
    $('#entry-error').hidden = false
    $('#connection').textContent = 'Se necesita WebGL 2 · ' + e.message
    throw e
  }
})()
$('#world').addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  notify('Se ha perdido la imagen 3D. Vuelve a cargar la página para continuar.')
})
$('#world').addEventListener('webglcontextrestored', () => location.reload())
const ui = new UI(world, send)
const lobby = new Lobby(send)
const voice = new DealerVoice(world)
const touch = touchControls(ui)
ui.onAudio = () => voice.stop()
function incoming(a) {
  if (a.type === 'rooms') return lobby.list(a.list)
  if (a.type === 'pong') {
    const ms = Date.now() - a.at
    offset = a.now + ms * 0.5 - Date.now()
    last = Date.now()
    $('#connection').textContent = 'Conexión · ' + ms + ' ms'
    return
  }
  if (a.type === 'session') {
    lobby.session(a)
    delay = 600
    return
  }
  if (a.type === 'expired') {
    if (lobby.active) return lobby.reset(a.text, true)
    $('#submit').disabled = false
    if (lobby.pending && a.text.includes('cerrada')) localStorage.removeItem('imperial.key.' + lobby.pending)
    $('#back').hidden = true
    return lobby.error(a.text)
  }
  if (a.type === 'error' || a.type === 'success') {
    if (!ui.s) return lobby.error(a.text)
    notify(a.text)
    return
  }
  if (a.type === 'pos' && ui.s) {
    ui.s.players = a.players
    world.me = a.players.find((v) => v.id === ui.s.profile.id)
    ui.hint()
    return
  }
  if (a.type === 'users') return ui.admin(a.list)
  if (a.type === 'history') return ui.history(a.rows)
  if (a.type !== 'state') return
  if (!ui.s) offset = a.now - Date.now()
  const old = ui.t,
    key = ui.k,
    before = ui.s?.profile.held
  ui.update(a)
  voice.update(ui)
  touch()
  const t = ui.t
  if (key !== ui.k) sound('enter')
  if (t && key === ui.k) {
    if (before !== a.profile.held) sound('chip')
    if (t.phase === 'play' && t.start !== old?.start) sound('card')
    if (t.phase !== old?.phase) {
      if (t.phase === 'spin') sound(ui.k === 'roulette' ? 'wheel' : 'slot')
      if (['deal', 'dealer', 'reveal'].includes(t.phase)) sound('card')
    }
  }
  if (a.notice && stamp !== a.notice.at) {
    stamp = a.notice.at
    if (a.now - stamp < 6000) {
      net = a.notice.net
      if (net > 0) sound('win')
      else if (net < 0) sound('loss')
      notify(
        (net > 0 ? 'Victoria · +' : net < 0 ? 'Pérdida · ' : 'Empate · ') +
          net.toLocaleString('de-DE') +
          ' fichas',
        net > 0,
      )
    }
  }
}
function connect() {
  const ws = (socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play',
  ))
  let timer
  ws.onopen = () => {
    last = Date.now()
    lobby.connect()
    const ping = () => (Date.now() - last > 13000 ? ws.close() : send('ping', { at: Date.now() }))
    ping()
    timer = setInterval(ping, 3000)
  }
  ws.onmessage = (e) => incoming(JSON.parse(e.data))
  ws.onclose = (e) => {
    clearInterval(timer)
    voice.stop()
    $('#submit').disabled = true
    if (e.code === 4001) return lobby.reset('Has abierto la sala en otra pestaña.')
    if (e.code === 4002) return lobby.reset('')
    if (e.code === 4003) return lobby.reset('Perfil desactivado por el administrador.')
    if (e.code === 4004) return lobby.reset('El creador ha cerrado la sala.', true)
    $('#connection').textContent = 'Reconectando…'
    setTimeout(connect, delay)
    delay = Math.min(4500, delay * 1.6)
  }
}
addEventListener('keydown', (e) => {
  startSound()
  if (!ui.s || ui.modal.open || e.target.matches('input,select,textarea') || e.repeat) return
  if (e.code === 'KeyF' && !ui.k) return world.look()
  if (e.code === 'KeyB' && !ui.k) return ui.click({ ui: 'dances' })
  if (e.key === 'Escape') {
    if (world.loose || document.pointerLockElement) return world.releaseLook()
    ui.open('menu')
  }
  if (e.key === 'Enter' && !e.target.matches('button')) {
    e.preventDefault()
    ui.open('chat')
  }
  if (e.code === 'KeyC') ui.cycle()
  if (['KeyE', 'KeyV'].includes(e.code)) {
    if (ui.k) send('leave')
    else {
      const k = nearby(ui.me.x, ui.me.z)
      if (k) send('enter', { key: k, watch: e.code === 'KeyV' })
      else notify('Acércate a una mesa o usa el menú inferior')
    }
  }
  world.keys.add(e.code)
})
addEventListener('keyup', (e) => world.keys.delete(e.code))
addEventListener('blur', () => world.keys.clear())
document.addEventListener('touchend', startSound, { passive: true })
document.addEventListener('click', startSound)
document.addEventListener('pointerdown', () => {
  startSound()
  sound('click')
})
let phaseTime = 0,
  tick = -1
function frame(ms) {
  const time = Date.now() + offset
  if (ui.panel === 'arcade') ui.arcade.draw(time)
  else world.draw(ms, time)
  if (ui.s && ms - phaseTime > 80) {
    voice.tick(time)
    touch()
    ui.info(time)
    phaseTime = ms
    if (ui.t?.phase === 'spin' && !ui.t.paused) {
      const f = (time - ui.t.start) / (ui.t.end - ui.t.start)
      const hit = ui.k === 'roulette' ? Math.floor(60 * (1 - (1 - f) ** 2)) : Math.floor(f * 4)
      if (hit !== tick) {
        sound(ui.k === 'roulette' ? 'ball' : 'slot')
        tick = hit
      }
    }
  }
  requestAnimationFrame(frame)
}
connect()
let moveMs = performance.now()
setInterval(() => {
  const ms = performance.now()
  if (world.me && socket?.readyState === 1) world.input(Math.min(0.1, (ms - moveMs) / 1000), ms)
  moveMs = ms
}, 50)
requestAnimationFrame(frame)
