// Synthesized harbour sounds via WebAudio — no audio files, no network.
let ctx = null, muted = false;
export function setMuted(value) { muted = value; }
function tone(freq, dur, type = 'sine', gain = 0.08, when = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime + when, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination); osc.start(t); osc.stop(t + dur);
  } catch { /* sound is decoration */ }
}
export function soundCardPlay() { tone(520, 0.09, 'triangle'); tone(780, 0.07, 'triangle', 0.05, 0.05); }
export function soundTrickWin() { [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, i * 0.07)); }
export function soundTrickLoss() { [392, 330, 262].forEach((f, i) => tone(f, 0.18, 'sine', 0.07, i * 0.08)); }
export function soundFlood() { tone(140, 0.5, 'sawtooth', 0.05); tone(98, 0.6, 'sine', 0.1, 0.05); }
export function soundLedgerStamp() { tone(180, 0.12, 'square', 0.06); tone(1046, 0.25, 'triangle', 0.07, 0.09); }
export function soundHarbourBell() { tone(880, 0.7, 'sine', 0.06); tone(1320, 0.5, 'sine', 0.03, 0.02); }
