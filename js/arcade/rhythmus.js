// RHYTHMUS-HELD – 2–6 Spieler. Pfeile fliegen nach oben – im richtigen Moment drücken!
import { W, H, text, bg, rr, hud } from './engine.js';

const TOP = 42; const LINE = TOP + 70; const SPEED = 260; const DUR = 40;
const DIRS = ['left', 'down', 'up', 'right']; const ARW = ['⬅️', '⬇️', '⬆️', '➡️'];
const LCOL = ['#ec4899', '#3b82f6', '#22c55e', '#f59e0b'];

export default {
  id: 'rhythmus', name: 'Rhythmus-Held', icon: '🎵', min: 2, max: 6,
  short: 'Drück die Pfeile genau im Takt – Combo zählt!',
  help: 'Pfeile steigen von unten auf. Wenn ein Pfeil die Linie oben erreicht, drück die passende RICHTUNGSTASTE. Genau = 3 Punkte, knapp = 1. Falsch gedrückt bricht deine Combo. Alle haben dieselbe Pfeilfolge.',

  create(players, api) {
    const notes = []; let t = 2.2;
    while (t < DUR - 1) { notes.push([Math.round(t * 100) / 100, Math.floor(Math.random() * 4)]); t += [0.35, 0.45, 0.6, 0.7][Math.floor(Math.random() * 4)] - Math.min(0.15, t / 200); }
    return {
      s: { time: 0, notes, me: players.map(() => ({ hit: '0'.repeat(notes.length), sc: 0, combo: 0, best: 0, fx: 0, fxk: 0 })) },
      update(dt) {
        const s = this.s; const now = s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          const hit = m.hit.split('');
          const L = api.lag ? api.lag(p) : 0;        // online: Zeitpunkt des Drückens auf dem eigenen Bildschirm
          const at = now - L;
          DIRS.forEach((d, di) => {
            if (!api.pressed(p, d)) return;
            let best = -1; let bd = 9;
            s.notes.forEach(([nt, nd], k) => { if (nd === di && hit[k] === '0' && Math.abs(nt - at) < bd) { bd = Math.abs(nt - at); best = k; } });
            if (best >= 0 && bd <= 0.17) {
              const good = bd <= 0.07; hit[best] = good ? '1' : '2';
              m.combo++; m.best = Math.max(m.best, m.combo);
              m.sc += (good ? 3 : 1) * (1 + Math.floor(m.combo / 10)); m.fx = 0.3; m.fxk = good ? 1 : 2;
              if (good) api.sfx.hit();
            } else { m.combo = 0; m.fx = 0.3; m.fxk = 3; }
          });
          s.notes.forEach(([nt], k) => { if (hit[k] === '0' && now - nt > 0.2 + L) { hit[k] = '3'; m.combo = 0; } });
          m.hit = hit.join(''); m.fx = Math.max(0, m.fx - dt);
        });
        if (now >= DUR) api.end(s.me.map((m) => m.sc), s.me.map((m) => `${m.sc} Pkt · Combo ${m.best}`));
      },
      draw(g) {
        const s = this.s; const n = players.length; const cw = W / n; const now = s.time || 0;
        bg(g, '#1e1033', '#0b0614');
        (s.me || []).forEach((m, i) => {
          const p = players[i]; const x0 = i * cw + 6; const ww = cw - 12; const lw = ww / 4;
          rr(g, x0, TOP + 6, ww, H - TOP - 12, 12, 'rgba(255,255,255,.04)');
          for (let l = 0; l < 4; l++) {
            g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x0 + l * lw + 2, TOP + 6, lw - 4, H - TOP - 12);
            g.save(); g.globalAlpha = 0.35; text(g, ARW[l], x0 + l * lw + lw / 2, LINE, Math.min(30, lw * 0.7)); g.restore();
          }
          g.strokeStyle = p.color; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, LINE + 20); g.lineTo(x0 + ww, LINE + 20); g.stroke();
          (s.notes || []).forEach(([nt, nd], k) => {
            const st = (m.hit || '')[k];
            if (st === '1' || st === '2') return;
            const y = LINE + (nt - now) * SPEED;
            if (y < TOP - 20 || y > H + 30) return;
            g.save(); if (st === '3') g.globalAlpha = 0.25;
            rr(g, x0 + nd * lw + 1, y - lw * 0.42 - 3, lw - 2, lw * 0.84 + 6, 13, LCOL[nd] + '55');   // leichter Schein (ohne teuren Weichzeichner)
            rr(g, x0 + nd * lw + 4, y - lw * 0.42, lw - 8, lw * 0.84, 10, LCOL[nd]); g.restore();
            text(g, ARW[nd], x0 + nd * lw + lw / 2, y, Math.min(26, lw * 0.6));
          });
          if (m.fx > 0) text(g, ['', 'PERFEKT!', 'gut', '✗'][m.fxk], x0 + ww / 2, LINE + 60, 22, ['', '#fde047', '#93c5fd', '#f87171'][m.fxk]);
          if (m.combo >= 5) text(g, `🔥 ${m.combo}er Combo`, x0 + ww / 2, H - 30, 16, '#fdba74');
          text(g, p.avatar, x0 + ww / 2, H - 60, 24);
        });
        hud(g, players, (s.me || []).map((m) => m.sc), { time: DUR - now });
      }
    };
  }
};
