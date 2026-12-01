// TURMBAU – 2–8 Spieler. Jeder stapelt Blöcke auf seiner Bahn. Was übersteht, fällt weg!
import { W, H, text, rr, hud, r1, banner, bg } from './engine.js';
import { sceneFor, sky, floor, wx, wz, K } from './stage3d.js';
import { pawn, mix } from '../gfx/mini3d.js';

const TOP = 42; const BH = 22; const TIME = 60;

export default {
  id: 'turm', name: 'Turmbau', icon: '🏗️', min: 2, max: 8, is3d: true,
  short: '3D: Im richtigen Moment fallen lassen – wer baut am höchsten?',
  help: 'Der Block schwingt hin und her. AKTIONSTASTE (oder RUNTER) = fallen lassen. Was über den Turm hinausragt, wird abgeschnitten. Wer daneben trifft, ist fertig. Höchster Turm gewinnt!',

  create(players, api) {
    const me = players.map(() => ({ st: [[0.2, 0.6]], x: 0, dir: 1, sp: 0.55, done: 0, perfect: 0 }));
    return {
      s: { time: 0, me, out: 0 },
      update(dt) {
        const s = this.s;
        s.time += dt;
        s.me.forEach((m, i) => {
          if (m.done) return;
          const p = players[i]; const top = m.st[m.st.length - 1]; const w = top[1];
          m.x += m.dir * m.sp * dt;
          if (m.x > 1 - w) { m.x = 1 - w; m.dir = -1; }
          if (m.x < 0) { m.x = 0; m.dir = 1; }
          if (api.pressed(p, 'action') || api.pressed(p, 'down')) {
            // online: Position zu dem Zeitpunkt, als der Spieler auf seinem Bildschirm gedrückt hat
            const L = api.lag ? api.lag(p) : 0;
            if (L > 0) { let x = m.x - m.dir * m.sp * L; if (x < 0) x = -x; if (x > 1 - w) x = 2 * (1 - w) - x; m.x = Math.max(0, Math.min(1 - w, x)); }
            const l = Math.max(m.x, top[0]); const r = Math.min(m.x + w, top[0] + top[1]);
            if (r - l <= 0.01) { s.out++; m.done = s.out; api.sfx.bad(); return; }
            let nl = l; let nw = r - l;
            if (Math.abs(m.x - top[0]) < 0.012) { nl = top[0]; nw = top[1]; m.perfect++; api.sfx.coin(); } else api.sfx.hit();
            m.st.push([r1(nl * 1000) / 1000, r1(nw * 1000) / 1000]);
            m.x = m.dir > 0 ? 0 : 1 - nw; m.sp = Math.min(1.5, m.sp + 0.04);
          }
        });
        if (s.me.every((m) => m.done) || s.time >= TIME) api.end(s.me.map((m) => m.st.length - 1), s.me.map((m) => (m.st.length - 1) + ' Blöcke' + (m.perfect ? ` (${m.perfect}× perfekt)` : '')));
      },
      draw(g) {
        const s = this.s; const n = players.length; const t = s.time || 0;
        const sc = sceneFor(g);
        sky(g, '#38bdf8', '#e0f2fe');
        const lw = Math.min(9, 50 / n); const BHW = 0.9;
        const maxH = Math.max(1, ...(s.me || []).map((m) => (m.st || []).length)) * BHW;
        sc.camera([0, 6 + maxH, 15 + n * 1.6], [0, maxH * 0.8 + 1.2, 0], 50);
        sc.begin();
        floor(sc, -60, -30, 60, 60, '#65a30d', -0.01);
        [[-30, -8], [30, -8], [-26, 8], [27, 9]].forEach(([x, z]) => sc.emoji([x, 4 + Math.sin(t + x) * 0.3, z - 10], '☁️', 5));
        (s.me || []).forEach((m, i) => {
          const p = players[i]; const cx = (i - (n - 1) / 2) * lw; const span = lw * 0.9;
          const L = (l, w) => cx - span / 2 + (l + w / 2) * span;
          (m.st || []).forEach(([l, w], k) => {
            sc.box(L(l, w), k * BHW, 0, w * span, BHW - 0.04, 3, k === 0 ? '#57534e' : mix(p.color, '#000000', 0.15 + (k % 2) * 0.1), { top: k === 0 ? '#78716c' : mix(p.color, '#ffffff', 0.25) });
          });
          const top = (m.st || [])[m.st.length - 1] || [0, 0.6];
          if (!m.done) {
            const y = (m.st || []).length * BHW + 0.8 + Math.sin(t * 4) * 0.08;
            sc.box(cx - span / 2 + (m.x + top[1] / 2) * span, y, 0, top[1] * span, BHW - 0.04, 3, mix(p.color, '#000000', 0.1), { top: '#ffffff', alpha: 0.95 });
          } else sc.emoji([cx, (m.st || []).length * BHW + 1.5, 0], '🏁', 1.6);
          sc.emoji([cx, -0.2, 2.6], p.avatar, 1.6, { bias: -3 });
        });
        sc.end();
        hud(g, players, (s.me || []).map((m) => (m.st || []).length - 1), { time: TIME - t });
      }
    };
  }
};
