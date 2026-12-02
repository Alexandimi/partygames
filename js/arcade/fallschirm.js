// FALLSCHIRM – 2–8 Spieler. Gegen den Wind steuern und möglichst genau in der Mitte des Floßes landen. 3 Sprünge.
import { W, H, text, hud, rr, circle, clamp, r1, banner } from './engine.js';
import { cached, drawEmoji } from '../gfx/sprites.js';

const JUMPS = 3; const TOP = 42; const SEA = H - 70; const FALL = 62;   // Fallgeschwindigkeit (px/s)

function skyImage() {
  return cached('fallschirm-sky', W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#38bdf8'); gr.addColorStop(0.7, '#bae6fd'); gr.addColorStop(1, '#e0f2fe');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.85)';
    [[120, 120, 60], [330, 200, 40], [700, 110, 70], [860, 230, 45], [520, 70, 35]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.arc(x + r * 0.9, y + 8, r * 0.7, 0, Math.PI * 2); g.arc(x - r * 0.9, y + 10, r * 0.6, 0, Math.PI * 2); g.fill(); });
    const sg = g.createLinearGradient(0, SEA, 0, H); sg.addColorStop(0, '#0284c7'); sg.addColorStop(1, '#075985'); g.fillStyle = sg; g.fillRect(0, SEA, W, H - SEA);
  });
}
function chute(g, x, y, color, sway) {
  g.save(); g.translate(x, y); g.rotate(sway);
  g.strokeStyle = 'rgba(30,41,59,.7)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-30, -44); g.lineTo(0, 0); g.moveTo(30, -44); g.lineTo(0, 0); g.moveTo(-12, -50); g.lineTo(0, 0); g.moveTo(12, -50); g.lineTo(0, 0); g.stroke();
  g.fillStyle = color; g.beginPath(); g.moveTo(-36, -44); g.quadraticCurveTo(0, -92, 36, -44); g.quadraticCurveTo(0, -56, -36, -44); g.fill();
  g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(-12, -51); g.quadraticCurveTo(0, -86, 12, -51); g.quadraticCurveTo(0, -55, -12, -51); g.fill();
  g.restore();
}

export default {
  id: 'fallschirm', name: 'Fallschirm-Landung', icon: '🪂', min: 2, max: 8,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Gegen den Wind steuern und genau auf dem Floß landen!',
  help: 'LINKS/RECHTS = steuern, RUNTER = schneller fallen (der Wind schiebt dann weniger). Wer näher an der Mitte des Floßes landet, bekommt mehr Punkte (max. 100). Daneben = Platsch, 0 Punkte. 3 Sprünge.',

  create(players, api) {
    const n = players.length;
    function newJump(s, j) {
      const wind = (Math.random() < 0.5 ? -1 : 1) * (25 + Math.random() * 35 + j * 10);
      Object.assign(s, { jump: j, t: 0, phase: 'fall', wind: r1(wind), raft: r1(W * (0.3 + Math.random() * 0.4)), rv: (Math.random() < 0.5 ? -1 : 1) * (20 + j * 12),
        me: players.map((_, i) => ({ x: r1(80 + (i + 0.5) * ((W - 160) / n)), y: 70, vx: 0, done: 0, pts: 0, sway: 0 })) });
    }
    const s0 = { tot: players.map(() => 0) }; newJump(s0, 1);
    return {
      s: s0,
      update(dt) {
        const s = this.s; s.t += dt;
        if (s.phase === 'fall') {
          s.raft = r1(s.raft + s.rv * dt); if (s.raft < 140 || s.raft > W - 140) { s.rv = -s.rv; s.raft = clamp(s.raft, 140, W - 140); }
          s.me.forEach((m, i) => {
            if (m.done) return;
            const p = players[i]; const fast = api.held(p, 'down');
            const steer = (api.held(p, 'left') ? -1 : 0) + (api.held(p, 'right') ? 1 : 0);
            m.vx += steer * 260 * dt; m.vx *= Math.pow(0.35, dt);
            m.x = r1(clamp(m.x + (m.vx + s.wind * (fast ? 0.35 : 1)) * dt, 20, W - 20));
            m.y = r1(m.y + FALL * (fast ? 2.2 : 1) * dt);
            m.sway = r1((m.vx / 260) * 0.5 * 100) / 100;
            if (m.y >= SEA - 8) {
              const off = Math.abs(m.x - s.raft);
              m.done = 1; m.y = SEA - 8;
              m.pts = off < 85 ? Math.max(5, Math.round(100 - off * 1.1)) : 0;
              s.tot[i] += m.pts; api.sfx[m.pts ? (m.pts > 85 ? 'coin' : 'hit') : 'bad']();
            }
          });
          if (s.me.every((m) => m.done)) { s.phase = 'score'; s.t = 0; }
        } else if (s.phase === 'score' && s.t > 2.2) {
          if (s.jump >= JUMPS) { api.end(s.tot, s.tot.map((x) => x + ' Punkte')); return; }
          newJump(s, s.jump + 1);
        }
      },
      draw(g) {
        const s = this.s; const t = s.t || 0; const me = s.me || [];
        g.drawImage(skyImage(), 0, 0, W, H);
        // Wellen
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2;
        for (let k = 0; k < 4; k++) { g.beginPath(); for (let x = 0; x <= W; x += 20) g.lineTo(x, SEA + 12 + k * 14 + Math.sin(x * 0.03 + t * 2 + k) * 3); g.stroke(); }
        // Floß mit Zielscheibe
        const rx = s.raft || W / 2;
        rr(g, rx - 90, SEA - 10, 180, 22, 8, '#92400e'); rr(g, rx - 90, SEA - 12, 180, 8, 4, '#b45309');
        [[85, '#ef4444'], [55, '#fff'], [28, '#ef4444'], [10, '#fde047']].forEach(([w, c]) => rr(g, rx - w, SEA - 14, w * 2, 6, 3, c));
        // Wind
        const wd = s.wind || 0;
        rr(g, W / 2 - 90, TOP + 8, 180, 34, 17, 'rgba(15,23,42,.55)');
        text(g, `Wind ${wd < 0 ? '◀◀' : '▶▶'} ${Math.round(Math.abs(wd))}`, W / 2, TOP + 25, 18, '#e0f2fe');
        text(g, `Sprung ${s.jump || 1} / ${JUMPS}`, 80, TOP + 25, 16, '#0c4a6e');
        me.forEach((m, i) => {
          if (!m) return; const p = players[i];
          if (!m.done) chute(g, m.x, m.y, p.color, m.sway || 0);
          drawEmoji(g, p.avatar, m.x, m.y + 4, 26);
          if (m.done) text(g, m.pts ? `+${m.pts}` : 'Platsch!', m.x, m.y - 26, 18, m.pts ? '#fef08a' : '#e0f2fe');
        });
        hud(g, players, (s.tot || []).map((x) => x));
        if (s.phase === 'fall' && t < 1.6) banner(g, (s.jump || 1) === 1 ? 'Gegen den Wind steuern!' : `Sprung ${s.jump}`, '#0c4a6e');
      }
    };
  }
};
