import { buckets } from './odds.js'
export const gem =
  '<svg viewBox="0 0 40 40"><path fill="#3bf1bd" d="M3 15 11 5h18l8 10-17 20z"/><path fill="#13bfa9" d="M3 15h34L20 35z"/><path fill="#87ffdf" d="M13 15 20 5l7 10-7 20z"/><path fill="#fff" d="M3 15 11 5h9l-7 10z"/><path fill="#41e0d0" d="M20 5h9l-2 10z"/></svg>'
export const bomb =
  '<svg viewBox="0 0 40 40"><path d="M19 18Q24 4 31 9" stroke="#ffd076" stroke-width="3" fill="none"/><circle cx="18" cy="23" r="13" fill="#ff5068"/><circle cx="14" cy="18" r="4" fill="#ffc5b0"/><path d="m31 1 1 5 6-1-4 4 4 4-6-2-2 5-1-6-5-2 6-1z" fill="#ffdf92"/></svg>'
export function paint(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(devicePixelRatio, 2)
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
  }
  const g = canvas.getContext('2d')
  g.setTransform(d, 0, 0, d, 0, 0)
  g.clearRect(0, 0, w, h)
  return { g, w, h }
}
function orb(g, x, y, r, color, glow = 0) {
  g.fillStyle = g.shadowColor = color
  g.shadowBlur = glow
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
  g.shadowBlur = 0
}
export function plinko(canvas, rows, risk, round, age) {
  const { g, w, h } = paint(canvas)
  const dx = (w - 10) / (rows + 1),
    thin = dx < 34,
    bh = thin ? 44 : 32,
    dy = (h - bh - 41) / rows,
    rad = Math.max(2, Math.min(dx * 0.095, dy * 0.23)),
    base = h - bh - 5
  const hits = new Set()
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j <= i + 2; j++)
      orb(g, w / 2 + (j - i / 2 - 1) * dx, 34 + i * dy, rad * 0.68, '#b3c9df', 3)
  }
  // Cada tramo une dos impactos, con velocidad horizontal y gravedad constante.
  for (const [i, path] of (round?.paths || []).entries()) {
    const t = age - i * 100
    if (t < 0) continue
    const step = (t - 230) / 145,
      k = Math.floor(step),
      f = step - k
    if (k >= rows) {
      hits.add(path.reduce((a, b) => a + b, 0))
      continue
    }
    const left = k < 0 ? 0 : path.slice(0, k).reduce((a, b) => a + b, 0) - k / 2
    const x = w / 2 + dx * (left + (k < 0 ? 0 : (path[k] - 0.5) * f))
    const y =
      k < 0 ? 5 + (29 - 1.7 * rad) * (t / 230) ** 2 : 34 - 1.7 * rad + dy * (k + f - 1.8 * f * (1 - f))
    orb(g, x, y, rad * 1.17, i % 2 ? '#ff8b67' : '#ffce5e', 12)
    orb(g, x - rad * 0.32, y - rad * 0.4, rad * 0.4, '#fff8df')
  }
  buckets(rows, risk).forEach((m, i) => {
    const x = w / 2 + (i - rows / 2) * dx,
      win = hits.has(i)
    g.save()
    g.translate(x, base + bh / 2 - (win ? 5 : 0))
    g.fillStyle = win
      ? '#edfff7'
      : m >= 500
        ? '#fd6c90'
        : m >= 200
          ? '#ff9663'
          : m >= 100
            ? '#ffdc76'
            : '#69dfc3'
    g.beginPath()
    g.roundRect(-dx / 2 + 1, -bh / 2, dx - 2, bh, 4)
    g.fill()
    g.fillStyle = '#061520'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '800 ' + (thin ? 11 : 12) + 'px Manrope, sans-serif'
    if (thin) g.rotate(-Math.PI / 2)
    g.fillText(m / 100 + '×', 0, 0, thin ? bh - 5 : dx - 4)
    g.restore()
  })
}
export function graph(canvas, ms, rate, phase) {
  const { g, w, h } = paint(canvas)
  const y0 = h - 22,
    span = Math.max(1.3, rate / 100 - 0.7)
  const scale = Math.max(6800, ms * 1.09)
  const x = (t) => 20 + ((w - 49) * t) / scale,
    y = (t) => y0 - ((h - 64) * (Math.exp(t / 6800) - 1)) / span
  g.lineWidth = 1
  g.strokeStyle = '#98c2f31a'
  g.beginPath()
  for (let a = 20; a < w; a += 32) {
    g.moveTo(a, 0)
    g.lineTo(a, h)
  }
  for (let b = y0; b > 0; b -= 32) {
    g.moveTo(0, b)
    g.lineTo(w, b)
  }
  g.stroke()
  const color = phase === 'end' ? '#ff6384' : '#45efc0'
  g.beginPath()
  for (let i = 0; i <= 100; i++) {
    const t = (i / 100) * ms
    g.lineTo(x(t), y(t))
  }
  g.lineWidth = 3
  g.strokeStyle = color
  g.stroke()
  g.lineTo(x(ms), y0)
  const fill = g.createLinearGradient(0, 0, 0, h)
  fill.addColorStop(0, color + '88')
  fill.addColorStop(1, color + '00')
  g.fillStyle = fill
  g.fill()
  g.save()
  g.translate(x(ms), y(ms))
  if (phase === 'end') {
    for (let i = 0; i < 12; i++) {
      g.rotate(Math.PI / 6)
      orb(g, 10 + (i % 3) * 4, 0, 2, color, 5)
    }
  } else {
    g.rotate(Math.atan2(y(ms + 10) - y(ms), x(10) - x(0)))
    for (const dir of [-1, 1]) {
      g.scale(1, dir)
      g.fillStyle = '#9372ff'
      g.fill(new Path2D('M-3 3 L-12 11 L-10 2 Z'))
    }
    g.fillStyle = '#ffc25c'
    g.fill(new Path2D('M-9 -3 L-20 0 L-9 3 Z'))
    g.fillStyle = '#fff'
    g.fill(new Path2D('M-9 -4 Q4 -8 16 0 Q4 8 -9 4 Z'))
    orb(g, 3, 0, 3, '#493990')
  }
  g.restore()
}
