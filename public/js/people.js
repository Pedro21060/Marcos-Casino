import { pi, group, cyl, box, ball, lit, black, gold, badge, shadow, batch } from './kit.js'
export function person(parent, style = 0, seated = false, name = '') {
  const root = group(parent),
    body = group(root, 0, seated ? -0.28 : 0, 0),
    torso = group(body, 0, 0.93, 0)
  const skin = ['#c58a65', '#8a513b', '#e2a983', '#b8704d'][style % 4]
  const coat = ['#1b2029', '#622036', '#133834', '#273449', '#594136'][style % 5]
  const shirt = name ? coat : '#e7ded2',
    hair = ['#211713', '#130f13', '#503226'][style % 3]
  const head = group(torso, 0, 0.685, 0)
  cyl(torso, skin, 0, 0.54, 0, 0.062, 0.15)
  ball(head, skin, 0, 0.02, 0, 0.108, 0.142, 0.112)
  ball(head, skin, 0, -0.041, 0.014, 0.091, 0.092, 0.096)
  ball(head, hair, 0, 0.067, -0.02, 0.116, 0.113, 0.124)
  ball(head, hair, -0.034, 0.112, 0.049, 0.093, 0.052, 0.082).rotation.z = 0.22
  ball(head, skin, 0, -0.023, 0.113, 0.017, 0.032, 0.018)
  if (style % 2) ball(head, hair, 0, 0.049, -0.117, 0.087, 0.088, 0.08)
  let eyes = []
  for (const s of [-1, 1]) {
    ball(head, skin, s * 0.104, 0.002, 0, 0.016, 0.034, 0.023)
    eyes.push(ball(head, '#242020', s * 0.042, 0.003, 0.104, 0.012, 0.007, 0.006))
    box(head, hair, s * 0.042, 0.022, 0.102, 0.041, 0.006, 0.007).rotation.z = s * 0.09
  }
  const lips = ball(head, '#803e37', 0, -0.069, 0.103, 0.026, 0.004, 0.005)
  const vest = group(torso)
  ball(vest, coat, 0, 0.23, 0, 0.215, 0.32, 0.137)
  cyl(vest, coat, 0, 0.09, 0, 0.179, 0.245, 0.125)
  box(vest, shirt, 0, 0.425, 0.087, 0.141, 0.182, 0.047)
  for (const s of [-1, 1]) {
    box(vest, coat, s * 0.101, 0.39, 0.117, 0.077, 0.23, 0.028).rotation.z = -s * 0.32
    if (!name) ball(vest, black, s * 0.024, 0.48, 0.13, 0.033, 0.021, 0.014)
  }
  if (!name) box(vest, gold, 0.12, 0.362, 0.14, 0.074, 0.026, 0.009)
  for (let i = 0; i < 3; i++) ball(vest, gold, 0, 0.295 - i * 0.075, 0.138, 0.008)
  batch(vest)
  const arms = [],
    knees = [],
    legs = []
  for (const s of [-1, 1]) {
    const upper = group(torso, s * 0.211, 0.433, 0)
    ball(upper, shirt, 0, -0.135, 0, 0.074, 0.21, 0.077)
    const fore = group(upper, 0, -0.306, 0)
    ball(fore, shirt, 0, -0.124, 0, 0.056, 0.17, 0.061)
    cyl(fore, coat, 0, -0.248, 0, 0.053, 0.039)
    ball(fore, skin, 0, -0.319, 0, 0.049, 0.085, 0.028)
    ball(fore, skin, -s * 0.039, -0.31, 0.019, 0.016, 0.042, 0.017)
    const thigh = group(body, s * 0.105, 0.9, 0)
    cyl(thigh, black, 0, -0.202, 0, 0.094, 0.448)
    const calf = group(thigh, 0, -0.415, 0)
    cyl(calf, black, 0, -0.2, 0, 0.077, 0.43)
    ball(calf, black, 0, -0.41, 0.054, 0.084, 0.067, 0.143)
    if (seated) {
      thigh.rotation.x = -1.38
      calf.rotation.x = 1.38
    }
    arms.push([upper, fore])
    knees.push(calf)
    legs.push(thigh)
  }
  let label
  if (name) {
    label = badge(name)
    root.add(label)
    label.position.y = seated ? 1.67 : 2.02
  }
  shadow(root, 0, 0.014, 0, 1, 0.73)
  function animate(ms, walk = 0, t = {}, speaking = false) {
    const sec = ms / 1000,
      age = (ms - (t.gesture || 0)) / 1000
    const shuffle =
      (t.phase === 'countdown' && t.end - ms < 2500) ||
      (t.phase === 'open' && t.hands?.length && t.end - ms < 1800)
    const deal =
      t.phase === 'deal' ||
      t.phase === 'reveal' ||
      t.phase === 'dealer' ||
      (t.phase === 'play' && ms - t.dealAt < 1600)
    const signal = age >= 0 && age < 1 ? Math.sin(age * pi) : 0
    const sweep =
      t.phase === 'paid' && ms - t.start < 900 ? Math.sin((Math.max(0, ms - t.start) * pi) / 900) : 0
    const spin = t.phase === 'spin' && ms - t.start < 1700
    const reach = shuffle
      ? 0.6 + 0.17 * Math.sin(sec * 19)
      : deal
        ? 0.55 + 0.4 * Math.sin(sec * 8)
        : spin
          ? 0.9
          : sweep || signal
    head.rotation.y = 0.27 * Math.sin(sec * 1.3) + reach * 0.19
    head.rotation.x = (seated ? 0.21 : 0.045) + 0.04 * Math.sin(sec * 3) + reach * 0.24
    torso.rotation.x = 0.05 + reach * 0.28 + 0.009 * Math.sin(sec * 2)
    torso.rotation.y = reach * Math.sin(sec * 4) * 0.26
    for (const eye of eyes) eye.scale.y = sec % 4 < 0.13 ? 0.001 : 0.007
    lips.scale.y = speaking ? 0.006 + 0.008 * Math.abs(Math.sin(sec * 17)) : 0.004
    lips.scale.x = t.phase === 'paid' ? 0.034 : 0.024
    arms.forEach(([a, b], i) => {
      const swing = (i ? -1 : 1) * Math.sin(sec * 9) * walk
      if (!seated) legs[i].rotation.x = 0.57 * swing
      const stretch = i || shuffle || (t.lastAction === 'split' && signal) ? reach : deal ? 1 - reach : 0.05
      a.rotation.x = -(seated ? 1.01 : !name ? 0.39 : 0.12) - stretch * (seated ? 0.59 : 0.8) - 0.42 * swing
      a.rotation.z = (i ? 1 : -1) * 0.08
      b.rotation.x = (seated ? -0.96 : !name ? -1.12 : -0.18) + stretch * 0.72
      a.rotation.y = (i ? -1 : 1) * (0.16 + stretch * 0.32)
      b.rotation.z = shuffle ? Math.sin(sec * 19 + i * pi) * 0.22 : 0
      if (i && signal) {
        if (t.lastAction === 'stand' || t.lastAction === 'check')
          a.rotation.y += signal * Math.sin(age * 2 * pi)
        if (t.lastAction === 'double' || t.lastAction === 'raise') b.rotation.x -= 0.4 * signal
        if (t.lastAction === 'hit') a.rotation.x += 0.22 * signal * Math.sin(age * 4 * pi)
      }
      if (!name && spin && !i) {
        a.rotation.y = -0.83
        a.rotation.x -= 0.55
        b.rotation.x += 0.43
      }
      if (sweep) a.rotation.y += (i ? -1 : 1) * sweep * 0.53
    })
    if (seated || !name) return
    const elapsed = (ms - (t.emote?.at || 0)) / 1000
    const fade = t.emote ? Math.max(0, Math.min(1, elapsed * 4, (10 - elapsed) * 4)) : 0
    body.position.set(0, 0, 0)
    torso.rotation.z = 0
    knees.forEach((k) => (k.rotation.x = 0))
    if (!fade) return
    const style = t.emote.style,
      beat = elapsed * 2 * pi,
      step = Math.sin(beat),
      pulse = (1 - Math.cos(beat * 2)) / 2,
      robot = Math.tanh(step * 6)
    body.position.x = fade * 0.09 * (style === 'robot' ? robot : step)
    body.position.y = fade * (style === 'shuffle' ? 0.038 : -0.04) * pulse
    torso.rotation.z = -fade * 0.14 * step
    torso.rotation.y += fade * 0.32 * (style === 'robot' ? robot : Math.cos(beat))
    head.rotation.x += fade * pulse * 0.19
    arms.forEach(([upper, fore], i) => {
      const side = i ? 1 : -1,
        lift = Math.max(0, side * step)
      let shoulder, elbow, spread
      if (style === 'disco') {
        shoulder = i ? -0.4 : -0.6
        spread = i ? 1.86 + 0.89 * step : 0.5
        elbow = i ? -0.22 : -1.3
      } else if (style === 'shuffle') {
        shoulder = -0.28 + side * step * 0.85
        spread = 0.28
        elbow = -1.05
      } else if (style === 'robot') {
        shoulder = -0.85 + side * robot * 0.7
        spread = 0.51
        elbow = -1.52 - 0.42 * side * robot
      } else {
        const wave = beat + side * 1.1
        shoulder = -0.55
        spread = 1.6 + Math.sin(wave)
        elbow = -0.72 + 0.52 * Math.cos(wave)
        fore.rotation.z = fade * side * 0.52 * Math.sin(wave - 1)
      }
      upper.rotation.x += (shoulder - upper.rotation.x) * fade
      upper.rotation.z += (side * spread - upper.rotation.z) * fade
      fore.rotation.x += (elbow - fore.rotation.x) * fade
      legs[i].rotation.x -= fade * lift * (style === 'shuffle' ? 0.88 : 0.32)
      knees[i].rotation.x = fade * lift * (style === 'shuffle' ? 1.16 : 0.55)
    })
  }
  return { root, animate, label }
}
