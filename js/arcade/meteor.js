// METEORITENREGEN – 2–8 Spieler. Weich den einschlagenden Meteoriten aus! 3 Leben.
import { W, H, text, bg, token, hud, clamp, r1, circle } from './engine.js';
import { drawGlow } from '../gfx/sprites.js';

const TIME = 45; const TOP = 42; const SPEED = 300;

export default {
  id: 'meteor', name: 'Meteoritenregen', icon: '☄️', min: 2, max: 8,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Rote Kreise = gleich schlägt etwas ein. Weg da!',
  help: 'Mit den RICHTUNGSTASTEN ausweichen. Wo ein roter Kreis erscheint, schlägt kurz danach ein Meteorit ein. 3 Leben – wer am längsten überlebt, gewinnt.',

  create(players, api) {
    const n = players.length;
    return {
      s: {
        time: 0, next: 1, met: [], outs: 0,
        me: players.map((_, i) => ({ x: r1(W * ((i + 0.5) / n)), y: H - 80, lives: 3, inv: 0, out: 0 }))
      },
      update(dt) {
        const s = this.s;
        s.met = s.met || [];
        s.time += dt; s.next -= dt;
        const level = Math.min(1, s.time / 35);
        if (s.next <= 0) {
          s.next = 0.75 - level * 0.5;
          const alive = s.me.filter((m) => !m.out);
          const aim = Math.random() < 0.45 && alive.length ? alive[Math.floor(Math.random() * alive.length)] : null;
          const r = 40 + Math.random() * (40 + level * 40);
          s.met.push({ x: r1(aim ? aim.x + (Math.random() - 0.5) * 60 : 40 + Math.random() * (W - 80)), y: r1(aim ? aim.y + (Math.random() - 0.5) * 60 : TOP + 30 + Math.random() * (H - TOP - 60)), r: r1(r), t: r1(1.3 - level * 0.4), boom: 0 });
        }
        s.me.forEach((m, i) => {
          if (m.out) return;
          const p = players[i];
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy) || 1;
          m.x = r1(clamp(m.x + (dx / l) * SPEED * dt, 22, W - 22));
          m.y = r1(clamp(m.y + (dy / l) * SPEED * dt, TOP + 22, H - 22));
          m.inv = Math.max(0, m.inv - dt);
        });
        for (let k = s.met.length - 1; k >= 0; k--) {
          const mt = s.met[k];
          if (mt.boom) { mt.boom -= dt; if (mt.boom <= 0) s.met.splice(k, 1); continue; }
          mt.t -= dt;
          if (mt.t <= 0) {
            mt.boom = 0.35; api.sfx.boom();
            s.me.forEach((m) => {
              if (m.out || m.inv > 0 || Math.hypot(m.x - mt.x, m.y - mt.y) > mt.r + 14) return;
              m.lives--; m.inv = 1.3; api.sfx.bad();
              if (m.lives <= 0) { s.outs++; m.out = r1(s.time); }
            });
          }
        }
        const alive = s.me.filter((m) => !m.out).length;
        if (alive <= (n > 1 ? 1 : 0) || s.time >= TIME) {
          api.end(s.me.map((m) => (m.out ? m.out : 1000 + m.lives)), s.me.map((m) => (m.out ? m.out.toFixed(1) + ' s überlebt' : '❤️'.repeat(m.lives) + ' überlebt!')));
        }
      },
      draw(g) {
        const s = this.s;
        bg(g, '#2a1240', '#0d0716');
        for (let k = 0; k < 60; k++) circle(g, (k * 157) % W, TOP + ((k * 89) % (H - TOP)), (k % 3) * 0.6 + 0.6, 'rgba(255,255,255,.35)');
        (s.met || []).forEach((mt) => {
          if (mt.boom) {
            const a = mt.boom / 0.35;
            g.save(); g.globalAlpha = a; drawGlow(g, mt.x, mt.y, mt.r * (1.3 - a * 0.3), '#fb923c', 34); circle(g, mt.x, mt.y, mt.r * 0.6, '#fde68a'); g.restore();
            return;
          }
          const warn = 1 - mt.t / 1.3;
          g.strokeStyle = `rgba(239,68,68,${0.4 + warn * 0.6})`; g.lineWidth = 4; g.setLineDash([10, 8]);
          g.beginPath(); g.arc(mt.x, mt.y, mt.r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
          g.fillStyle = `rgba(239,68,68,${0.08 + warn * 0.2})`; g.fill();
          // fallender Meteor
          const fy = mt.y - mt.t * 420; const fx = mt.x - mt.t * 160;
          g.save();
          g.strokeStyle = 'rgba(251,146,60,.5)'; g.lineWidth = 10; g.beginPath(); g.moveTo(fx - 60, fy - 150); g.lineTo(fx, fy); g.stroke();
          drawGlow(g, fx, fy, 15, '#f97316', 16); circle(g, fx, fy, 14, '#78350f'); circle(g, fx - 3, fy - 3, 8, '#b45309'); g.restore();
        });
        (s.me || []).forEach((m, i) => { if (!m.out && !(m.inv > 0 && Math.floor((s.time || 0) * 12) % 2)) token(g, m.x, m.y, 18, players[i]); });
        hud(g, players, (s.me || []).map((m) => (m.out ? '💀' : '❤️'.repeat(Math.max(0, m.lives)))), { time: TIME - (s.time || 0) });
      }
    };
  }
};
