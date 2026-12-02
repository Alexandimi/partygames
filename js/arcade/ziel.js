// ZIELSCHEIBEN – 2–8 Spieler. Fadenkreuz bewegen, Zielscheiben treffen, Bomben meiden!
import { W, H, text, bg, hud, clamp, r1, circle } from './engine.js';
import { drawEmoji } from '../gfx/sprites.js';

const TOP = 42; const TIME = 35; const AIM = 360;

export default {
  id: 'ziel', name: 'Zielscheiben', icon: '🎯', min: 2, max: 8,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Schieß die Zielscheiben schneller ab als die anderen.',
  help: 'RICHTUNGSTASTEN = Fadenkreuz bewegen, AKTIONSTASTE = schießen. 🎯 = 1 Punkt, ⭐ = 3 Punkte, 💣 = −3 Punkte. Zielscheiben werden mit der Zeit kleiner und verschwinden.',

  create(players, api) {
    const n = players.length;
    return {
      s: {
        time: 0, next: 0, tg: [], shots: [],
        me: players.map((_, i) => ({ x: r1(W * ((i + 0.5) / n)), y: H / 2, pts: 0, cd: 0 }))
      },
      update(dt) {
        const s = this.s;
        s.tg = s.tg || []; s.shots = s.shots || [];
        s.time += dt; s.next -= dt;
        if (s.next <= 0 && s.tg.length < 4 + n) {
          s.next = 0.45;
          const r = Math.random(); const kind = r < 0.14 ? 2 : r < 0.3 ? 3 : 1; // 1 Scheibe, 2 Stern, 3 Bombe
          s.tg.push({ x: r1(60 + Math.random() * (W - 120)), y: r1(TOP + 50 + Math.random() * (H - TOP - 100)), k: kind, life: kind === 2 ? 1.8 : 3.2, max: kind === 2 ? 1.8 : 3.2 });
        }
        s.tg.forEach((t) => { t.life -= dt; });
        s.tg = s.tg.filter((t) => t.life > 0);
        s.shots.forEach((sh) => { sh[3] -= dt; });
        s.shots = s.shots.filter((sh) => sh[3] > 0);
        s.me.forEach((m, i) => {
          const p = players[i];
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy) || 1;
          m.x = r1(clamp(m.x + (dx / l) * AIM * dt, 10, W - 10));
          m.y = r1(clamp(m.y + (dy / l) * AIM * dt, TOP + 10, H - 10));
          m.cd = Math.max(0, m.cd - dt);
          if (api.pressed(p, 'action') && m.cd <= 0) {
            m.cd = 0.25;
            s.shots.push([m.x, m.y, i, 0.3]);
            const hit = s.tg.findIndex((t) => Math.hypot(t.x - m.x, t.y - m.y) < 14 + 30 * (t.life / t.max));
            if (hit >= 0) {
              const t = s.tg.splice(hit, 1)[0];
              m.pts += t.k === 1 ? 1 : t.k === 2 ? 3 : -3;
              t.k === 3 ? api.sfx.bad() : api.sfx.coin();
            } else api.sfx.hit();
          }
        });
        if (s.time >= TIME) api.end(s.me.map((m) => m.pts), s.me.map((m) => m.pts + (m.pts === 1 ? ' Punkt' : ' Punkte')));
      },
      draw(g) {
        const s = this.s;
        bg(g, '#14532d', '#052e16');
        (s.tg || []).forEach((t) => {
          const r = 14 + 30 * (t.life / t.max);
          if (t.k === 1) { circle(g, t.x, t.y, r, '#fff'); circle(g, t.x, t.y, r * 0.72, '#ef4444'); circle(g, t.x, t.y, r * 0.45, '#fff'); circle(g, t.x, t.y, r * 0.2, '#ef4444'); }
          else if (t.k === 2) drawEmoji(g, '⭐', t.x, t.y, r * 1.6, { glow: '#fde047' });
          else text(g, '💣', t.x, t.y, r * 1.5);
        });
        (s.shots || []).forEach(([x, y, i, life]) => { g.save(); g.globalAlpha = life / 0.3; circle(g, x, y, 18 * (1.3 - life), players[i].color); g.restore(); });
        (s.me || []).forEach((m, i) => {
          const c = players[i].color;
          g.strokeStyle = c; g.lineWidth = 3;
          g.beginPath(); g.arc(m.x, m.y, 16, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.moveTo(m.x - 24, m.y); g.lineTo(m.x - 8, m.y); g.moveTo(m.x + 8, m.y); g.lineTo(m.x + 24, m.y);
          g.moveTo(m.x, m.y - 24); g.lineTo(m.x, m.y - 8); g.moveTo(m.x, m.y + 8); g.lineTo(m.x, m.y + 24); g.stroke();
          text(g, players[i].avatar, m.x + 22, m.y - 22, 16);
        });
        hud(g, players, (s.me || []).map((m) => m.pts), { time: TIME - (s.time || 0) });
      }
    };
  }
};
