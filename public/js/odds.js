export const arcadeGames = { plinko: 'Plinko', mines: 'Minas', crash: 'Crash', dice: 'Dados' }
export const dances = { disco: 'Disco', shuffle: 'Shuffle', robot: 'Robot', wave: 'Ola' }

// Multiplicadores en centésimas. La curva se normaliza con la probabilidad
// binomial de cada casilla, antes de redondear a la baja.
export function buckets(rows, risk) {
  const floor = [55, 30, 10][risk]
  const curve = Array.from({ length: rows + 1 }, (_, i) => (Math.abs(2 * i - rows) / rows) ** (2 + 2 * risk))
  let mean = 0,
    prob = 2 ** -rows
  for (let i = 0; i <= rows; i++) {
    mean += prob * curve[i]
    prob *= (rows - i) / (i + 1)
  }
  return curve.map((x) => Math.floor(floor + ((97 - floor) * x) / mean))
}
export function gems(mines, k) {
  let x = 97
  for (let i = 0; i < k; i++) x *= (25 - i) / (25 - mines - i)
  return k ? Math.floor(x + 1e-6) : 100
}
export const diceOdds = (chance) => Math.floor(9700 / chance)
export const flight = (ms) => Math.min(10000, Math.floor(100 * Math.exp(Math.max(ms, 0) / 6800)))
export const prize = (n, odds) => Math.floor((n * odds) / 100)
export const dropTime = (rows, count) => 230 + rows * 145 + (count - 1) * 100
