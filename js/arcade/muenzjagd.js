// MÜNZJAGD – 2–4 Spieler sammeln 30 Sekunden lang Münzen. Stachelkugeln kosten Münzen!
import { W, H, text, bg, circle, clamp, hud, token } from './engine.js';
import { drawEmoji, drawGlow } from '../gfx/sprites.js';

const TIME = 30;
const STARTS = [[120, 120], [W - 120, H - 120], [W - 120, 120], [120, H - 120]];
const r1 = (n) => Math.round(n * 10) / 10;

export default {
  id: 'muenzjagd', name: 'Münzjagd', icon: '🪙', min: 2, max: 4,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Sammle in 30 Sekunden die meisten Münzen.',
  help: 'Mit den RICHTUNGSTASTEN laufen und Münzen einsammeln. Große Münzen = 5. Stachelkugeln kosten 3 Münzen!',

  create(players, api) {
    const addCoin = (s) => s.coins.push({ x: r1(40 + Math.random() * (W - 80)), y: r1(60 + Math.random() * (H - 100)), big: Math.random() < 0.12 });
    const inst = {
      s: {
        time: 0, spawn: 0, coins: [],
        me: players.map((p, i) => ({ x: STARTS[i][0], y: STARTS[i][1], r: 20, coins: 0, stun: 0 })),
        spikes: [0, 1].map((i) => ({ x: W / 2, y: H / 2, vx: (i ? 1 : -1) * 170, vy: (i ? -1 : 1) * 130, r: 18 }))
      },
      update(dt) {
        const s = this.s;
        s.coins = s.coins || [];
        s.time += dt; s.spawn += dt;
        if (s.spawn > 0.5 && s.coins.length < 12) { s.spawn = 0; addCoin(s); }
        s.me.forEach((m, i) => {
          if (m.stun > 0) { m.stun -= dt; return; }
          let dx = 0; let dy = 0;
          if (api.held(players[i], 'left')) dx -= 1;
          if (api.held(players[i], 'right')) dx += 1;
          if (api.held(players[i], 'up')) dy -= 1;
          if (api.held(players[i], 'down')) dy += 1;
          const len = Math.hypot(dx, dy) || 1;
          m.x = r1(clamp(m.x + (dx / len) * 330 * dt, m.r, W - m.r));
          m.y = r1(clamp(m.y + (dy / len) * 330 * dt, m.r + 40, H - m.r));
        });
        for (let a = 0; a < s.me.length; a++) for (let b = a + 1; b < s.me.length; b++) {
          const A = s.me[a]; const B = s.me[b];
          const d = Math.hypot(A.x - B.x, A.y - B.y);
          if (d > 0 && d < A.r + B.r) {
            const push = (A.r + B.r - d) / 2; const nx = (A.x - B.x) / d; const ny = (A.y - B.y) / d;
            A.x += nx * push; A.y += ny * push; B.x -= nx * push; B.y -= ny * push;
          }
        }
        for (let c = s.coins.length - 1; c >= 0; c--) {
          const co = s.coins[c];
          const hit = s.me.findIndex((m) => Math.hypot(m.x - co.x, m.y - co.y) < m.r + 12);
          if (hit >= 0) { s.me[hit].coins += co.big ? 5 : 1; s.coins.splice(c, 1); api.sfx.coin(); }
        }
        s.spikes.forEach((sp) => {
          sp.x = r1(sp.x + sp.vx * dt); sp.y = r1(sp.y + sp.vy * dt);
          if (sp.x < sp.r || sp.x > W - sp.r) sp.vx *= -1;
          if (sp.y < sp.r + 40 || sp.y > H - sp.r) sp.vy *= -1;
          s.me.forEach((m) => {
            if (m.stun <= 0 && Math.hypot(m.x - sp.x, m.y - sp.y) < m.r + sp.r) { m.coins = Math.max(0, m.coins - 3); m.stun = 1; api.sfx.bad(); }
          });
        });
        if (s.time >= TIME) api.end(s.me.map((m) => m.coins), s.me.map((m) => m.coins + ' Münzen'));
      },
      draw(g) {
        const s = this.s; const t = s.time || 0;
        bg(g, '#14532d', '#052e16');
        (s.coins || []).forEach((c) => { if (!c) return; drawGlow(g, c.x, c.y, c.big ? 14 : 9, '#fde047', c.big ? 18 : 10); drawEmoji(g, '🪙', c.x, c.y + Math.sin(t * 4 + c.x) * 2, c.big ? 34 : 22); });
        (s.spikes || []).forEach((sp) => { if (!sp) return; g.save(); g.translate(sp.x, sp.y); g.rotate(t * 3); circle(g, 0, 0, sp.r, '#64748b');
          g.fillStyle = '#cbd5e1'; for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(sp.r - 4, -5); g.lineTo(sp.r + 7, 0); g.lineTo(sp.r - 4, 5); g.fill(); } g.restore(); });
        (s.me || []).forEach((m, i) => { if (m) token(g, m.x, m.y, m.r || 18, players[i], { flash: m.stun > 0 && Math.floor(t * 12) % 2 }); });
        hud(g, players, players.map((_, i) => `${s.me?.[i]?.coins || 0} 🪙`), { time: Math.max(0, TIME - t) });
      }
    };
    for (let i = 0; i < 8; i++) addCoin(inst.s);
    return inst;
  }
};
