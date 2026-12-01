// FLATTER-FLUCHT – 2–8 Spieler. Flattern, durch die Lücken fliegen, nicht abstürzen!
import { W, H, text, bg, rr, token, hud, r1 } from './engine.js';

const GRAV = 1300; const FLAP = -420; const GAP0 = 210; const PIPE_W = 80; const GROUND = H - 34;

export default {
  id: 'flappy', name: 'Flatter-Flucht', icon: '🐦', min: 2, max: 8,
  short: 'Flattere durch die Lücken – wer am weitesten kommt, gewinnt.',
  help: 'AKTIONSTASTE oder HOCH = flattern. Fliege durch die Lücken zwischen den Säulen. Wer eine Säule oder den Boden berührt, ist raus. Wer am weitesten kommt, gewinnt!',

  create(players, api) {
    const n = players.length;
    const s = { dist: 0, speed: 190, pipes: [], nextPipe: 0, start: 1.2,
      b: players.map((_, i) => ({ y: r1(H / 2 - 40 + i * 12), vy: 0, out: 0 })) };
    return {
      s,
      update(dt) {
        const s = this.s;
        s.pipes = s.pipes || [];
        if (s.start > 0) { s.start -= dt; players.forEach((p) => { api.pressed(p, 'action'); api.pressed(p, 'up'); }); return; }
        s.dist += s.speed * dt;
        s.speed = Math.min(330, 190 + s.dist / 60);
        s.nextPipe -= s.speed * dt;
        if (s.nextPipe <= 0) {
          s.nextPipe = 330;
          const gap = Math.max(150, GAP0 - s.dist / 120);
          s.pipes.push({ x: W + 20, gy: r1(90 + Math.random() * (GROUND - 180 - gap)), gap: r1(gap) });
        }
        s.pipes.forEach((pp) => { pp.x = r1(pp.x - s.speed * dt); });
        s.pipes = s.pipes.filter((pp) => pp.x > -PIPE_W - 10);
        s.b.forEach((b, i) => {
          if (b.out) return;
          const p = players[i];
          if (api.pressed(p, 'action') || api.pressed(p, 'up')) {
            const L = api.lag ? Math.min(0.35, api.lag(p)) : 0;
            if (L > 0) {   // online: Flügelschlag so rechnen, als käme er ohne Verzögerung an
              const vy0 = b.vy - GRAV * L; const y0 = b.y - (vy0 * L + 0.5 * GRAV * L * L);
              b.y = r1(Math.max(14, y0 + FLAP * L + 0.5 * GRAV * L * L)); b.vy = FLAP + GRAV * L;
            } else b.vy = FLAP;
            api.sfx.step();
          }
          b.vy = Math.min(700, b.vy + GRAV * dt);
          b.y = r1(b.y + b.vy * dt);
          const bx = 200 + i * 10;
          if (b.y < 14) { b.y = 14; b.vy = Math.max(0, b.vy); }
          const hit = b.y > GROUND - 16
            || s.pipes.some((pp) => bx + 15 > pp.x && bx - 15 < pp.x + PIPE_W && (b.y - 14 < pp.gy || b.y + 14 > pp.gy + pp.gap));
          if (hit) { b.out = Math.max(1, Math.round(s.dist)); api.sfx.bad(); }
        });
        const alive = s.b.filter((b) => !b.out).length;
        if (alive <= (n > 1 ? 1 : 0) && (alive === 0 || s.b.some((b) => b.out))) {
          if (alive === 1) { const last = s.b.find((b) => !b.out); last.out = Math.round(s.dist) + 1; }
          api.end(s.b.map((b) => b.out), s.b.map((b) => Math.round(b.out / 10) + ' m'));
        }
      },
      draw(g) {
        const s = this.s;
        const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#38bdf8'); sky.addColorStop(1, '#bae6fd');
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        const d = s.dist || 0;
        g.fillStyle = 'rgba(255,255,255,.8)';
        for (let k = 0; k < 6; k++) { const x = ((k * 260 - d * 0.2) % (W + 200) + W + 200) % (W + 200) - 100; rr(g, x, 70 + (k % 3) * 60, 140, 40, 20, 'rgba(255,255,255,.75)'); }
        (s.pipes || []).forEach((pp) => {
          const grd = g.createLinearGradient(pp.x, 0, pp.x + PIPE_W, 0); grd.addColorStop(0, '#16a34a'); grd.addColorStop(0.5, '#4ade80'); grd.addColorStop(1, '#15803d');
          rr(g, pp.x, -10, PIPE_W, pp.gy + 10, 8, grd); rr(g, pp.x - 6, pp.gy - 26, PIPE_W + 12, 26, 6, '#15803d');
          rr(g, pp.x, pp.gy + pp.gap, PIPE_W, GROUND - pp.gy - pp.gap, 8, grd); rr(g, pp.x - 6, pp.gy + pp.gap, PIPE_W + 12, 26, 6, '#15803d');
        });
        g.fillStyle = '#a16207'; g.fillRect(0, GROUND, W, H - GROUND);
        g.fillStyle = '#65a30d'; g.fillRect(0, GROUND, W, 8);
        (s.b || []).forEach((b, i) => {
          const bx = 200 + i * 10;
          if (b.out) { g.globalAlpha = 0.35; token(g, bx, Math.min(b.y, GROUND - 16), 15, players[i]); g.globalAlpha = 1; return; }
          g.save(); g.translate(bx, b.y); g.rotate(Math.max(-0.5, Math.min(1, (b.vy || 0) / 700))); token(g, 0, 0, 16, players[i]); g.restore();
        });
        hud(g, players, (s.b || []).map((b) => (b.out ? '💥 ' + Math.round(b.out / 10) + 'm' : '🐦')));
        text(g, Math.round(d / 10) + ' m', W - 70, 70, 26, '#fff');
        if (s.start > 0) text(g, 'Flattern mit Aktionstaste / ⬆️', W / 2, H / 2 + 120, 30, '#fff');
      }
    };
  }
};
