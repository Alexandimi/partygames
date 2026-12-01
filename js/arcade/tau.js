// TAUZIEHEN – 2–8 Spieler in zwei Teams. Hämmere auf die Aktionstaste – im Takt gibt’s Extra-Kraft!
import { W, H, text, bg, rr, hud, banner } from './engine.js';

const TIME = 25; const WINPOS = 1;

export default {
  id: 'tau', name: 'Tauziehen', icon: '🧶', min: 2, max: 8,
  short: 'Team Links gegen Team Rechts – wer zieht stärker?',
  help: 'Team Links gegen Team Rechts. AKTIONSTASTE so schnell wie möglich drücken! Abwechselnd LINKS und RECHTS drücken gibt sogar doppelte Kraft. Wer das Band über seine Linie zieht, gewinnt.',

  create(players, api) {
    const team = (i) => i % 2;
    return {
      s: { time: 0, pos: 0, vel: 0, start: 1.5, power: [0, 0], last: players.map(() => ''), fx: players.map(() => 0) },
      update(dt) {
        const s = this.s; s.time += dt;
        const pull = [0, 0];
        players.forEach((p, i) => {
          s.fx[i] = Math.max(0, s.fx[i] - dt);
          if (api.pressed(p, 'action') || api.pressed(p, 'up')) { pull[team(i)] += 1; s.fx[i] = 0.15; }
          for (const k of ['left', 'right']) if (api.pressed(p, k) && s.last[i] !== k) { s.last[i] = k; pull[team(i)] += 2; s.fx[i] = 0.15; }
        });
        if (s.start > 0) { s.start -= dt; return; }
        const size = [0, 1].map((t) => players.filter((_, i) => team(i) === t).length || 1);
        const force = (pull[1] / size[1] - pull[0] / size[0]) * 0.028;
        s.power = [s.power[0] * 0.9 + pull[0], s.power[1] * 0.9 + pull[1]];
        s.vel = s.vel * Math.pow(0.05, dt) + force;
        s.pos = Math.max(-1.05, Math.min(1.05, s.pos + s.vel * dt * 6));
        if (Math.abs(s.pos) >= WINPOS || s.time >= TIME + 1.5) {
          const w = s.pos < 0 ? 0 : 1;
          api.end(players.map((_, i) => (team(i) === w ? 1 : 0) * 100 + Math.round(Math.abs(s.pos) * 10)), players.map((_, i) => (team(i) === w ? '🏆 Team ' : 'Team ') + (team(i) ? 'Rechts' : 'Links')));
        }
      },
      draw(g) {
        const s = this.s;
        bg(g, '#bae6fd', '#e0f2fe', false);
        g.fillStyle = '#84cc16'; g.fillRect(0, H - 150, W, 150);
        rr(g, W / 2 - 110, H - 140, 220, 60, 30, '#78350f'); text(g, '🟫 Schlamm 🟫', W / 2, H - 110, 16, '#fde68a');
        const shift = (s.pos || 0) * 260; const ropeY = H - 190;
        g.strokeStyle = '#fff'; g.lineWidth = 4; g.setLineDash([12, 10]);
        [-WINPOS, WINPOS].forEach((k) => { g.beginPath(); g.moveTo(W / 2 + k * 260, ropeY - 120); g.lineTo(W / 2 + k * 260, H - 20); g.stroke(); });
        g.setLineDash([]);
        g.strokeStyle = '#a16207'; g.lineWidth = 10; g.beginPath(); g.moveTo(40 + shift, ropeY); g.lineTo(W - 40 + shift, ropeY); g.stroke();
        g.fillStyle = '#ef4444'; g.beginPath(); g.moveTo(W / 2 + shift, ropeY); g.lineTo(W / 2 + shift - 16, ropeY + 40); g.lineTo(W / 2 + shift + 16, ropeY + 40); g.fill();
        const L = players.map((p, i) => [p, i]).filter(([, i]) => i % 2 === 0); const R = players.map((p, i) => [p, i]).filter(([, i]) => i % 2 === 1);
        const lean = (i) => (s.fx?.[i] > 0 ? 8 : 0);
        L.forEach(([p, i], k) => { const x = W / 2 + shift - 140 - k * 70; rr(g, x - 22, ropeY - 6, 44, 30, 12, p.color); text(g, p.avatar, x - lean(i), ropeY - 30, 46); });
        R.forEach(([p, i], k) => { const x = W / 2 + shift + 140 + k * 70; rr(g, x - 22, ropeY - 6, 44, 30, 12, p.color); text(g, p.avatar, x + lean(i), ropeY - 30, 46); });
        text(g, '◀ Team Links', 140, 90, 26, '#1e3a8a'); text(g, 'Team Rechts ▶', W - 140, 90, 26, '#7f1d1d');
        hud(g, players, players.map((_, i) => (i % 2 ? '▶' : '◀')), { time: TIME - Math.max(0, (s.time || 0) - 1.5) });
        if (s.start > 0) banner(g, 'Bereit machen … ZIEHEN!', '#fff');
      }
    };
  }
};
