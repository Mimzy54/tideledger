// Tideledger match engine: pure rules, no DOM. An open-hand trick duel
// against the harbour-master. Higher effective value wins the trick and
// deals the difference; every card played pushes the shared tide gauge
// toward its owner's quay, and a flooded quay (tide at either end) takes
// 4 hull damage. Winning three tricks with one suit stamps a Ledger
// Entry: +5 damage and mend 2 hull. Low cards (2-4) are bailers: losing
// with one halves the damage and pulls the tide back.
import { SUITS, buildDeck, cardName, effectiveValue, makeRng, suitById } from './cards.js';

export const TIDE_LIMIT = 6;
export const FLOOD_DAMAGE = 4;
export const LEDGER_BONUS = 5;

export function createMatch(seed) {
  const rng = makeRng(seed || 'tideledger');
  const deck = buildDeck(rng);
  const state = {
    seed: seed || 'tideledger', rng, deck, round: 1, tide: 0, over: false, winner: null,
    player: { name: 'You, the Ledger-Keeper', hull: 32, maxHull: 32, hand: [], tricks: 0, suitWins: {}, ledger: 0 },
    foe: { name: 'Harbour-Master Vey', hull: 30, maxHull: 30, hand: [], tricks: 0, suitWins: {}, ledger: 0 },
    discard: [], lastTrick: null, log: ['The harbour bell rings. Both ledgers lie open — every hand face up.'],
  };
  for (let i = 0; i < 5; i++) { state.player.hand.push(deck.pop()); state.foe.hand.push(deck.pop()); }
  sortHand(state.player.hand); sortHand(state.foe.hand);
  return state;
}
export function sortHand(hand) {
  const order = Object.fromEntries(SUITS.map((s, i) => [s.id, i]));
  hand.sort((a, b) => order[a.suit] - order[b.suit] || b.value - a.value);
}
function draw(state, side) { if (state.deck.length) { side.hand.push(state.deck.pop()); sortHand(side.hand); } }
function say(state, line) { state.log.unshift(line); state.log = state.log.slice(0, 6); }

// The harbour-master weighs winning the trick against flooding her own quay.
export function aiChooseCard(state) {
  const foe = state.foe, player = state.player;
  let best = 0, bestScore = -Infinity;
  foe.hand.forEach((card, i) => {
    let score = card.value * 0.6 - card.cost * 1.1;
    for (const p of player.hand) {
      const mine = effectiveValue(card, p), theirs = effectiveValue(p, card);
      score += mine > theirs ? (mine - theirs) * 0.55 : mine === theirs ? 0.4 : -0.8;
    }
    if (state.tide - card.cost <= -TIDE_LIMIT) score -= 9;      // would flood her own quay
    if ((foe.suitWins[card.suit] || 0) === 2) score += 3.2;    // completes a Ledger Entry
    if (card.value <= 4 && player.hand.some((p) => p.value >= 10)) score += 1.6; // bailer vs a queen
    score += state.rng() * 0.9;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return best;
}

export function playTrick(state, playerIndex) {
  if (state.over) return state;
  const playerCard = state.player.hand.splice(playerIndex, 1)[0];
  const foeCard = state.foe.hand.splice(aiChooseCard(state), 1)[0];
  resolveTrick(state, playerCard, foeCard);
  return state;
}

export function bailCard(state, playerIndex) {
  if (state.over) return state;
  const [card] = state.player.hand.splice(playerIndex, 1);
  state.discard.push(card);
  state.tide = Math.sign(state.tide) * Math.max(0, Math.abs(state.tide) - 2);
  say(state, `You bail with the ${cardName(card)} — the tide eases back toward the harbour mouth.`);
  const foeCard = state.foe.hand.splice(aiChooseCard(state), 1)[0];
  state.tide -= foeCard.cost;
  state.discard.push(foeCard);
  say(state, `Vey plays the ${cardName(foeCard)} unopposed and takes the trick.`);
  state.foe.tricks++; state.lastTrick = { player: null, foe: foeCard, note: 'Bailed — Vey takes the trick' };
  checkFlood(state); draw(state, state.player); draw(state, state.foe); advance(state);
  return state;
}

function resolveTrick(state, playerCard, foeCard) {
  const pEff = effectiveValue(playerCard, foeCard), fEff = effectiveValue(foeCard, playerCard);
  state.tide += playerCard.cost - foeCard.cost;
  state.discard.push(playerCard, foeCard);
  let note;
  if (pEff === fEff) {
    note = 'Dead calm — the trick is shared, no hull lost';
    say(state, `${cardName(playerCard)} meets ${cardName(foeCard)}: ${pEff} against ${fEff}. Dead calm.`);
  } else {
    const playerWins = pEff > fEff;
    const winner = playerWins ? state.player : state.foe;
    const loser = playerWins ? state.foe : state.player;
    const winCard = playerWins ? playerCard : foeCard, loseCard = playerWins ? foeCard : playerCard;
    let damage = Math.abs(pEff - fEff);
    if (loseCard.value <= 4) { damage = Math.ceil(damage / 2); state.tide += playerWins ? -1 : 1; }
    winner.tricks++;
    winner.suitWins[winCard.suit] = (winner.suitWins[winCard.suit] || 0) + 1;
    let ledgerLine = '';
    if (winner.suitWins[winCard.suit] % 3 === 0) {
      damage += LEDGER_BONUS; winner.ledger++; winner.hull = Math.min(winner.maxHull, winner.hull + 2);
      ledgerLine = ` Ledger Entry stamped in ${suitById(winCard.suit).name}: +${LEDGER_BONUS} damage, mend 2!`;
    }
    loser.hull -= damage;
    const edge = suitById(winCard.suit).beats === loseCard.suit ? ` (${suitById(winCard.suit).name} beat ${suitById(loseCard.suit).name}, +3)` : '';
    note = `${playerWins ? 'You win' : 'Vey wins'} the trick ${Math.max(pEff, fEff)}–${Math.min(pEff, fEff)} · ${damage} hull damage`;
    say(state, `${cardName(playerCard)} vs ${cardName(foeCard)}${edge} — ${note}.${ledgerLine}`);
  }
  state.lastTrick = { player: playerCard, foe: foeCard, note };
  checkFlood(state); draw(state, state.player); draw(state, state.foe); advance(state);
}

function checkFlood(state) {
  if (state.tide >= TIDE_LIMIT) {
    state.player.hull -= FLOOD_DAMAGE; state.tide = 0;
    say(state, `The tide tops your quay — flood! Your hull takes ${FLOOD_DAMAGE}. The gauge resets.`);
  } else if (state.tide <= -TIDE_LIMIT) {
    state.foe.hull -= FLOOD_DAMAGE; state.tide = 0;
    say(state, `The tide tops Vey's quay — flood! Her hull takes ${FLOOD_DAMAGE}. The gauge resets.`);
  }
}

function advance(state) {
  state.round++;
  const p = state.player, f = state.foe;
  if (p.hull <= 0 || f.hull <= 0 || (p.hand.length === 0 && f.hand.length === 0)) {
    state.over = true;
    state.winner = p.hull === f.hull ? (p.tricks >= f.tricks ? 'player' : 'foe') : p.hull > f.hull ? 'player' : 'foe';
    say(state, state.winner === 'player' ? 'Vey closes her ledger and bows. The harbour is yours.' : 'Your ledger sinks beneath the harbour water.');
  }
}
export function matchScore(state) {
  const p = state.player;
  return Math.max(0, p.tricks * 100 + p.ledger * 250 + Math.max(0, p.hull) * 10 - state.round * 5);
}
