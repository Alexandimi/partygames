// BALLON-POKER – 2–8 Spieler. Pump den Ballon so groß wie möglich – aber lass ihn nicht platzen!
import { W, H, text, bg, rr, hud, banner, r1 } from './engine.js';

const ROUNDS = 3; const ROUND_T = 9; const RATE = 16;

export default {
  id: 'ballon', name: 'Ballon-Poker', icon: '🎈', min: 2, max: 8,
  short: 'Aufpumpen, bis kurz vorm Platzen – dann aufhören!',
  help: 'AKTIONSTASTE (oder HOCH) gedrückt HALTEN = Ballon aufpumpen. RUNTER = fertig, Ballon sichern. Jeder Ballon platzt bei einer geheimen Größe – geplatzt = 0 Punkte. 3 Runden, die Punkte zählen zusammen.',

  create(players, api) {
    const fresh = () => players.map(() => ({ size: 10, burst: r1(55 + Math.random() * 45), st: 'pump' }));
    return {
      s: { round: 1, t: 0, phase: 'play', b: fresh(), pts: players.map(() => 0) },
      update(dt) {
        const s = this.s;
        s.t += dt;
        if (s.phase === 'play') {
          s.b.forEach((b, i) => {
            if (b.st !== 'pump') return;
            const p = players[i];
            if (api.pressed(p, 'down')) { b.st = 'safe'; api.sfx.coin(); return; }
            if (api.held(p, 'action') || api.held(p, 'up')) {
              b.size += RATE * dt * (1 + b.size / 120);
              if (Math.random() < dt * 6) api.sfx.tick();
              if (b.size >= b.burst) { b.st = 'pop'; api.sfx.boom(); }
            }
          });
          if (s.t >= ROUND_T || s.b.every((b) => b.st !== 'pump')) {
            s.b.forEach((b, i) => { if (b.st !== 'pop') { b.st = b.st === 'pump' ? 'safe' : b.st; s.pts[i] += Math.round(b.size); } });
            s.phase = 'show'; s.t = 0;
          }
        } else if (s.phase === 'show') players.forEach((p) => api.pressed(p, 'down'));
        if (s.phase === 'show' && s.t > 2.6) {
          if (s.round >= ROUNDS) { api.end(s.pts, s.pts.map((x) => x + (x === 1 ? ' Punkt' : ' Punkte'))); return; }
          s.round++; s.b = fresh(); s.phase = 'play'; s.t = 0;
        }
      },
      draw(g) {
        const s = this.s; const n = players.length;
        bg(g, '#fdf2f8', '#fbcfe8', false);
        const cw = W / n;
        (s.b || []).forEach((b, i) => {
          const p = players[i]; const cx = cw * i + cw / 2; const baseY = H - 70;
          const r = 12 + b.size * Math.min(1.25, cw / 190);
          const cy = baseY - 40 - r;
          g.strokeStyle = '#64748b'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy + r); g.lineTo(cx, baseY); g.stroke();
          if (b.st === 'pop') {
            text(g, '💥', cx, cy, 60);
          } else {
            g.save();
            g.beginPath(); g.ellipse(cx + 3, cy + 7, r * 0.92, r, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.18)'; g.fill();
            const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 2, cx, cy, r);
            gr.addColorStop(0, '#ffffffcc'); gr.addColorStop(0.25, p.color); gr.addColorStop(1, p.color);
            g.beginPath(); g.ellipse(cx, cy, r * 0.92, r, 0, 0, Math.PI * 2); g.fillStyle = gr; g.fill(); g.restore();
            g.beginPath(); g.moveTo(cx - 7, cy + r + 8); g.lineTo(cx + 7, cy + r + 8); g.lineTo(cx, cy + r - 2); g.fillStyle = p.color; g.fill();
            if (b.st === 'safe') text(g, '🔒', cx, cy, Math.max(18, r * 0.6));
          }
          rr(g, cx - cw / 2 + 6, baseY + 4, cw - 12, 52, 12, 'rgba(255,255,255,.7)');
          text(g, p.avatar + ' ' + p.name.slice(0, 8), cx, baseY + 20, 16, '#334155');
          text(g, b.st === 'pop' ? 'geplatzt!' : Math.round(b.size) + (s.phase === 'show' && b.st !== 'pop' ? ' ✅' : ''), cx, baseY + 42, 16, b.st === 'pop' ? '#dc2626' : '#0f172a');
        });
        hud(g, players, s.pts || [], { time: s.phase === 'play' ? ROUND_T - (s.t || 0) : null });
        text(g, `Runde ${s.round} / ${ROUNDS}`, W / 2, 66, 22, '#9d174d');
        if (s.phase === 'show') banner(g, s.round >= ROUNDS ? 'Letzte Runde vorbei!' : 'Runde vorbei – gleich geht\'s weiter', '#fff', H / 2 - 120);
      }
    };
  }
};
