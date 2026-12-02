// TURMBAU – 2–8 Spieler. Jeder stapelt Blöcke auf seiner Bahn. Was übersteht, fällt weg!
import { W, H, text, rr, hud, r1, banner, bg } from './engine.js';
import { sceneFor, sky, floor, wx, wz, K } from './stage3d.js';
import { pawn, mix } from '../gfx/mini3d.js';

const TOP = 42; const BH = 22; const TIME = 60;
const layers = new WeakMap();   // pro Zeichenfläche: fertig gemalte Türme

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
        const lw = Math.min(9, 50 / n); const BHW = 0.9; const span = lw * 0.9;
        const me = s.me || [];
        const maxH = Math.max(1, ...me.map((m) => (m.st || []).length)) * BHW;
        const cam = () => [[0, 6 + maxH, 15 + n * 1.6], [0, maxH * 0.8 + 1.2, 0], 50];
        const cx = (i) => (i - (n - 1) / 2) * lw;
        const L = (i, l, w) => cx(i) - span / 2 + (l + w / 2) * span;
        // Die fertigen Türme ändern sich nur, wenn ein Block landet. Deshalb werden sie
        // einmal in ein eigenes Bild gemalt und danach nur noch als Ganzes kopiert –
        // statt jedes Bild Hunderte Flächen neu zu berechnen (das hat geruckelt).
        const key = `${g.canvas.width}|${n}|` + me.map((m) => `${(m.st || []).length}${m.done ? 'x' : ''}`).join(',');
        let lay = layers.get(g);
        if (!lay || lay.key !== key) {
          const c = lay?.c || document.createElement('canvas');
          if (c.width !== g.canvas.width || c.height !== g.canvas.height) { c.width = g.canvas.width; c.height = g.canvas.height; }
          const og = c.getContext('2d');
          og.setTransform(1, 0, 0, 1, 0, 0); og.clearRect(0, 0, c.width, c.height);
          og.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
          const sc = sceneFor(og);
          sky(og, '#38bdf8', '#e0f2fe');
          sc.camera(...cam());
          sc.begin();
          floor(sc, -60, -30, 60, 60, '#65a30d', -0.01);
          [[-30, -8], [30, -8], [-26, 8], [27, 9]].forEach(([x, z]) => sc.emoji([x, 4, z - 10], '☁️', 5));
          me.forEach((m, i) => {
            const p = players[i];
            (m.st || []).forEach(([l, w], k) => {
              sc.box(L(i, l, w), k * BHW, 0, w * span, BHW - 0.04, 3, k === 0 ? '#57534e' : mix(p.color, '#000000', 0.15 + (k % 2) * 0.1), { top: k === 0 ? '#78716c' : mix(p.color, '#ffffff', 0.25) });
            });
            if (m.done) sc.emoji([cx(i), (m.st || []).length * BHW + 1.5, 0], '🏁', 1.6);
            sc.emoji([cx(i), -0.2, 2.6], p.avatar, 1.6, { bias: -3 });
          });
          sc.end();
          lay = { key, c }; layers.set(g, lay);
        }
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(lay.c, 0, 0); g.restore();
        // nur die schwingenden Blöcke werden jedes Bild neu gezeichnet
        const sc = sceneFor(g);
        sc.camera(...cam());
        sc.begin();
        me.forEach((m, i) => {
          if (m.done) return;
          const p = players[i]; const top = (m.st || [])[m.st.length - 1] || [0, 0.6];
          const y = (m.st || []).length * BHW + 0.8 + Math.sin(t * 4) * 0.08;
          sc.box(cx(i) - span / 2 + (m.x + top[1] / 2) * span, y, 0, top[1] * span, BHW - 0.04, 3, mix(p.color, '#000000', 0.1), { top: '#ffffff', alpha: 0.95 });
        });
        sc.end();
        hud(g, players, (s.me || []).map((m) => (m.st || []).length - 1), { time: TIME - t });
      }
    };
  }
};
