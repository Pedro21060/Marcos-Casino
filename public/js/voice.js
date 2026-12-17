import { audio, audioContext } from './audio.js'
import { clips, cues, timed } from './dialogue.js'
import { multiplier } from './rules.js'
const tracks = { roulette: 'Ruleta', blackjack: 'Blackjack', poker: 'Poker' }
const buffers = new Map()
const freshAction = (t, old) => t.start !== old.start && !old.paused && t.phase === 'play'
function load(file) {
  const ctx = audioContext()
  if (!ctx) return
  if (!buffers.has(file)) {
    buffers.set(
      file,
      fetch('/audio/' + file + '.mp3')
        .then((r) => {
          if (!r.ok) throw Error('Falta el audio ' + file)
          return r.arrayBuffer()
        })
        .then((data) => ctx.decodeAudioData(data))
        .catch((e) => {
          buffers.delete(file)
          console.warn(e)
        }),
    )
  }
  return buffers.get(file)
}
export class DealerVoice {
  constructor(world) {
    this.world = world
    this.queue = []
    this.version = 0
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop()
    })
  }
  stop() {
    this.version++
    this.queue = []
    this.running = false
    this.source?.stop()
    this.source = null
    this.world.speaker = null
  }
  say(keys, interrupt = true) {
    if (!keys.length || document.hidden || audio.mute || !audio.voice) return
    const ctx = audioContext()
    if (!ctx || ctx.state !== 'running') return
    if (interrupt) this.stop()
    this.queue.push(...keys)
    if (!this.running) this.play()
  }
  async play() {
    const key = this.queue.shift()
    if (!key) {
      this.running = false
      return
    }
    this.running = true
    const version = this.version,
      clip = clips[key]
    const ctx = audioContext(),
      buffer = await load(clip.file)
    if (version !== this.version) return
    if (!buffer || audio.mute || !audio.voice || ctx.state !== 'running') {
      this.stop()
      return
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      now = ctx.currentTime
    source.buffer = buffer
    const duration = Math.min(clip.end, buffer.duration) - clip.start
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(audio.voice * 0.009, now + 0.006)
    gain.gain.setValueAtTime(audio.voice * 0.009, now + duration - 0.018)
    gain.gain.linearRampToValueAtTime(0, now + duration)
    source.connect(gain)
    gain.connect(ctx.destination)
    this.source = source
    this.world.speaker = this.key
    source.onended = () => {
      if (version !== this.version) return
      this.source = null
      this.world.speaker = null
      this.play()
    }
    source.start(now, clip.start, duration)
  }
  update(ui) {
    const k = ui.me.seat >= 0 ? ui.k : null,
      t = ui.t
    if (k !== this.key) {
      this.stop()
      this.key = k
      this.old = null
      this.events = []
    }
    if (!tracks[k] || !t) return
    if (t.paused || audio.mute || !audio.voice) {
      this.stop()
      this.old = t
      return
    }
    if (audioContext()) {
      load(tracks[k])
      load('Reacciones')
    }
    const old = this.old
    const keys = cues(k, t, old, { ...ui.s, winner: multiplier })
    if (k === 'blackjack' && old?.turn && (t.turn !== old.turn || freshAction(t, old))) this.stop()
    if (k === 'poker' && t.phase === 'reveal' && t.street === old?.street && this.queue.length) this.stop()
    this.say(keys, !(k === 'blackjack' && old?.phase === 'deal' && t.phase === 'play'))
    if (t.start !== old?.start || t.phase !== old?.phase || old?.paused) {
      this.events = timed(k, t, ui.me.id).filter(([ms]) => t.end - ui.s.now >= ms - 350)
    }
    this.old = t
  }
  tick(time) {
    if (!this.key || !this.old || this.old.paused || !this.events?.length) return
    const left = this.old.end - time
    while (this.events.length && left <= this.events[0][0]) {
      const [ms, name] = this.events.shift()
      if (ms - left < 650) this.say([name])
    }
  }
}
