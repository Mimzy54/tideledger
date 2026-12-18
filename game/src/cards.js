// Tideledger card definitions: four harbour suits, values 2-11, tide costs,
// the suit-beats-suit cycle, and the seeded deck builder.
export const SUITS = [
  { id: 'anchor', name: 'Anchors', glyph: '⚓', colour: '#e8b64c', beats: 'gale', motto: 'Hold fast' },
  { id: 'lantern', name: 'Lanterns', glyph: '✦', colour: '#ff9d5c', beats: 'anchor', motto: 'Light the way' },
  { id: 'shell', name: 'Shells', glyph: '◉', colour: '#7fe3c3', beats: 'lantern', motto: 'Listen deep' },
  { id: 'gale', name: 'Gales', glyph: '≋', colour: '#8fc7ff', beats: 'shell', motto: 'Blow them home' },
];
const RANKS = { 11: 'Harbour Queen', 10: 'Tide Captain', 9: 'Ferryman', 8: 'Netmender' };
export function suitById(id) { return SUITS.find((s) => s.id === id); }
export function tideCost(value) { return value >= 10 ? 3 : value >= 7 ? 2 : value >= 5 ? 1 : 0; }
export function cardName(card) {
  const suit = suitById(card.suit);
  return RANKS[card.value] ? `${RANKS[card.value]} of ${suit.name}` : `${card.value} of ${suit.name}`;
}
export function makeRng(seedText) {
  let h = 2166136261;
  for (const ch of String(seedText)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return function nextRandom() {
    h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13;
    return ((h >>> 0) % 100000) / 100000;
  };
}
export function buildDeck(rng) {
  const deck = [];
  for (const suit of SUITS) for (let value = 2; value <= 11; value++)
    deck.push({ suit: suit.id, value, cost: tideCost(value), id: `${suit.id}-${value}` });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
export function effectiveValue(card, opposingCard) {
  const suitEdge = suitById(card.suit).beats === opposingCard.suit ? 3 : 0;
  return card.value + suitEdge;
}
