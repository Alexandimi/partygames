// BOWLING (3D) – 2–6 Spieler, jeder auf seiner Bahn. 3 Durchgänge à 2 Würfe.
import { W, H, text, hud, rr, banner } from './engine.js';
import { Scene3D, mix } from '../gfx/mini3d.js';
import { cached } from '../gfx/sprites.js';

// Ein stehender Pin als fertiges Bild (statt ihn jedes Bild aus vielen Flächen zu bauen)
const PIN_W = 0.62; const PIN_H = 1.38;
function pinImage() {
  return cached('bowl-pin-v1', 44, 98, (g) => {
    const w = 44; const h = 98; const cx = w / 2;
    g.beginPath();
    g.moveTo(cx - 8, h - 1);
    g.bezierCurveTo(cx - 22, h - 28, cx - 21, h - 50, cx - 8, h - 66);          // Bauch links
    g.bezierCurveTo(cx - 5, h - 72, cx - 5, h - 76, cx - 8, h - 82);            // Hals
    g.bezierCurveTo(cx - 12, h - 98, cx + 12, h - 98, cx + 8, h - 82);          // Kopf
    g.bezierCurveTo(cx + 5, h - 76, cx + 5, h - 72, cx + 8, h - 66);
    g.bezierCurveTo(cx + 21, h - 50, cx + 22, h - 28, cx + 8, h - 1);
    g.closePath();
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#cbd5e1'); gr.addColorStop(0.35, '#ffffff'); gr.addColorStop(0.75, '#e2e8f0'); gr.addColorStop(1, '#94a3b8');
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#ef4444'; g.fillRect(0, h - 73, w, 4); g.fillRect(0, h - 66, w, 4);   // rote Streifen am Hals
    g.restore();
    g.strokeStyle = 'rgba(15,23,42,.35)'; g.lineWidth = 1.2; g.stroke();
  });
}

const LW = 5; const Z_START = 14; const Z_PINS = -19; const FRAMES = 3;
const PIN_SPOTS = [[0, 0], [-0.55, -1], [0.55, -1], [-1.1, -2], [0, -2], [1.1, -2], [-1.65, -3], [-0.55, -3], [0.55, -3], [1.65, -3]];
const freshPins = () => PIN_SPOTS.map(([x, z]) => [x, Z_PINS + z, 0, 0, 0, 0]);   // x, z, umgefallen, vx, vz, schon angestoßen

export default {
  id: 'bowling', name: 'Bowling', icon: '🎳', min: 2, max: 6, is3d: true,
  short: '3D: Zielen, Schwung holen, alle Pins abräumen!',
  help: 'LINKS/RECHTS = Position wählen. AKTIONSTASTE drücken = Kraft-Anzeige startet, nochmal drücken = werfen. Während die Kugel rollt: LINKS/RECHTS = Effet. Strike = +5 Bonus, Spare = +3. 3 Durchgänge.',

  create(players, api) {
    const n = players.length;
    const lanes = players.map(() => ({ ph: 'aim', ax: 0, pw: 0, pd: 1, b: [0, Z_START, 0, 0], pins: freshPins(), fr: 1, th: 1, sc: 0, wait: 0, msg: '', mt: 0 }));
    let scene = null;
    return {
      s: { time: 0, lanes },
      update(dt) {
        const s = this.s; s.time += dt;
        s.lanes.forEach((L, i) => {
          const p = players[i]; L.mt = Math.max(0, L.mt - dt);
          if (L.ph === 'done') return;
          if (L.ph === 'aim') {
            if (api.held(p, 'left')) L.ax = Math.max(-1.9, L.ax - 3 * dt);
            if (api.held(p, 'right')) L.ax = Math.min(1.9, L.ax + 3 * dt);
            if (api.pressed(p, 'action')) { L.ph = 'power'; L.pw = 0; L.pd = 1; }
          } else if (L.ph === 'power') {
            L.pw += L.pd * dt * 1.6; if (L.pw > 1) { L.pw = 1; L.pd = -1; } if (L.pw < 0) { L.pw = 0; L.pd = 1; }
            if (api.pressed(p, 'action')) { L.ph = 'roll'; L.b = [L.ax, Z_START, 0, -(16 + L.pw * 22)]; api.sfx.step(); }
          } else if (L.ph === 'roll' || L.ph === 'settle') {
            const b = L.b;
            if (L.ph === 'roll') {
              if (api.held(p, 'left')) b[2] -= 3.2 * dt; if (api.held(p, 'right')) b[2] += 3.2 * dt;
              b[0] += b[2] * dt; b[1] += b[3] * dt;
              if (Math.abs(b[0]) > LW / 2 - 0.4) { b[0] = Math.sign(b[0]) * (LW / 2 - 0.4); b[2] = 0; b[3] *= 0.98; }   // Rinne
            }
            // Pins: Kugel-Treffer und Pin-gegen-Pin
            L.pins.forEach((pn) => {
              if (L.ph === 'roll') {
                const dx = pn[0] - b[0]; const dz = pn[1] - b[1]; const d = Math.hypot(dx, dz);
                if (d < 0.95 && d > 0) { const sp = Math.hypot(b[2], b[3]) * 0.55; pn[3] += (dx / d) * sp + b[2] * 0.3; pn[4] += (dz / d) * sp * 0.6 + b[3] * 0.25; if (!pn[2]) { pn[2] = 1; api.sfx.hit(); } }
              }
              pn[0] += pn[3] * dt; pn[1] += pn[4] * dt; pn[3] *= Math.pow(0.15, dt); pn[4] *= Math.pow(0.15, dt);
            });
            for (let a = 0; a < 10; a++) for (let c = 0; c < 10; c++) {
              if (a === c) continue; const A = L.pins[a]; const B = L.pins[c];
              const sp = Math.hypot(A[3], A[4]); if (sp < 1.5) continue;
              const d = Math.hypot(B[0] - A[0], B[1] - A[1]);
              if (d < 0.7 && !B[5]) { B[5] = 1; if (Math.random() < 0.72) { B[3] += A[3] * 0.5 + (B[0] - A[0]) * 2; B[4] += A[4] * 0.5; if (!B[2]) B[2] = 1; } }
            }
            if (L.ph === 'roll' && b[1] < Z_PINS - 6) { L.ph = 'settle'; L.wait = 1.2; }
            if (L.ph === 'settle') {
              L.wait -= dt;
              if (L.wait <= 0) {
                const down = L.pins.filter((pn) => pn[2]).length;
                const before = L.th === 1 ? 0 : L.first;
                const got = down - before;
                L.sc += got;
                if (L.th === 1 && down === 10) { L.sc += 5; L.msg = 'STRIKE! +5'; L.mt = 1.8; api.sfx.star(); nextFrame(L); }
                else if (L.th === 1) { L.first = down; L.th = 2; L.ph = 'aim'; L.msg = got === 1 ? '1 Pin' : `${got} Pins`; L.mt = 1.2; L.pins = L.pins.filter((pn) => !pn[2]).concat(L.pins.filter((pn) => pn[2]).map((pn) => [99, 99, 1, 0, 0, 1])); }
                else { if (down === 10) { L.sc += 3; L.msg = 'SPARE! +3'; api.sfx.coin(); } else L.msg = got === 1 ? '1 Pin' : `${got} Pins`; L.mt = 1.5; nextFrame(L); }
                L.b = [L.ax, Z_START, 0, 0];
              }
            }
          }
        });
        function nextFrame(L) { if (L.fr >= FRAMES) { L.ph = 'done'; return; } L.fr++; L.th = 1; L.first = 0; L.pins = freshPins(); L.ph = 'aim'; }
        if (s.lanes.every((L) => L.ph === 'done') || s.time > 150) api.end(s.lanes.map((L) => L.sc), s.lanes.map((L) => L.sc + (L.sc === 1 ? ' Punkt' : ' Punkte')));
      },
      draw(g) {
        const s = this.s;
        if (!scene || scene.g !== g) scene = new Scene3D(g, W, H);
        const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1e1b4b'); bg.addColorStop(1, '#0f172a');
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        const totalW = n * (LW + 1.2);
        scene.camera([0, 9 + n * 0.9, Z_START + 9 + n * 1.6], [0, 0, -6], 50);
        scene.begin();
        (s.lanes || []).forEach((L, i) => {
          const cx = -totalW / 2 + (LW + 1.2) * (i + 0.5); const p = players[i];
          scene.poly([[cx - LW / 2, 0, Z_START + 4], [cx + LW / 2, 0, Z_START + 4], [cx + LW / 2, 0, Z_PINS - 6], [cx - LW / 2, 0, Z_PINS - 6]], '#d6a463', { n: [0, 1, 0], under: true, both: true });
          scene.poly([[cx - 0.08, 0.01, 4], [cx + 0.08, 0.01, 4], [cx + 0.08, 0.01, -4], [cx - 0.08, 0.01, -4]], mix(p.color, '#ffffff', 0.2), { n: [0, 1, 0], under: true, both: true, flat: true });
          scene.box(cx - LW / 2 - 0.35, -0.3, (Z_START + Z_PINS) / 2 - 1, 0.6, 0.3, Z_START - Z_PINS + 10, '#1f2937');
          scene.box(cx + LW / 2 + 0.35, -0.3, (Z_START + Z_PINS) / 2 - 1, 0.6, 0.3, Z_START - Z_PINS + 10, '#1f2937');
          scene.box(cx, 0, Z_PINS - 7, LW + 1.4, 3.2, 0.6, mix(p.color, '#000000', 0.35), { top: p.color });
          (L.pins || []).forEach((pn) => {
            if (pn[0] > 50) return;
            const x = cx + pn[0]; const z = pn[1];
            if (pn[2]) scene.box(x, 0, z, 0.45, 0.35, 1.3, '#d1d5db', { top: '#f3f4f6' });
            else scene.sprite([x, 0, z], (gg, sx, sy, k) => { const w = PIN_W * k; const h = PIN_H * k; if (h > 2) gg.drawImage(pinImage(), sx - w / 2, sy - h, w, h); });
          });
          const b = L.b || [0, Z_START];
          if (L.ph !== 'done' && b[1] > Z_PINS - 7) {
            scene.disc(cx + b[0] + 0.3, 0.02, b[1] + 0.2, 0.7, [0, 0, 0], { alpha: 0.3 });
            scene.sprite([cx + b[0], 0.75, b[1]], (gg, x, y, k) => {
              const r = 0.75 * k; const gr = gg.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
              const hi = mix(p.color, '#ffffff', 0.55); gr.addColorStop(0, `rgb(${hi[0] | 0},${hi[1] | 0},${hi[2] | 0})`); gr.addColorStop(1, p.color);
              gg.fillStyle = gr; gg.beginPath(); gg.arc(x, y, r, 0, Math.PI * 2); gg.fill();
            });
          }
          if (L.ph === 'aim' || L.ph === 'power') scene.poly([[cx + L.ax - 0.15, 0.03, Z_START - 1], [cx + L.ax + 0.15, 0.03, Z_START - 1], [cx + L.ax + 0.1, 0.03, Z_START - 14], [cx + L.ax - 0.1, 0.03, Z_START - 14]], '#fde047', { n: [0, 1, 0], alpha: 0.6, flat: true, both: true });
          scene.emoji([cx - LW / 2 + 0.9, 1.1, Z_START + 1], p.avatar, 1.1);
        });
        scene.end();
        // Kraft-Anzeigen und Meldungen (2D obendrauf)
        (s.lanes || []).forEach((L, i) => {
          const cx = -totalW / 2 + (LW + 1.2) * (i + 0.5);
          const q = scene.project([cx, 0, Z_START + 2]); const qt = scene.project([cx, 0, Z_START - 6]);
          if (L.ph === 'power') { rr(g, q[0] - 40, q[1] + 10, 80, 12, 6, 'rgba(0,0,0,.5)'); rr(g, q[0] - 40, q[1] + 10, 80 * L.pw, 12, 6, L.pw > 0.75 ? '#22c55e' : '#f59e0b'); }
          if (L.mt > 0) text(g, L.msg, qt[0], qt[1] - 30, 22, '#fde047');
          if (L.ph === 'done') text(g, '✅ fertig', q[0], q[1] - 40, 16, '#a7f3d0');
          else text(g, `${L.fr}/${FRAMES} · Wurf ${L.th}`, q[0], Math.min(H - 14, q[1] + 30), 13, '#e2e8f0');
        });
        hud(g, players, (s.lanes || []).map((L) => L.sc + ' 🎳'));
        if ((s.time || 0) < 2) banner(g, '← → zielen · Aktion: Kraft · Aktion: Wurf', '#e0e7ff');
      }
    };
  }
};
