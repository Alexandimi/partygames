// EISSCHOLLE – 2–8 Spieler. Schubst euch von der schmelzenden Eisscholle!
import { W, H, text, token, hud, r1, banner, bg } from './engine.js';
import { sceneFor, sky, floor, wx, wz, K } from './stage3d.js';
import { pawn, mix } from '../gfx/mini3d.js';

const CX = W / 2; const CY = H / 2 + 22; const R0 = 235; const RMIN = 95; const TIME = 50;
const ACC = 480; const FRICTION = 0.965; const DASH = 360; const VMAX = 340;

export default {
  id: 'sumo', name: 'Eisscholle', icon: '🧊', min: 2, max: 8, is3d: true,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: '3D: Schubs alle anderen ins Wasser – die Scholle schmilzt!',
  help: 'RICHTUNGSTASTEN = rutschen, AKTIONSTASTE = Rempler (Sprint). Wer ins Wasser fällt, ist raus. Die Scholle wird immer kleiner. Wer zuletzt steht, gewinnt.',

  create(players, api) {
    const n = players.length;
    const me = players.map((_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      return { x: r1(CX + Math.cos(a) * R0 * 0.6), y: r1(CY + Math.sin(a) * R0 * 0.6), vx: 0, vy: 0, out: 0, cd: 0 };
    });
    return {
      s: { time: 0, R: R0, me, outs: 0 },
      update(dt) {
        const s = this.s;
        s.time += dt;
        s.R = r1(Math.max(RMIN, R0 - (R0 - RMIN) * Math.min(1, s.time / (TIME - 10))));
        s.me.forEach((m, i) => {
          if (m.out) return;
          const p = players[i];
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy) || 1;
          m.vx += (dx / l) * ACC * dt; m.vy += (dy / l) * ACC * dt;
          m.cd = Math.max(0, m.cd - dt);
          if (api.pressed(p, 'action') && m.cd <= 0) {
            const sp = Math.hypot(m.vx, m.vy) || 1;
            const ux = dx || dy ? dx / l : m.vx / sp; const uy = dx || dy ? dy / l : m.vy / sp;
            m.vx += ux * DASH; m.vy += uy * DASH; m.cd = 1.4; api.sfx.hit();
          }
          const f = Math.pow(FRICTION, dt * 60);
          m.vx *= f; m.vy *= f;
          const sp = Math.hypot(m.vx, m.vy); const lim = m.cd > 1.1 ? VMAX + DASH : VMAX; if (sp > lim) { m.vx *= lim / sp; m.vy *= lim / sp; }
          m.x += m.vx * dt; m.y += m.vy * dt;
        });
        // Zusammenstöße: Schwung wird übertragen
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
          const A = s.me[a]; const B = s.me[b];
          if (A.out || B.out) continue;
          const dx = B.x - A.x; const dy = B.y - A.y; const d = Math.hypot(dx, dy);
          if (d > 0 && d < 52) {
            const nx = dx / d; const ny = dy / d; const push = (52 - d) / 2;
            A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
            const rel = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny;
            if (rel > 0) { const k = rel * 1.05; A.vx -= k * nx; A.vy -= k * ny; B.vx += k * nx; B.vy += k * ny; if (k > 120) api.sfx.hit(); }
          }
        }
        s.me.forEach((m) => {
          if (!m.out && Math.hypot(m.x - CX, m.y - CY) > s.R + 6) { s.outs++; m.out = s.outs; api.sfx.boom(); }
          m.x = r1(m.x); m.y = r1(m.y); m.vx = r1(m.vx); m.vy = r1(m.vy);
        });
        const alive = s.me.filter((m) => !m.out).length;
        if (alive <= 1 || s.time >= TIME) {
          api.end(s.me.map((m) => (m.out ? m.out : 100)), s.me.map((m) => (m.out ? 'ins Wasser (' + m.out + '.)' : '🏆 stehen geblieben')));
        }
      },
      draw(g) {
        const s = this.s; const t = s.time || 0;
        const sc = sceneFor(g);
        sky(g, '#0e7490', '#082f49');
        sc.camera([Math.sin(t * 0.15) * 3, 25, 22], [0, -1.5, 2], 50);
        sc.begin();
        for (let k = 0; k < 40; k++) { const a = t * 0.8 + k; sc.disc(-26 + ((k * 37) % 52), -1.4, -15 + ((k * 23) % 30), 1.2, '#a5f3fc', { alpha: 0.15 + 0.12 * Math.sin(a), under: true, rz: 0.3, n: 8 }); }
        const R = (s.R || R0) / K;
        sc.prism(wx(CX), -1.4, wz(CY), R * 1.03, 1.4, 30, '#7dd3fc', { top: '#eff6ff', under: true, rot: t * 0.05 });
        sc.disc(wx(CX), 0.01, wz(CY), R * 0.55, '#dbeafe', { alpha: 0.7, under: true });
        sc.disc(wx(CX), 0.015, wz(CY), R * 0.2, '#bfdbfe', { alpha: 0.7, under: true });
        (s.me || []).forEach((m, i) => { if (!m.out) pawn(sc, wx(m.x), 0, wz(m.y), players[i], { r: 1.15, ring: m.cd > 1.1, t }); });
        sc.end();
        hud(g, players, (s.me || []).map((m) => (m.out ? '💦' : '🧍')), { time: TIME - t });
        if (t < 1.5) banner(g, 'Schubsen!', '#e0f2fe');
      }
    };
  }
};
