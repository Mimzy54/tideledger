// Tideledger presentation: renders the harbour table from engine state,
// wires mouse and keyboard play, stages deterministic screenshot scenes
// (?shot=title|table|win|loss&seed=...), and keeps a best score locally.
import { SUITS, cardName, suitById, tideCost } from './cards.js';
import { TIDE_LIMIT, bailCard, createMatch, matchScore, playTrick } from './engine.js';
import * as sfx from './audio.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let state = createMatch(params.get('seed') || `harbour-${Date.now() % 100000}`);
let selected = 0, soundOn = true, started = false;

function cardElement(card, className, keyHint) {
  const suit = suitById(card.suit), el = document.createElement('div');
  el.className = `card ${className}`;
  el.title = `${cardName(card)} — tide cost ${card.cost}`;
  el.innerHTML = `<div class="corner" style="color:${suit.colour === '#e8b64c' ? '#8a6420' : suit.colour}">${card.value}<br>${suit.glyph}</div>
    <div class="cost" title="Tide cost">≋ ${card.cost}</div>
    <div class="bigsuit" style="color:${suit.colour}">${suit.glyph}</div>
    <div class="cname">${cardName(card)}</div>
    <div class="corner br" style="color:${suit.colour === '#e8b64c' ? '#8a6420' : suit.colour}">${card.value}<br>${suit.glyph}</div>
    ${keyHint ? `<div class="keyhint">${keyHint}</div>` : ''}`;
  return el;
}
function emptySlot(label) {
  const el = document.createElement('div');
  el.className = 'card trickslot empty'; el.textContent = label; return el;
}
function renderHand(container, hand, className, clickable) {
  container.replaceChildren(...hand.map((card, i) => {
    const el = cardElement(card, className + (clickable && i === selected ? ' selected' : ''), clickable ? i + 1 : '');
    if (clickable) el.addEventListener('click', () => { selected = i; render(); });
    el.addEventListener('dblclick', () => { if (clickable) doPlay(); });
    return el;
  }));
}
function renderHull(prefix, side) {
  $(`${prefix}hull`).textContent = Math.max(0, side.hull);
  const bar = $(`${prefix}hullbar`);
  bar.style.width = `${Math.max(0, (side.hull / side.maxHull) * 100)}%`;
  bar.classList.toggle('low', side.hull <= 9);
}
function renderTideGauge() {
  const pct = ((state.tide + TIDE_LIMIT) / (2 * TIDE_LIMIT)) * 100;
  $('tidemarker').style.left = `calc(${pct}% - 4px)`;
  const water = $('tidewater');
  water.style.left = state.tide < 0 ? `${pct}%` : '50%';
  water.style.width = `${Math.abs(pct - 50)}%`;
  $('tidevalue').textContent = state.tide === 0
    ? 'Tide 0 — harbour calm'
    : `Tide ${state.tide > 0 ? '+' : ''}${state.tide} — water ${state.tide > 0 ? 'rising against YOUR quay' : "rising against VEY'S quay"} (${TIDE_LIMIT - Math.abs(state.tide)} to flood)`;
}
function renderLedgerStamps() {
  $('stamps').innerHTML = SUITS.map((suit) => {
    const wins = state.player.suitWins[suit.id] || 0, progress = wins % 3;
    return `<span class="stamp ${progress === 0 && wins === 0 ? 'dim' : ''}" style="border-color:${suit.colour}">${suit.glyph} ${suit.name} ${'●'.repeat(progress)}${'○'.repeat(3 - progress)}${wins >= 3 ? ' ✓' : ''}</span>`;
  }).join('') + `<div style="font-size:13px;color:#9fd3bf;margin-top:2px">Your entries: ${state.player.ledger} · Vey's: ${state.foe.ledger} — 3 trick-wins in a suit stamps +5 damage, mend 2.</div>`;
  $('suitcycle').innerHTML = '<b style="color:#ffe9a8">Suit edge (+3):</b><br>' +
    SUITS.map((s) => `<span style="color:${s.colour}">${s.glyph} ${s.name}</span> beat ${suitById(s.beats).name}`).join('<br>');
}
function render() {
  selected = Math.min(selected, Math.max(0, state.player.hand.length - 1));
  $('roundnum').textContent = state.round;
  $('trickscore').textContent = `${state.player.tricks} – ${state.foe.tricks}`;
  $('deckcount').textContent = state.deck.length;
  $('score').textContent = matchScore(state);
  renderHull('player', state.player); renderHull('foe', state.foe);
  renderHand($('foehand'), state.foe.hand, 'foe-card', false);
  renderHand($('playerhand'), state.player.hand, 'player-card', true);
  renderTideGauge(); renderLedgerStamps();
  const trick = state.lastTrick;
  $('trickfoe').replaceChildren(trick?.foe ? cardElement(trick.foe, 'trickslot') : emptySlot("Vey's card"));
  $('trickplayer').replaceChildren(trick?.player ? cardElement(trick.player, 'trickslot') : emptySlot('Your card'));
  $('tricknote').textContent = trick ? trick.note : 'Pick a card from your hand to open the trick.';
  $('log').innerHTML = state.log.map((line) => `<p>${line}</p>`).join('');
  $('playbtn').disabled = $('bailbtn').disabled = state.over || !started;
  if (state.over) showEndScreen();
}
function showEndScreen() {
  const won = state.winner === 'player', best = Number(localStorage.getItem('tideledger-best') || 0);
  const score = matchScore(state);
  if (won && score > best) localStorage.setItem('tideledger-best', String(score));
  $('endtitle').textContent = won ? '⚓ VICTORY' : '≋ SUNK';
  $('endsubtitle').textContent = won
    ? 'HARBOUR-MASTER VEY CLOSES HER LEDGER AND BOWS'
    : 'YOUR LEDGER SLIPS BENEATH THE HARBOUR WATER';
  $('endstats').innerHTML = `Rounds sailed: <b>${state.round - 1}</b> · Tricks won <b>${state.player.tricks}–${state.foe.tricks}</b> · ` +
    `Ledger Entries stamped: <b>${state.player.ledger}</b><br>Your hull: <b>${Math.max(0, state.player.hull)}</b> · Vey's hull: <b>${Math.max(0, state.foe.hull)}</b> · ` +
    `Final score: <b>${score}</b> · Best: <b>${Math.max(best, won ? score : 0)}</b>`;
  $('endoverlay').hidden = false;
}
function announceSounds(before) {
  if (state.log.some((l) => l.includes('flood')) && !before.some((l) => l.includes('flood'))) sfx.soundFlood();
  else if (state.log[0]?.includes('Ledger Entry')) sfx.soundLedgerStamp();
  else if (state.lastTrick?.note.startsWith('You win')) sfx.soundTrickWin();
  else if (state.lastTrick?.note.startsWith('Vey wins')) sfx.soundTrickLoss();
}
function doPlay() {
  if (!started || state.over || !state.player.hand.length) return;
  const before = [...state.log]; sfx.soundCardPlay();
  playTrick(state, selected); selected = 0; announceSounds(before); render();
}
function doBail() {
  if (!started || state.over || !state.player.hand.length) return;
  const before = [...state.log]; bailCard(state, selected); selected = 0; announceSounds(before); render();
}
function newDuel() {
  state = createMatch(`harbour-${Date.now() % 100000}`); selected = 0; started = true;
  $('titleoverlay').hidden = true; $('endoverlay').hidden = true; sfx.soundHarbourBell(); render();
}
$('playbtn').addEventListener('click', doPlay);
$('bailbtn').addEventListener('click', doBail);
$('startbtn').addEventListener('click', newDuel);
$('againbtn').addEventListener('click', newDuel);
$('newbtn').addEventListener('click', newDuel);
$('soundbtn').addEventListener('click', () => {
  soundOn = !soundOn; sfx.setMuted(!soundOn); $('soundbtn').textContent = `Sound: ${soundOn ? 'on' : 'off'}`;
});
document.addEventListener('keydown', (event) => {
  const handSize = state.player.hand.length;
  if (event.key === 'ArrowRight') selected = Math.min(handSize - 1, selected + 1);
  else if (event.key === 'ArrowLeft') selected = Math.max(0, selected - 1);
  else if (/^[1-9]$/.test(event.key)) selected = Math.min(handSize - 1, Number(event.key) - 1);
  else if (event.key === 'Enter') { started && !state.over ? doPlay() : newDuel(); return; }
  else if (event.key.toLowerCase() === 'b') { doBail(); return; }
  else if (event.key.toLowerCase() === 'r') { newDuel(); return; }
  else return;
  render();
});

// Deterministic staging for screenshots: a rich mid-duel table, then the
// same table beneath the victory and defeat sheets. Real game code renders
// every pixel; only the match state is arranged.
function stagedCard(suit, value) { return { suit, value, cost: tideCost(value), id: `${suit}-${value}` }; }
function stageMidDuel() {
  state = createMatch('tideledger-cover'); started = true; selected = 2;
  state.round = 9; state.tide = 3; state.deck = state.deck.slice(0, 14);
  Object.assign(state.player, { hull: 24, tricks: 5, ledger: 1, suitWins: { anchor: 3, lantern: 1, shell: 1 } });
  Object.assign(state.foe, { hull: 17, tricks: 3, ledger: 0, suitWins: { gale: 2, shell: 1 } });
  state.player.hand = [stagedCard('anchor', 11), stagedCard('lantern', 8), stagedCard('shell', 10), stagedCard('gale', 4), stagedCard('anchor', 6)];
  state.foe.hand = [stagedCard('gale', 10), stagedCard('shell', 7), stagedCard('lantern', 11), stagedCard('anchor', 3), stagedCard('gale', 6)];
  state.lastTrick = { player: stagedCard('anchor', 9), foe: stagedCard('gale', 8), note: 'You win the trick 12–8 · 9 hull damage — Ledger Entry stamped!' };
  state.log = [
    'Ferryman of Anchors vs Netmender of Gales (Anchors beat Gales, +3) — you win 12–8. Ledger Entry stamped in Anchors: +5 damage, mend 2!',
    'The tide stands at +3 against your quay — two more mighty cards and she floods.',
    'Vey eyes your Harbour Queen. Her Lantern Queen beats Anchors… if you dare play it.',
  ];
}
function stageEnd(won) {
  stageMidDuel();
  state.over = true; state.winner = won ? 'player' : 'foe'; state.round = 16;
  Object.assign(state.player, won ? { hull: 13, tricks: 9, ledger: 2 } : { hull: 0, tricks: 5, ledger: 1 });
  Object.assign(state.foe, won ? { hull: 0, tricks: 6, ledger: 1 } : { hull: 11, tricks: 10, ledger: 2 });
  state.tide = won ? -2 : 5;
}
const shot = params.get('shot');
if (shot === 'table') { stageMidDuel(); $('titleoverlay').hidden = true; }
else if (shot === 'win') { stageEnd(true); $('titleoverlay').hidden = true; }
else if (shot === 'loss') { stageEnd(false); $('titleoverlay').hidden = true; }
else if (shot === 'title') { stageMidDuel(); started = false; }
render();
