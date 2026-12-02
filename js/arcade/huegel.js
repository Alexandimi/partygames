// KÖNIG DES HÜGELS – 2–8 Spieler. Bleib allein im leuchtenden Kreis – und schubs die anderen raus!
import { W, H, text, token, hud, glow, r1, banner, clamp, bg } from './engine.js';
import { sceneFor, sky, floor, wx, wz, K } from './stage3d.js';
import { pawn, mix } from '../gfx/mini3d.js';

const TOP = 42; const TIME = 40; const R = 70; const SPEED = 240;

export default {
  id: 'huegel', name: 'König des Hügels', icon: '👑', min: 2, max: 8, is3d: true,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: '3D: Halte dich allein im Kreis – Punkte gibt’s nur ohne Gesellschaft!',
  help: 'RICHTUNGSTASTEN = laufen, AKTIONSTASTE = Rempler. Stehst du ALLEIN im leuchtenden Kreis, bekommst du Punkte. Der Kreis wandert! Schubs die anderen raus.',

  create(players, api) {
    const n = players.length;
    const me = players.map((_, i) => { const a = (i / n) * Math.PI * 2; return { x: r1(W / 2 + Math.cos(a) * 360), y: r1(TOP + (H - TOP) / 2 + Math.sin(a) * 190), vx: 0, vy: 0, sc: 0, cd: 0 }; });
    return {
      s: { time: 0, zx: W / 2, zy: TOP + (H - TOP) / 2, tx: W / 2, ty: TOP + (H - TOP) / 2, me, king: -1 },
      update(dt) {
        const s = this.s;
        s.time += dt;
        const dz = Math.hypot(s.tx - s.zx, s.ty - s.zy);
        if (dz < 4) { s.tx = r1(120 + Math.random() * (W - 240)); s.ty = r1(TOP + 100 + Math.random() * (H - TOP - 200)); }
        else { s.zx = r1(s.zx + ((s.tx - s.zx) / dz) * 55 * dt); s.zy = r1(s.zy + ((s.ty - s.zy) / dz) * 55 * dt); }
        s.me.forEach((m, i) => {
          const p = players[i];
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy) || 1;
          m.cd = Math.max(0, m.cd - dt);
          if (api.pressed(p, 'action') && m.cd <= 0 && (dx || dy)) { m.vx += (dx / l) * 520; m.vy += (dy / l) * 520; m.cd = 1.2; api.sfx.hit(); }
          m.vx *= Math.pow(0.02, dt); m.vy *= Math.pow(0.02, dt);
          m.x = r1(clamp(m.x + ((dx / l) * SPEED + m.vx) * dt, 20, W - 20));
          m.y = r1(clamp(m.y + ((dy / l) * SPEED + m.vy) * dt, TOP + 20, H - 20));
        });
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
          const A = s.me[a]; const B = s.me[b]; const dx = B.x - A.x; const dy = B.y - A.y; const d = Math.hypot(dx, dy);
          if (d > 0 && d < 44) {
            const nx = dx / d; const ny = dy / d; const k = (44 - d) / 2;
            A.x -= nx * k; A.y -= ny * k; B.x += nx * k; B.y += ny * k;
            const ra = Math.hypot(A.vx, A.vy); const rb = Math.hypot(B.vx, B.vy);
            if (ra > rb) { B.vx += nx * ra * 0.8; B.vy += ny * ra * 0.8; A.vx *= 0.3; A.vy *= 0.3; } else { A.vx -= nx * rb * 0.8; A.vy -= ny * rb * 0.8; B.vx *= 0.3; B.vy *= 0.3; }
          }
        }
        const inside = s.me.map((m, i) => (Math.hypot(m.x - s.zx, m.y - s.zy) < R ? i : -1)).filter((i) => i >= 0);
        s.king = inside.length === 1 ? inside[0] : -1;
        if (s.king >= 0) s.me[s.king].sc += dt;
        if (s.time >= TIME) api.end(s.me.map((m) => Math.round(m.sc * 10)), s.me.map((m) => m.sc.toFixed(1) + ' s König'));
      },
      draw(g) {
        const s = this.s; const t = s.time || 0;
        const sc = sceneFor(g);
        sky(g, '#86efac', '#14532d');
        sc.camera([Math.sin(t * 0.12) * 3, 25, 23], [0, -1.5, 1.6], 52);
        sc.begin();
        floor(sc, -30, -18, 30, 18, '#4d7c0f');
        for (let k = 0; k < 24; k++) sc.disc(-24 + ((k * 37) % 48), 0.01, -13 + ((k * 19) % 26), 1 + (k % 3) * 0.6, k % 2 ? '#65a30d' : '#3f6212', { alpha: 0.7, under: true, n: 9 });
        const zx = wx(s.zx); const zz = wz(s.zy); const rr = R / K;
        const kc = s.king >= 0 ? players[s.king].color : '#facc15';
        sc.prism(zx, 0, zz, rr * 1.15, 1.3, 24, '#a16207', { rTop: rr * 0.95, top: mix(kc, '#fef3c7', 0.4) });
        sc.disc(zx, 1.32, zz, rr * (0.9 + Math.sin(t * 5) * 0.04), kc, { alpha: 0.5, bias: -0.1 });
        sc.prism(zx, 1.3, zz, 0.08, 3.2, 5, '#78716c');
        sc.emoji([zx + 0.7, 4.2 + Math.sin(t * 3) * 0.1, zz], s.king >= 0 ? players[s.king].avatar : '🚩', 1.2, { bias: -2 });
        [[-24, -12], [24, -12], [-25, 12], [25, 11], [0, -14]].forEach(([x, z], k) => { sc.prism(x, 0, z, 0.35, 1.3, 6, '#7c4a1e'); sc.cone(x, 1.1, z, 1.6, 3, 7, k % 2 ? '#15803d' : '#166534'); });
        (s.me || []).forEach((m, i) => {
          const inZone = Math.hypot(m.x - s.zx, m.y - s.zy) < R;
          pawn(sc, wx(m.x), inZone ? 1.3 : 0, wz(m.y), players[i], { r: 1, ring: m.cd > 1, t });
          if (i === s.king) sc.emoji([wx(m.x), 4.3, wz(m.y)], '👑', 1.2, { bias: -2.5 });
        });
        sc.end();
        hud(g, players, (s.me || []).map((m) => (m.sc || 0).toFixed(1) + 's'), { time: TIME - t });
      }
    };
  }
};
