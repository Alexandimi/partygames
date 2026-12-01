// =====================================================================
//  SOUNDS – kleine Pieptöne, direkt im Browser erzeugt (keine Dateien nötig)
// =====================================================================
let ctx = null;
let muted = localStorage.getItem('ph_muted') === '1';

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  localStorage.setItem('ph_muted', muted ? '1' : '0');
  return muted;
}

function beep(freq = 440, dur = 0.1, type = 'square', vol = 0.06, slide = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  } catch (_) { /* Sound ist nicht wichtig */ }
}

export const sfx = {
  tick: () => beep(900, 0.04, 'square', 0.03),
  step: () => beep(520, 0.05, 'triangle', 0.05),
  coin: () => { beep(988, 0.08, 'square', 0.05); setTimeout(() => beep(1319, 0.15, 'square', 0.05), 80); },
  bad: () => beep(220, 0.25, 'sawtooth', 0.05, -80),
  boom: () => beep(120, 0.6, 'sawtooth', 0.09, -90),
  hit: () => beep(660, 0.04, 'square', 0.05),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.07), i * 120)),
  star: () => [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => beep(f, 0.2, 'sine', 0.08), i * 90)),
  buzz: () => beep(330, 0.3, 'square', 0.07)
};
