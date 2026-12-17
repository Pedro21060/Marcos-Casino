import { randomInt } from 'node:crypto'
export function deck(count = 1) {
  const cards = Array.from({ length: count * 52 }, (_, i) => i % 52)
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}
