export const DENOMS = [1, 5, 25, 100, 500, 1000]
export const WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22,
  18, 29, 7, 28, 12, 35, 3, 26,
]
export const color = (n) => (n === 0 ? '#08744f' : WHEEL.indexOf(n) % 2 ? '#b02530' : '#121b21')
export const tone = (n) => (n === 0 ? 'Verde' : WHEEL.indexOf(n) % 2 ? 'Rojo' : 'Negro')
export const games = {
  roulette: { name: 'Ruleta europea', x: 0, z: -3.6, w: 4.7, d: 1.84, cap: 8 },
  blackjack: { name: 'Blackjack', x: -6, z: -1.6, w: 3.72, d: 2.1, cap: 5 },
  poker: { name: 'Texas Hold’em', x: 6, z: -1.6, w: 4, d: 2.18, cap: 6 },
  slot1: { name: 'Aurora', x: -6, z: 3.55, w: 1.12, d: 1, cap: 1 },
  slot2: { name: 'Regalia', x: 6, z: 3.55, w: 1.12, d: 1, cap: 1 },
}
export const dist = (x, z, g) =>
  Math.hypot(Math.max(0, Math.abs(x - g.x) - g.w / 2), Math.max(0, Math.abs(z - g.z) - g.d / 2))
export const nearby = (x, z) => Object.keys(games).find((k) => dist(x, z, games[k]) < 2.1)
export const suits = '♠♥♦♣'
export const cardName = (c) =>
  c == null ? '▧' : '23456789TJQKA'[c % 13].replace('T', '10') + suits[Math.floor(c / 13)]
export function bjValue(cards) {
  let sum = 0,
    aces = 0
  for (const c of cards)
    if (c != null) {
      let r = c % 13
      if (r === 12) aces++
      sum += r === 12 ? 1 : Math.min(10, r + 2)
    }
  const soft = !!aces && sum <= 11
  return { sum: sum + (soft ? 10 : 0), soft }
}
export const pay = [6, 12, 28, 8, 16, 4],
  symbols = ['◆', 'BAR', '7', '♛', '★', '♠']
export const strips = [
  [0, 1, 4, 5, 2, 3, 1, 5, 4, 0, 3, 5],
  [1, 3, 4, 0, 5, 2, 5, 4, 1, 3, 0, 5],
  [5, 4, 2, 1, 5, 3, 0, 4, 5, 0, 1, 3],
]
export const lines = [
  [0, 0, 0],
  [-1, -1, -1],
  [1, 1, 1],
  [-1, 0, 1],
  [1, 0, -1],
]
export function prize(reels, n, stake, jackpot) {
  let amount = 0,
    wins = []
  lines.slice(0, n).forEach((line, i) => {
    const row = line.map((v, j) => strips[j][(reels[j] + v + 12) % 12])
    const a = row[0]
    const p = row.every((x) => x === a)
      ? a === 2 && i === 0
        ? jackpot
        : pay[a] * stake
      : row[0] === row[1] || row[0] === row[2] || row[1] === row[2]
        ? stake
        : 0
    if (p) wins.push({ line: i + 1, p, row })
    amount += p
  })
  return { amount, wins }
}
// Las mismas coordenadas gobiernan la textura, las intersecciones y la lista autorizada.
export const spots = new Map()
function add(key, nums, x, y, w = 0, h = 0, label = key, fill = '') {
  spots.set(key, { key, nums, x, y, w, h, label, fill, m: 36 / nums.length })
}
const group = (nums, x, y) => add(nums.join('-'), nums, x, y)
const range = (n, start = 1) => Array.from({ length: n }, (_, i) => i + start)
add('0', [0], 0.5, 1.5, 1, 3, '0', color(0))
for (let i = 0; i < 12; i++) {
  let n = 1 + i * 3,
    x = i + 1.5
  for (let j = 0; j < 3; j++) {
    const a = n + j,
      y = 2.5 - j
    add(String(a), [a], x, y, 1, 1, String(a), color(a))
    group(i ? [a - 3, a] : [0, a], x - 0.5, y)
    if (j < 2) {
      group([a, a + 1], x, y - 0.5)
      group(i ? [a - 3, a - 2, a, a + 1] : [0, a, a + 1], x - 0.5, y - 0.5)
    }
  }
  group(range(3, n), x, 3)
  group(i ? range(6, n - 3) : [0, 1, 2, 3], x - 0.5, 3)
}
for (let j = 0; j < 3; j++) {
  add(
    'c' + (j + 1),
    range(12, 0).map((k) => k * 3 + 1 + j),
    13.5,
    2.5 - j,
    1,
    1,
    '2:1',
  )
  add('d' + (j + 1), range(12, 1 + j * 12), 3 + j * 4, 3.5, 4, 1, j + 1 + 'ª DOCENA')
}
;['low', 'even', 'red', 'black', 'odd', 'high'].forEach((k, i) =>
  add(
    k,
    range(36).filter(
      (n) => [n <= 18, n % 2 === 0, tone(n) === 'Rojo', tone(n) === 'Negro', n % 2 === 1, n > 18][i],
    ),
    2 + i * 2,
    4.5,
    2,
    1,
    ['1–18', 'PAR', 'ROJO', 'NEGRO', 'IMPAR', '19–36'][i],
    i === 2 ? color(1) : i === 3 ? color(2) : '',
  ),
)
export function hitSpot(x, y) {
  let best,
    near = 0.235
  for (const s of spots.values()) {
    const dx = Math.abs(s.x - x),
      dy = Math.abs(s.y - y)
    if (s.w && dx <= s.w / 2 && dy <= s.h / 2 && near === 0.235) best = s
    if (!s.w && Math.max(dx, dy) < near) {
      near = Math.max(dx, dy)
      best = s
    }
  }
  return best
}
export const multiplier = (key, n) => (spots.get(key)?.nums.includes(n) ? spots.get(key).m : 0)
