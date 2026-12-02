// KANONEN-CHAOS (3D) – 2–8 Spieler. Kanonenkugeln rollen über die Plattform – rechtzeitig springen!
import { W, H, hud, banner } from './engine.js';
import { Scene3D, pawn } from '../gfx/mini3d.js';

const R = 13; const TIME = 50; const SPEED = 8.5;

export default {
  id: 'kanonen', name: 'Kanonen-Chaos', icon: '🏴‍☠️', min: 2, max: 8, is3d: true,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: '3D: Spring über die rollenden Kanonenkugeln und bleib auf der Plattform!',
  help: 'RICHTUNGSTASTEN = laufen, AKTIONSTASTE = springen. Von allen Seiten rollen Kanonenkugeln über die runde Plattform. Getroffen = ein Leben weniger und weggeschleudert. Runtergefallen = auch. 3 Leben – wer am längsten durchhält, gewinnt!',

  create(players, api) {
    const n = players.length;
    const me = players.map((_, i) => { const a = (i / n) * Math.PI * 2; return { x: Math.cos(a) * 5, z: Math.sin(a) * 5, y: 0, vy: 0, vx: 0, vz: 0, lives: 3, inv: 0, out: 0 }; });
    let scene = null;
    return {
      s: { time: 0, me, balls: [], next: 1.5, outs: 0 },
      update(dt) {
        const s = this.s; s.time += dt; s.balls = s.balls || [];
        s.next -= dt;
        const lvl = Math.min(1, s.time / 40);
        if (s.next <= 0) {
          s.next = 1.4 - lvl * 0.9;
          const a = Math.floor(Math.random() * 8) * (Math.PI / 4); const off = (Math.random() - 0.5) * R * 1.2;
          const dx = -Math.cos(a); const dz = -Math.sin(a);
          s.balls.push([Math.cos(a) * (R + 3) - dz * off, Math.sin(a) * (R + 3) + dx * off, dx * (9 + lvl * 7), dz * (9 + lvl * 7), Math.random() < 0.15 ? 1.6 : 1]);
          api.sfx.boom();
        }
        s.balls.forEach((b) => { b[0] += b[2] * dt; b[1] += b[3] * dt; });
        s.balls = s.balls.filter((b) => Math.hypot(b[0], b[1]) < R + 6);
        s.me.forEach((m, i) => {
          if (m.out) return;
          const p = players[i];
          let dx = 0; let dz = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dz -= 1; if (api.held(p, 'down')) dz += 1;
          const l = Math.hypot(dx, dz) || 1;
          m.x += ((dx / l) * SPEED + m.vx) * dt; m.z += ((dz / l) * SPEED + m.vz) * dt;
          m.vx *= Math.pow(0.08, dt); m.vz *= Math.pow(0.08, dt);
          if (api.pressed(p, 'action') && m.y <= 0.001) { m.vy = 10; api.sfx.step(); }
          m.vy -= 28 * dt; m.y = Math.max(0, m.y + m.vy * dt);
          m.inv = Math.max(0, m.inv - dt);
          const hurt = (kx, kz) => {
            m.lives--; m.inv = 1.4; m.vx = kx; m.vz = kz; api.sfx.bad();
            if (m.lives <= 0) { s.outs++; m.out = s.outs; }
          };
          if (m.inv <= 0) s.balls.forEach((b) => { if (m.y < 1.1 * b[4] && Math.hypot(m.x - b[0], m.z - b[1]) < 1.1 + b[4] * 0.7) hurt(b[2] * 1.4, b[3] * 1.4); });
          if (Math.hypot(m.x, m.z) > R + 0.6) { if (m.inv <= 0) hurt(0, 0); m.x = 0; m.z = 0; m.vx = 0; m.vz = 0; m.y = 6; }   // runtergefallen
          m.x = Math.round(m.x * 100) / 100; m.z = Math.round(m.z * 100) / 100; m.y = Math.round(m.y * 100) / 100;
        });
        const alive = s.me.filter((m) => !m.out).length;
        if (alive <= 1 || s.time >= TIME) api.end(s.me.map((m) => (m.out ? m.out : 100 + m.lives)), s.me.map((m) => (m.out ? `💥 ${m.out}. raus` : '❤️'.repeat(m.lives) + ' überlebt')));
      },
      draw(g) {
        const s = this.s; const t = s.time || 0;
        if (!scene || scene.g !== g) scene = new Scene3D(g, W, H);
        const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0c4a6e'); bg.addColorStop(1, '#082f49');
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        scene.camera([0, 24, 25], [0, -1, 1.5], 52);
        scene.begin();
        for (let k = 0; k < 24; k++) { const a = t * 0.4 + k; scene.disc(Math.cos(k * 2.4) * (R + 6 + (k % 5) * 3), -3, Math.sin(k * 2.4) * (R + 6 + (k % 5) * 3), 0.9, '#bae6fd', { alpha: 0.2 + 0.15 * Math.sin(a), under: true, rz: 0.3, n: 8 }); }
        scene.prism(0, -3, 0, R + 0.4, 3, 28, '#78716c', { top: '#a8a29e', under: true });
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; scene.disc(Math.cos(a) * R * 0.6, 0.01, Math.sin(a) * R * 0.6, 1.2, k % 2 ? '#fbbf24' : '#f472b6', { alpha: 0.5, bias: 1 }); }
        scene.disc(0, 0.015, 0, R * 0.25, '#fde68a', { alpha: 0.35, bias: 1 });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2; const x = Math.cos(a) * (R + 3.2); const z = Math.sin(a) * (R + 3.2);
          scene.prism(x, -1.5, z, 1.4, 1.6, 8, '#334155', { top: '#475569' });
          scene.prism(x - Math.cos(a) * 0.6, 0.1, z - Math.sin(a) * 0.6, 0.75, 0.9, 8, '#111827', { top: '#000000' });
        }
        (s.balls || []).forEach((b) => {
          const r = 0.9 * b[4];
          scene.disc(b[0] + 0.3, 0.03, b[1] + 0.3, r, [0, 0, 0], { alpha: 0.35, bias: 0.8 });
          scene.sprite([b[0], r, b[1]], (gg, x, y, k) => {
            const rr2 = r * k; const gr = gg.createRadialGradient(x - rr2 * 0.4, y - rr2 * 0.4, rr2 * 0.1, x, y, rr2);
            gr.addColorStop(0, b[4] > 1 ? '#fca5a5' : '#9ca3af'); gr.addColorStop(1, b[4] > 1 ? '#7f1d1d' : '#111827');
            gg.fillStyle = gr; gg.beginPath(); gg.arc(x, y, rr2, 0, Math.PI * 2); gg.fill();
          });
        });
        (s.me || []).forEach((m, i) => {
          if (m.out) return;
          if (m.inv > 0 && Math.floor(t * 12) % 2) return;
          pawn(scene, m.x, 0, m.z, players[i], { r: 0.85, hop: m.y });
        });
        scene.end();
        hud(g, players, (s.me || []).map((m) => (m.out ? '💀' : '❤️'.repeat(Math.max(0, m.lives)))), { time: TIME - t });
        if (t < 1.5) banner(g, 'Springen mit der Aktionstaste!', '#e0f2fe');
      }
    };
  }
};
