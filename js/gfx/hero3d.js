// =====================================================================
//  KLEINE 3D-SZENE FÜR DIE STARTSEITE
//  Eine Mini-Insel mit Spielfeldern, auf der eure Figuren im Kreis hüpfen.
// =====================================================================
import { Scene3D, pawn, mix } from './mini3d.js';

const TILE_COLS = ['#2f6bff', '#e23b3b', '#2f6bff', '#16a34a', '#2f6bff', '#7c3aed', '#2f6bff', '#d97706', '#2f6bff', '#db2777', '#2f6bff', '#e23b3b'];
const DEMO = [{ avatar: '🦊', color: '#f97316' }, { avatar: '🐸', color: '#22c55e' }, { avatar: '🐼', color: '#3b82f6' }, { avatar: '🦄', color: '#a855f7' }];

export function startHero(canvas, players) {
  const g = canvas.getContext('2d');
  const sc = new Scene3D(g, 10, 10);
  const figs = (players && players.length ? players : DEMO).slice(0, 6);
  const N = TILE_COLS.length; const RR = 8;
  let t = 0; let last = 0; let acc = 0;
  function frame(ts) {
    if (!canvas.isConnected) return;
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts; acc += dt;
    if (document.hidden || acc < 1 / 30) { requestAnimationFrame(frame); return; }   // 30 Bilder/s reichen hier
    t += acc; acc = 0;
    const r = canvas.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(100, Math.round(r.width * dpr)); const h = Math.max(60, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    sc.resize(w, h);
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#1e3a8a'); bg.addColorStop(1, '#0c4a6e');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const a = t * 0.18;
    sc.camera([Math.sin(a) * 19, 11, Math.cos(a) * 19], [0, 0.6, 0], 44);
    sc.begin();
    for (let k = 0; k < 16; k++) { const an = (k / 16) * Math.PI * 2; sc.disc(Math.cos(an) * 15, -1.4, Math.sin(an) * 15, 1.2, '#93c5fd', { alpha: 0.18 + 0.12 * Math.sin(t * 2 + k), under: true, rz: 0.35, n: 8 }); }
    sc.prism(0, -1.4, 0, 11.5, 1.4, 28, '#a16207', { top: '#4ca64a', under: true });
    for (let i = 0; i < N; i++) {
      const an = (i / N) * Math.PI * 2;
      sc.prism(Math.cos(an) * RR, 0, Math.sin(an) * RR, 1.15, 0.35, 10, mix(TILE_COLS[i], '#000000', 0.25), { top: TILE_COLS[i] });
    }
    // Mitte: Würfel und Stern
    sc.box(0, 0.6 + Math.abs(Math.sin(t * 2)) * 0.6, 0, 2, 2, 2, '#e5e7eb', { top: '#ffffff', rot: t * 0.9 });
    sc.emoji([0, 3.4 + Math.abs(Math.sin(t * 2)) * 0.6, 0], '🎲', 1.6, { bias: -1 });
    sc.emoji([0, 5.6 + Math.sin(t * 1.5) * 0.3, 0], '⭐', 1.8, { glow: '#fde047' });
    [[-4.5, -3], [4, 3.5], [-3.5, 4.2], [4.6, -3.6]].forEach(([x, z], k) => { sc.prism(x, 0, z, 0.25, 0.9, 6, '#7c4a1e'); sc.cone(x, 0.8, z, 1.1, 2.2 + (k % 2) * 0.5, 7, k % 2 ? '#15803d' : '#166534'); });
    figs.forEach((p, i) => {
      const pos = t * 1.6 + (i * N) / figs.length;
      const k = Math.floor(pos); const f = pos - k;
      const a0 = (k / N) * Math.PI * 2; const a1 = ((k + 1) / N) * Math.PI * 2; const an = a0 + (a1 - a0) * f;
      pawn(sc, Math.cos(an) * RR, 0.35, Math.sin(an) * RR, p, { r: 0.75, hop: Math.sin(f * Math.PI) * 0.9 });
    });
    sc.end();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
