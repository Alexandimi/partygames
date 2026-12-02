// HÜHNERJAGD – 2–8 Spieler. Fang so viele Hühner wie möglich! Das goldene Huhn zählt dreifach.
import { W, H, text, hud, rr, token, clamp, r1, banner } from './engine.js';
import { cached, drawEmoji, drawGlow } from '../gfx/sprites.js';

const TOP = 42; const TIME = 35; const SPEED = 210; const DASH = 520; const HEN = 8;
const X0 = 40; const Y0 = TOP + 30; const X1 = W - 40; const Y1 = H - 30;

function farmImage() {
  return cached('huehner-farm', W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#86efac'); gr.addColorStop(1, '#4ade80'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 160; k++) { g.fillStyle = k % 2 ? 'rgba(22,101,52,.25)' : 'rgba(255,255,255,.15)'; g.fillRect((k * 131) % W, (k * 71) % H, 3, 8); }
    // Zaun
    g.strokeStyle = '#92400e'; g.lineWidth = 6; g.strokeRect(X0 - 14, Y0 - 14, X1 - X0 + 28, Y1 - Y0 + 28);
    g.strokeStyle = '#b45309'; g.lineWidth = 3; g.strokeRect(X0 - 8, Y0 - 8, X1 - X0 + 16, Y1 - Y0 + 16);
    for (let x = X0 - 14; x <= X1 + 14; x += 46) { rr(g, x - 4, Y0 - 22, 8, 18, 3, '#78350f'); rr(g, x - 4, Y1 + 6, 8, 18, 3, '#78350f'); }
    [[120, 140], [W - 140, 160], [W / 2, H - 80]].forEach(([x, y]) => drawEmoji(g, '🌾', x, y, 34));
  });
}

export default {
  id: 'huehner', name: 'Hühnerjagd', icon: '🐔', min: 2, max: 8,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Fang die flinken Hühner – das goldene zählt dreifach!',
  help: 'Lauf mit den Richtungstasten in die Hühner hinein, um sie zu fangen. AKTIONSTASTE = Sprint (alle 3 Sekunden). Die Hühner flüchten vor dir! Das goldene Huhn 🐓✨ bringt 3 Punkte. 35 Sekunden.',

  create(players, api) {
    const n = players.length;
    const spawn = (gold = 0) => ({ x: r1(X0 + 60 + Math.random() * (X1 - X0 - 120)), y: r1(Y0 + 40 + Math.random() * (Y1 - Y0 - 80)), vx: 0, vy: 0, g: gold, t: Math.random() * 2, cd: 0 });
    const me = players.map((_, i) => { const a = (i / n) * Math.PI * 2; return { x: r1(W / 2 + Math.cos(a) * 300), y: r1((Y0 + Y1) / 2 + Math.sin(a) * 160), sc: 0, dash: 0, cd: 0, fx: 0 }; });
    return {
      s: { time: 0, me, hens: Array.from({ length: HEN }, () => spawn()), goldAt: 8 },
      update(dt) {
        const s = this.s; s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          let dx = (api.held(p, 'right') ? 1 : 0) - (api.held(p, 'left') ? 1 : 0); let dy = (api.held(p, 'down') ? 1 : 0) - (api.held(p, 'up') ? 1 : 0);
          const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
          m.cd = Math.max(0, m.cd - dt); m.dash = Math.max(0, m.dash - dt); m.fx = Math.max(0, m.fx - dt);
          if (api.pressed(p, 'action') && m.cd <= 0) { m.dash = 0.22; m.cd = 3; api.sfx.step(); }
          const sp = m.dash > 0 ? DASH : SPEED;
          m.x = r1(clamp(m.x + dx * sp * dt, X0, X1)); m.y = r1(clamp(m.y + dy * sp * dt, Y0, Y1));
        });
        if (s.time >= s.goldAt && !s.hens.some((h) => h.g)) { s.hens.push(spawn(1)); s.goldAt = s.time + 12; }
        s.hens.forEach((h) => {
          if (h.cd > 0) { h.cd -= dt; return; }
          // vor dem nächsten Spieler flüchten, sonst herumpicken
          let near = null; let nd = 1e9;
          s.me.forEach((m) => { const d = Math.hypot(m.x - h.x, m.y - h.y); if (d < nd) { nd = d; near = m; } });
          h.t -= dt;
          if (near && nd < 150) { const k = (h.g ? 175 : 150) / (nd || 1); h.vx = (h.x - near.x) * k; h.vy = (h.y - near.y) * k; }
          else if (h.t <= 0) { const a = Math.random() * Math.PI * 2; const v = Math.random() < 0.4 ? 0 : 70; h.vx = Math.cos(a) * v; h.vy = Math.sin(a) * v; h.t = 0.8 + Math.random() * 1.4; }
          h.x += h.vx * dt; h.y += h.vy * dt;
          if (h.x < X0 + 10 || h.x > X1 - 10) { h.vx = -h.vx * 0.8; h.x = clamp(h.x, X0 + 10, X1 - 10); }
          if (h.y < Y0 + 10 || h.y > Y1 - 10) { h.vy = -h.vy * 0.8; h.y = clamp(h.y, Y0 + 10, Y1 - 10); }
          h.x = r1(h.x); h.y = r1(h.y); h.vx = r1(h.vx); h.vy = r1(h.vy);
          const catcher = s.me.findIndex((m) => Math.hypot(m.x - h.x, m.y - h.y) < 30);
          if (catcher >= 0) {
            s.me[catcher].sc += h.g ? 3 : 1; s.me[catcher].fx = 0.6; api.sfx.coin();
            Object.assign(h, spawn(0), { cd: 0.8, x: Math.random() < 0.5 ? X0 + 15 : X1 - 15 });
            if (h.g) h.g = 0;
          }
        });
        if (s.time >= TIME) api.end(s.me.map((m) => m.sc), s.me.map((m) => `${m.sc} ${m.sc === 1 ? 'Huhn' : 'Hühner'}`));
      },
      draw(g) {
        const s = this.s; const t = s.time || 0;
        g.drawImage(farmImage(), 0, 0, W, H);
        const hens = s.hens || []; const me = s.me || [];
        hens.forEach((h) => {
          if (!h || h.cd > 0) return;
          const hop = Math.abs(Math.sin(t * 10 + h.x)) * (Math.hypot(h.vx || 0, h.vy || 0) > 20 ? 5 : 1.5);
          if (h.g) drawGlow(g, h.x, h.y - 6, 18, '#fde047', 20);
          g.save(); g.translate(h.x, h.y - hop); if ((h.vx || 0) > 0) g.scale(-1, 1);
          drawEmoji(g, h.g ? '🐓' : '🐔', 0, 0, h.g ? 36 : 30); g.restore();
        });
        me.forEach((m, i) => {
          if (!m) return;
          if (m.dash > 0) { g.globalAlpha = 0.35; token(g, m.x, m.y, 20, players[i]); g.globalAlpha = 1; }
          token(g, m.x, m.y, 20, players[i]);
          if (m.fx > 0) text(g, '+🐔', m.x, m.y - 34 - (0.6 - m.fx) * 30, 18, '#fff');
        });
        hud(g, players, me.map((m) => m?.sc ?? 0), { time: Math.max(0, TIME - t) });
        if (t < 1.8) banner(g, 'Fangt die Hühner!', '#14532d');
      }
    };
  }
};
