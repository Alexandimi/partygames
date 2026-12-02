// PING-PONG – 2 Spieler. Wer zuerst 5 Punkte hat, gewinnt.
// Aufbau jedes Minispiels: der komplette Zustand steckt in "s" (wichtig für Online:
// der Gastgeber schickt "s" an alle, die anderen zeichnen nur).
import { W, H, text, bg, circle, clamp } from './engine.js';

const TARGET = 5;

export default {
  id: 'pong', name: 'Ping-Pong', icon: '🏓', min: 2, max: 2,
  predict: true, self: 'pads',   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Klassisches Pong – wer zuerst 5 Punkte hat.',
  help: 'Schläger mit HOCH/RUNTER bewegen. Wer zuerst 5 Punkte hat, gewinnt.',

  create(players, api) {
    const serve = (s, dir) => { s.ball = { x: W / 2, y: H / 2, vx: 380 * dir, vy: (Math.random() * 2 - 1) * 180, r: 10 }; s.wait = 0.8; };
    const inst = {
      s: { pads: players.map((p, i) => ({ x: i === 0 ? 34 : W - 48, y: H / 2 - 55, w: 14, h: 110, score: 0 })), ball: null, wait: 0.8 },
      update(dt) {
        const s = this.s;
        s.pads.forEach((pd, i) => {
          let v = 0;
          if (api.held(players[i], 'up')) v -= 1;
          if (api.held(players[i], 'down')) v += 1;
          pd.y = clamp(pd.y + v * 560 * dt, 0, H - pd.h);
        });
        if (s.wait > 0) { s.wait -= dt; return; }
        const b = s.ball;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }
        if (b.y > H - b.r) { b.y = H - b.r; b.vy = -Math.abs(b.vy); }
        const [L, R] = s.pads;
        const hit = (pd, dir) => {
          b.vx = Math.min(950, Math.abs(b.vx) * 1.07) * dir;
          b.vy += ((b.y - (pd.y + pd.h / 2)) / (pd.h / 2)) * 280;
          api.sfx.hit();
        };
        if (b.vx < 0 && b.x - b.r <= L.x + L.w && b.x > L.x && b.y > L.y - b.r && b.y < L.y + L.h + b.r) hit(L, 1);
        if (b.vx > 0 && b.x + b.r >= R.x && b.x < R.x + R.w && b.y > R.y - b.r && b.y < R.y + R.h + b.r) hit(R, -1);
        if (b.x < -30) { R.score++; api.sfx.coin(); serve(s, -1); }
        if (b.x > W + 30) { L.score++; api.sfx.coin(); serve(s, 1); }
        if (L.score >= TARGET || R.score >= TARGET) api.end(s.pads.map((p) => p.score), s.pads.map((p) => p.score + (p.score === 1 ? ' Punkt' : ' Punkte')));
      },
      draw(g) {
        const s = this.s;
        bg(g, '#0d1a3a', '#081024');
        g.setLineDash([12, 14]); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.setLineDash([]);
        (s.pads || []).forEach((pd, i) => {
          g.fillStyle = players[i].color;
          g.fillRect(pd.x, pd.y, pd.w, pd.h);
          text(g, String(pd.score), i === 0 ? W / 2 - 80 : W / 2 + 80, 60, 64, players[i].color);
          text(g, players[i].avatar + ' ' + players[i].name, i === 0 ? 120 : W - 120, 24, 20, '#fff');
        });
        if (s.ball) circle(g, s.ball.x, s.ball.y, s.ball.r, '#ffd166');
      }
    };
    serve(inst.s, Math.random() < 0.5 ? -1 : 1);
    return inst;
  }
};
