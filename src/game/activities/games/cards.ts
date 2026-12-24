/** Cards and hands of teen patti. A card is rank * 4 + suit, with rank 0 for the two and 12 for the ace. */
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
export const SUITS = ['♠', '♥', '♣', '♦']

export const HANDS = ['High Card', 'Pair', 'Colour', 'Sequence', 'Pure Sequence', 'Trail'] as const

export function shuffled(random: () => number) {
  const d = Array.from({ length: 52 }, (_, i) => i)
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[d[i], d[j]] = [d[j], d[i]]
  }
  return d
}

/** The kind of a hand, from 0 for a high card to 5 for a trail. */
export function kindOf(cards: readonly number[]) {
  return Math.floor(worth(cards) / 1e6)
}

/** One number that orders every hand of three. */
export function worth(cards: readonly number[]) {
  const [a, b, c] = cards.map(q => q >> 2).sort((x, y) => y - x)
  const flush = cards.every(q => (q & 3) === (cards[0] & 3))
  // Ace, two, three is the second-best run, just below ace, king, queen.
  const low = a === 12 && b === 1 && c === 0
  const run = low ? 11.5 : a - b === 1 && b - c === 1 ? a : -1
  const kind =
    a === b && b === c ? 5 : run >= 0 ? (flush ? 4 : 3) : flush ? 2 : a === b || b === c ? 1 : 0
  const order =
    kind === 3 || kind === 4
      ? run * 200
      : kind === 1
        ? b * 200 + (a === b ? c : a)
        : a * 200 + b * 13 + c
  return kind * 1e6 + order
}

/** How often a hand beats a random one, from 0 to 1, for the bluffers round the mat. */
export function strength(cards: readonly number[]) {
  const v = worth(cards)
  const kind = kindOf(cards)
  if (kind === 0) return (v / (12 * 200 + 11 * 13 + 10)) ** 1.6 * 0.74
  if (kind === 1) return 0.745 + ((v - 1e6) / (12 * 200)) * 0.165
  return [0, 0, 0.93, 0.965, 0.996, 1][kind]
}
