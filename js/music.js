// =====================================================================
//  HINTERGRUNDMUSIK – fröhliche Chiptune-Schleife, live im Browser erzeugt
//  (keine Musikdateien, keine Urheberrechte). Knopf 🎵 unten links.
// =====================================================================
let ac = null; let master = null; let timer = 0; let nextT = 0; let step = 0; let playing = false;
const BPM = 116; const S16 = 60 / BPM / 4;
const note = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Akkorde (MIDI-Grundton + Dur/Moll): C – G – Am – F, dann C – F – G – G
const CHORDS = [[60, 0], [55, 0], [57, 1], [53, 0], [60, 0], [53, 0], [55, 0], [55, 0]];
// Melodie passend zum Akkord (MIDI-Noten, -1 = Pause), je 8 Achtel
const MEL = {
  60: [72, -1, 76, 79, 76, -1, 74, 72], 55: [71, -1, 74, 79, 74, -1, 71, 67],
  57: [69, -1, 72, 76, 72, -1, 69, 72], 53: [69, -1, 72, 77, 76, 74, 72, -1]
};

function tone(f, t, dur, type, vol) {
  const o = ac.createOscillator(); const g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function hat(t, vol) {
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(); const f = ac.createBiquadFilter(); const g = ac.createGain();
  s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  s.connect(f); f.connect(g); g.connect(master); s.start(t);
}
function schedule() {
  while (nextT < ac.currentTime + 0.25) {
    const bar = Math.floor(step / 16) % CHORDS.length; const s16 = step % 16;
    const [root, minor] = CHORDS[bar]; const third = root + (minor ? 3 : 4); const fifth = root + 7;
    if (s16 % 4 === 0) tone(note(root - 24), nextT, S16 * 3.2, 'triangle', 0.16);
    if (s16 % 2 === 0) tone(note([root, third, fifth, third + 12][(s16 / 2) % 4] + 12), nextT, S16 * 1.6, 'square', 0.022);
    const m = MEL[root][s16 / 2];
    if (s16 % 2 === 0 && m > 0 && Math.floor(step / 128) % 2 === 1) tone(note(m), nextT, S16 * 1.8, 'square', 0.03);
    if (s16 % 4 === 2) hat(nextT, 0.05);
    if (s16 === 4 || s16 === 12) hat(nextT, 0.09);
    nextT += S16; step++;
  }
}
export const musicOn = () => playing;
export function startMusic() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    if (!master) { master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination); }
    if (playing) return;
    playing = true; nextT = ac.currentTime + 0.05;
    timer = setInterval(schedule, 80);
  } catch (_) { playing = false; }
}
export function stopMusic() { playing = false; clearInterval(timer); }
export function toggleMusic() {
  if (playing) stopMusic(); else startMusic();
  localStorage.setItem('ph_music', playing ? '1' : '0');
  return playing;
}

// Knopf unten links (überall sichtbar)
export const musicIcon = () => (playing ? '🎵' : '🎶');
// Musik-Knopf sitzt jetzt in der Kopfzeile (data-music) statt schwebend in der Ecke
export function installMusicButton() {
  const paint = () => document.querySelectorAll('[data-music]').forEach((b) => { b.textContent = musicIcon(); b.classList.toggle('on', playing); b.title = playing ? 'Musik aus' : 'Musik an'; });
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-music]');
    if (!b) return;
    e.stopPropagation(); toggleMusic(); paint(); b.blur();
  }, true);
  new MutationObserver(() => { const b = document.querySelector('[data-music]'); if (b && b.classList.contains('on') !== playing) paint(); })
    .observe(document.body, { childList: true, subtree: false });
  // Wer die Musik schon mal an hatte: beim ersten Klick wieder starten (Browser erlauben Ton erst nach einem Klick)
  if (localStorage.getItem('ph_music') === '1') {
    const once = (e) => { window.removeEventListener('pointerdown', once, true); if (e.target.closest?.('[data-music]')) return; startMusic(); paint(); };
    window.addEventListener('pointerdown', once, true);
  }
}
