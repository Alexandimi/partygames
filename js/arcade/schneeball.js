// SCHNEEBALLSCHLACHT – 2–8 Spieler. Laufen, zielen, werfen – hinter Schneewänden in Deckung gehen!
import { W, H, text, bg, rr, token, hud, r1, clamp, circle } from './engine.js';

const TOP = 42; const TIME = 45; const SPEED = 240; const BALL = 520;
const WALLS = [[300, 150, 26, 110], [634, 150, 26, 110], [300, 340, 26, 110], [634, 340, 26, 110], [440, 260, 80, 24]];
const inWall = (x, y, r = 0) => WALLS.some(([wx, wy, ww, wh]) => x + r > wx && x - r < wx + ww && y + r > wy && y - r < wy + wh);

export default {
  id: 'schneeball', name: 'Schneeballschlacht', icon: '☃️', min: 2, max: 8,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Triff die anderen mit Schneebällen – Deckung hilft!',
  help: 'RICHTUNGSTASTEN = laufen (du wirfst in Laufrichtung), AKTIONSTASTE = Schneeball werfen. Jeder Treffer = 1 Punkt, der Getroffene friert kurz ein. Hinter den Schneewänden bist du sicher.',

  create(players, api) {
    const n = players.length;
    const me = players.map((_, i) => {
      const a = (i / n) * Math.PI * 2;
      return { x: r1(W / 2 + Math.cos(a) * 380), y: r1(TOP + (H - TOP) / 2 + Math.sin(a) * 200), fx: Math.cos(a + Math.PI) > 0 ? 1 : -1, fy: 0, sc: 0, cd: 0, frz: 0 };
    });
    return {
      s: { time: 0, me, balls: [] },
      update(dt) {
        const s = this.s;
        s.balls = s.balls || [];
        s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          m.cd = Math.max(0, m.cd - dt); m.frz = Math.max(0, m.frz - dt);
          if (m.frz > 0) { api.pressed(p, 'action'); return; }
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy);
          if (l) {
            m.fx = dx / l; m.fy = dy / l;
            const nx = clamp(m.x + m.fx * SPEED * dt, 20, W - 20); const ny = clamp(m.y + m.fy * SPEED * dt, TOP + 20, H - 20);
            if (!inWall(nx, m.y, 16)) m.x = r1(nx);
            if (!inWall(m.x, ny, 16)) m.y = r1(ny);
          }
          if (api.pressed(p, 'action') && m.cd <= 0) {
            m.cd = 0.45;
            s.balls.push([r1(m.x + m.fx * 24), r1(m.y + m.fy * 24), r1(m.fx * BALL), r1(m.fy * BALL), i, 1.4]);
            api.sfx.step();
          }
        });
        for (let k = s.balls.length - 1; k >= 0; k--) {
          const b = s.balls[k];
          b[0] = r1(b[0] + b[2] * dt); b[1] = r1(b[1] + b[3] * dt); b[5] -= dt;
          let gone = b[5] <= 0 || b[0] < 0 || b[0] > W || b[1] < TOP || b[1] > H || inWall(b[0], b[1], 4);
          if (!gone) {
            const hit = s.me.findIndex((m, j) => j !== b[4] && Math.hypot(m.x - b[0], m.y - b[1]) < 24);
            if (hit >= 0) {
              gone = true;
              if (s.me[hit].frz <= 0) { s.me[b[4]].sc++; s.me[hit].frz = 0.9; api.sfx.coin(); }
            }
          }
          if (gone) s.balls.splice(k, 1);
        }
        if (s.time >= TIME) api.end(s.me.map((m) => m.sc), s.me.map((m) => m.sc + ' Treffer'));
      },
      draw(g) {
        const s = this.s;
        bg(g, '#e0f2fe', '#f8fafc', false);
        for (let k = 0; k < 40; k++) circle(g, (k * 233) % W, TOP + ((k * 97 + (s.time || 0) * 30 * ((k % 3) + 1)) % (H - TOP)), 2 + (k % 3), 'rgba(148,163,184,.5)');
        WALLS.forEach(([x, y, w, h]) => { rr(g, x + 2, y + 6, w, h, 10, 'rgba(30,64,175,.22)'); rr(g, x, y, w, h, 10, '#fff'); rr(g, x + 3, y + 3, w - 6, 6, 3, '#dbeafe'); });
        (s.balls || []).forEach((b) => { if (!b) return; circle(g, b[0] + 1.5, b[1] + 3, 7, 'rgba(0,0,0,.18)'); circle(g, b[0], b[1], 7, '#fff'); circle(g, b[0] - 2, b[1] - 2, 3, '#e2e8f0'); });
        (s.me || []).forEach((m, i) => {
          token(g, m.x, m.y, 18, players[i], { flash: m.frz > 0 });
          if (m.frz > 0) text(g, '🥶', m.x + 18, m.y - 18, 18);
          g.strokeStyle = players[i].color; g.lineWidth = 3; g.beginPath(); g.moveTo(m.x + m.fx * 24, m.y + m.fy * 24); g.lineTo(m.x + m.fx * 34, m.y + m.fy * 34); g.stroke();
        });
        hud(g, players, (s.me || []).map((m) => m.sc + ' ❄️'), { time: TIME - (s.time || 0) });
      }
    };
  }
};
