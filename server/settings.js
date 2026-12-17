import fs from 'node:fs'
export const config = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url)))
export const blackjackRules = { decks: config.decks, hitSoft17: config.hitSoft17, natural: 1.5 }
export const turnMs = config.turnSeconds * 1000
for (const [k, min, max] of [
  ['decks', 2, 8],
  ['turnSeconds', 5, 120],
  ['blackjackSeats', 1, 5],
  ['capacity', 2, 64],
  ['maxRooms', 1, 256],
  ['emptyMinutes', 1, 10080],
]) {
  if (!Number.isInteger(config[k]) || config[k] < min || config[k] > max)
    throw Error('Parámetro fuera de rango en config.json · ' + k)
}
