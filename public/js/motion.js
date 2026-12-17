import { WHEEL } from './rules.js'
const tau = 2 * Math.PI,
  step = tau / 37
// Modelo reducido del giro. Unidades radiales en metros, integrador a 120 Hz.
// La bola cae por el plano inclinado al perder el apoyo centrífugo.
export function simulate(seed) {
  const dt = 1 / 120
  let theta = seed.a,
    w = seed.w,
    phi = seed.b,
    v = seed.v,
    r = 0.597,
    dr = 0,
    h = 0,
    dy = 0,
    target = null
  const frames = []
  for (let i = 0; i <= 984; i++) {
    const t = i * dt
    w = Math.max(0, w - seed.f * dt)
    theta += w * dt
    if (target === null) {
      v *= Math.exp(-0.32 * dt)
      phi -= v * dt
      dr += (r * v * v - 5.7 - 3 * dr) * dt
      r += dr * dt
      if (r >= 0.597) {
        r = 0.597
        dr = 0
      }
      if (r < 0.535 && dy === 0 && h === 0) {
        dy = 0.56
        v *= 0.84
      }
      if (r <= 0.449) {
        target = Math.round((phi - theta) / step)
        dy = 0.37
      }
    } else {
      const goal = theta + target * step
      v += ((phi - goal) * 245 - (w + v) * 14) * dt
      // integrador amortiguado de la captura entre dos separadores
      phi -= v * dt
      r += (0.431 - r) * 0.09
    }
    dy -= 9.81 * dt
    h += dy * dt
    if (h < 0) {
      h = 0
      dy = Math.abs(dy) > 0.17 ? -dy * 0.46 : 0
    }
    frames.push([theta, phi, r, h])
  }
  return { frames, result: WHEEL[((target % 37) + 37) % 37] }
}
export function sample(sim, elapsed) {
  const f = Math.min(984, Math.max(0, elapsed * 0.12)),
    i = Math.floor(f)
  return sim.frames[i].map((n, j) => n + ((sim.frames[i + 1]?.[j] ?? n) - n) * (f - i))
}
