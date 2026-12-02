// PLATTFORM-PANIK (3D) – 2–8 Spieler. Jede Platte, auf der du stehst, wackelt und stürzt in die Lava!
import { W, H, hud, r1, banner } from './engine.js';
import { Scene3D, pawn, mix } from '../gfx/mini3d.js';

const COLS = 8; const ROWS = 6; const T = 4; const TIME = 70; const SPEED = 9;
const X0 = -((COLS - 1) * T) / 2; const Z0 = -((ROWS - 1) * T) / 2;
const tileAt = (x, z) => { const c = Math.round((x - X0) / T); const r = Math.round((z - Z0) / T); return c >= 0 && r >= 0 && c < COLS && r < ROWS ? r * COLS + c : -1; };

export default {
  id: 'panik', name: 'Plattform-Panik', icon: '🌋', min: 2, max: 8, is3d: true,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: '3D: Die Platten unter dir stürzen in die Lava – wer bleibt am längsten oben?',
  help: 'RICHTUNGSTASTEN = laufen, AKTIONSTASTE = springen. Jede Platte, auf der du stehst, wackelt kurz und fällt dann in die Lava. Spring über Löcher! Wer runterfällt, ist raus. Der Letzte gewinnt.',

  create(players, api) {
    const n = players.length;
    const me = players.map((_, i) => {
      const a = (i / n) * Math.PI * 2;
      return { x: r1(Math.cos(a) * 9), z: r1(Math.sin(a) * 6), y: 0, vy: 0, out: 0, fall: 0 };
    });
    let scene = null;
    return {
      s: { time: 0, tiles: Array(COLS * ROWS).fill(0), me, outs: 0, rnd: 3 },
      update(dt) {
        const s = this.s;
        s.time += dt;
        if (s.time < 1.2) return;
        // zufällige Platten wackeln mit der Zeit immer öfter
        s.rnd -= dt;
        if (s.rnd <= 0) { s.rnd = Math.max(0.5, 2.6 - s.time / 25); const free = s.tiles.map((t, i) => (t === 0 ? i : -1)).filter((i) => i >= 0); if (free.length) s.tiles[free[Math.floor(Math.random() * free.length)]] = 1.4; }
        s.tiles = s.tiles.map((t) => (t > 0 ? Math.max(-0.01, t - dt) : t < 0 ? Math.max(-3, t - dt) : 0)).map((t) => (t === -0.01 ? -0.02 : Math.round(t * 100) / 100));
        s.me.forEach((m, i) => {
          if (m.out) { m.fall += dt; return; }
          const p = players[i];
          let dx = 0; let dz = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dz -= 1; if (api.held(p, 'down')) dz += 1;
          const l = Math.hypot(dx, dz) || 1;
          m.x += (dx / l) * SPEED * dt; m.z += (dz / l) * SPEED * dt;
          if (api.pressed(p, 'action') && m.y <= 0.001) { m.vy = 9.5; api.sfx.step(); }
          m.vy -= 26 * dt; m.y = Math.max(0, m.y + m.vy * dt);
          const k = tileAt(m.x, m.z);
          const onTile = k >= 0 && s.tiles[k] >= 0;
          if (m.y <= 0 && !onTile) { m.vy = Math.min(m.vy, 0); m.y = -0.01; s.outs++; m.out = s.outs; m.fall = 0; api.sfx.boom(); return; }
          if (m.y <= 0) { m.vy = 0; if (s.tiles[k] === 0) s.tiles[k] = 1.0; }
        });
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
          const A = s.me[a]; const B = s.me[b]; if (A.out || B.out) continue;
          const dx = B.x - A.x; const dz = B.z - A.z; const d = Math.hypot(dx, dz);
          if (d > 0 && d < 1.9) { const k = (1.9 - d) / 2; A.x -= (dx / d) * k; A.z -= (dz / d) * k; B.x += (dx / d) * k; B.z += (dz / d) * k; }
        }
        s.me.forEach((m) => { m.x = Math.round(m.x * 100) / 100; m.z = Math.round(m.z * 100) / 100; m.y = Math.round(m.y * 100) / 100; });
        const alive = s.me.filter((m) => !m.out).length;
        if (alive <= 1 || s.time >= TIME) api.end(s.me.map((m) => (m.out ? m.out : 100)), s.me.map((m) => (m.out ? `🌋 ${m.out}. raus` : '🏆 überlebt')));
      },
      draw(g) {
        const s = this.s;
        if (!scene || scene.g !== g) scene = new Scene3D(g, W, H);
        const t = s.time || 0;
        const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1a0505'); bg.addColorStop(0.45, '#7f1d1d'); bg.addColorStop(1, '#f97316');
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        scene.camera([Math.sin(t * 0.15) * 3, 30, 27], [0, -1, 2], 50);
        scene.begin();
        // Lava-Blasen
        for (let k = 0; k < 18; k++) { const a = (t * 0.6 + k * 1.7) % 3; scene.disc(-24 + ((k * 37) % 48), -8, -18 + ((k * 53) % 40), 0.6 + a * 0.5, '#fde047', { alpha: 0.5 - a * 0.15, under: true, n: 10 }); }
        (s.tiles || []).forEach((tt, i) => {
          const c = i % COLS; const r = Math.floor(i / COLS);
          const x = X0 + c * T; const z = Z0 + r * T;
          if (tt < -2.5) return;
          const shake = tt > 0 ? Math.sin(t * 60 + i) * 0.12 * (1.4 - tt) : 0;
          const y = tt < 0 ? tt * tt * -6 : 0;
          const base = (c + r) % 2 ? '#0e7490' : '#6d28d9';
          const col = tt > 0 ? mix(base, '#ef4444', Math.min(1, (1.4 - tt) / 1.2)) : base;
          // Seiten, die von einer ruhigen Nachbarplatte verdeckt sind, gar nicht erst zeichnen (spart viel)
          const calm = (cc, rr) => cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS && s.tiles[rr * COLS + cc] === 0;
          const skip = tt === 0 ? (calm(c + 1, r) ? 'r' : '') + (calm(c - 1, r) ? 'l' : '') : '';
          scene.box(x + shake, y - 1.2, z, T - 0.25, 1.2, T - 0.25, mix(col, '#000000', 0.3), { top: col, under: true, skip });
        });
        (s.me || []).forEach((m, i) => {
          if (m.out) { const yy = -m.fall * m.fall * 14; if (yy > -14) pawn(scene, m.x, yy, m.z, players[i], { r: 0.85 }); return; }
          pawn(scene, m.x, 0, m.z, players[i], { r: 0.85, hop: m.y });
        });
        scene.end();
        hud(g, players, (s.me || []).map((m) => (m.out ? '🌋' : '🧍')), { time: TIME - t });
        if (t < 1.2) banner(g, 'Bleib in Bewegung!', '#fed7aa');
      }
    };
  }
};
