const saved = JSON.parse(localStorage.casinoAudio || '{}')
export const audio = { music: 55, fx: 75, voice: 90, mute: false, ...saved }
let ctx, music, fx
export const audioContext = () => ctx
export function applyAudio() {
  localStorage.casinoAudio = JSON.stringify(audio)
  if (ctx) {
    music.gain.value = audio.mute ? 0 : audio.music * 0.00036
    fx.gain.value = audio.mute ? 0 : audio.fx * 0.0022
  }
}
function tone(hz, len, vol, delay = 0, wave = 'sine', bus = fx, end = hz) {
  const osc = ctx.createOscillator(),
    gain = ctx.createGain(),
    t = ctx.currentTime + delay
  osc.type = wave
  osc.frequency.value = hz
  osc.frequency.exponentialRampToValueAtTime(end, t + len)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.035, len * 0.12))
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
  osc.connect(gain)
  gain.connect(bus)
  osc.start(t)
  osc.stop(t + len)
}
export function startSound() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  if (!window.AudioContext) return
  ctx = new AudioContext()
  music = ctx.createGain()
  fx = ctx.createGain()
  music.connect(ctx.destination)
  fx.connect(ctx.destination)
  applyAudio()
  let beat = 0
  setInterval(() => {
    if (audio.mute || document.hidden) return
    const chord = [
      [110, 164.81, 246.94, 261.63],
      [146.83, 174.61, 220, 329.63],
      [98, 196, 246.94, 329.63],
      [130.81, 164.81, 220, 293.66],
    ][Math.floor(beat / 8) % 4]
    const note = chord[[0, 2, 1, 3, 2, 1, 3, 1][beat % 8]]
    if (beat % 8 === 0) chord.forEach((n) => tone(n, 4, 0.27, 0, 'sine', music))
    tone(note * (beat % 3 ? 1 : 2), 2, 0.35, 0, 'sine', music)
    beat++
  }, 680)
}
export function sound(k) {
  if (!ctx || audio.mute || document.hidden) return
  if (k === 'chip') {
    tone(1320, 0.06, 0.36, 0, 'triangle', fx, 740)
    tone(1680, 0.075, 0.22, 0.043)
  }
  if (k === 'click') tone(520, 0.065, 0.16, 0, 'sine', fx, 350)
  if (k === 'card' || k === 'wheel') {
    const len = k === 'wheel' ? 3.8 : 0.19,
      buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate)
    const a = buf.getChannelData(0)
    for (let i = 0; i < a.length; i++)
      a[i] = (Math.random() - 0.5) * Math.sin((i / a.length) * Math.PI) * 0.52
    const src = ctx.createBufferSource(),
      f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = k === 'wheel' ? 280 : 1900
    src.buffer = buf
    src.connect(f)
    f.connect(fx)
    src.start()
  }
  if (k === 'ball') tone(720, 0.058, 0.18, 0, 'triangle', fx, 320)
  if (k === 'win' || k === 'enter')
    (k === 'win' ? [523, 659, 784, 1046] : [330, 493]).forEach((n, i) => tone(n, 0.52, 0.2, 0.102 * i))
  if (k === 'loss') {
    tone(330, 0.22, 0.13)
    tone(247, 0.3, 0.11, 0.14)
  }
  if (k === 'slot') tone(206, 0.13, 0.24, 0, 'triangle', fx, 102)
}
