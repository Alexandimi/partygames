// HÜTCHENSPIEL – 2–8 Spieler. Unter welchem Becher liegt die Kugel? Gut hinschauen – es wird immer schneller!
import { W, H, text, hud, rr, circle } from './engine.js';
import { cached, drawEmoji } from '../gfx/sprites.js';

const ROUNDS = 6; const TOP = 42; const PICK = 6;
const cupsFor = (r) => (r <= 2 ? 3 : r <= 4 ? 4 : 5);

function tableImage() {
  return cached('huetchen-bg', W, H, (g) => {
    const gr = g.createRadialGradient(W / 2, H * 0.55, 60, W / 2, H * 0.55, W * 0.7);
    gr.addColorStop(0, '#7c2d12'); gr.addColorStop(1, '#1c0a05'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    rr(g, 60, 150, W - 120, 300, 150, '#065f46');
    rr(g, 76, 164, W - 152, 272, 136, '#047857');
    g.strokeStyle = 'rgba(253,230,138,.35)'; g.lineWidth = 3; g.setLineDash([10, 10]);
    g.beginPath(); g.ellipse(W / 2, 300, 380, 110, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  });
}
function cup(g, x, y, lift) {
  const by = y - lift;
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, y + 4, 46, 12, 0, 0, Math.PI * 2); g.fill();
  const gr = g.createLinearGradient(x - 44, 0, x + 44, 0); gr.addColorStop(0, '#991b1b'); gr.addColorStop(0.35, '#ef4444'); gr.addColorStop(1, '#7f1d1d');
  g.fillStyle = gr; g.beginPath(); g.moveTo(x - 44, by); g.lineTo(x - 28, by - 92); g.quadraticCurveTo(x, by - 102, x + 28, by - 92); g.lineTo(x + 44, by); g.quadraticCurveTo(x, by + 12, x - 44, by); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x - 24, by - 80, 8, 70);
  g.fillStyle = '#fde68a'; g.fillRect(x - 38, by - 22, 76, 6);
}

export default {
  id: 'huetchen', name: 'Hütchenspiel', icon: '🥜', min: 2, max: 8,
  short: 'Wo ist die Kugel? Die Becher werden gemischt – immer schneller!',
  help: 'Merk dir, unter welchem Becher die Kugel liegt. Nach dem Mischen wählst du mit LINKS/RECHTS einen Becher und bestätigst mit der AKTIONSTASTE. Richtig = 1 Punkt. 6 Runden, es kommen Becher dazu.',

  create(players, api) {
    function newRound(s, r) {
      const n = cupsFor(r);
      Object.assign(s, { round: r, phase: 'show', t: 0, n, slot: Array.from({ length: n }, (_, i) => i), ball: Math.floor(Math.random() * n),
        sw: null, left: 4 + r * 2, dur: Math.max(0.22, 0.6 - r * 0.065), cur: players.map(() => Math.floor(n / 2)), lock: players.map(() => 0), ok: players.map(() => 0) });
    }
    const s0 = { pts: players.map(() => 0) }; newRound(s0, 1);
    const slotX = (s, k) => W / 2 + (k - (s.n - 1) / 2) * Math.min(170, 700 / s.n);
    return {
      s: s0,
      update(dt) {
        const s = this.s; s.t += dt;
        if (s.phase === 'show') { if (s.t > 2.2) { s.phase = 'mix'; s.t = 0; } }
        else if (s.phase === 'mix') {
          if (!s.sw) {
            if (s.left <= 0) { s.phase = 'pick'; s.t = 0; api.sfx.hit(); return; }
            const a = Math.floor(Math.random() * s.n); let b = Math.floor(Math.random() * (s.n - 1)); if (b >= a) b++;
            s.sw = { a, b, k: 0, up: Math.random() < 0.5 ? 1 : -1 }; s.left--; api.sfx.tick();
          }
          s.sw.k += dt / s.dur;
          if (s.sw.k >= 1) { const ia = s.slot.indexOf(s.sw.a); const ib = s.slot.indexOf(s.sw.b); s.slot[ia] = s.sw.b; s.slot[ib] = s.sw.a; s.sw = null; }
        } else if (s.phase === 'pick') {
          players.forEach((p, i) => {
            if (s.lock[i]) { ['left', 'right', 'action', 'up', 'down'].forEach((b) => api.pressed(p, b)); return; }
            if (api.pressed(p, 'left')) s.cur[i] = (s.cur[i] + s.n - 1) % s.n;
            if (api.pressed(p, 'right')) s.cur[i] = (s.cur[i] + 1) % s.n;
            if (api.pressed(p, 'action') || api.pressed(p, 'down')) { s.lock[i] = 1; api.sfx.step(); }
          });
          if (s.lock.every(Boolean) || s.t > PICK) {
            s.phase = 'reveal'; s.t = 0;
            const ballSlot = s.slot.indexOf(s.ball);
            players.forEach((_, i) => { if (s.cur[i] === ballSlot) { s.ok[i] = 1; s.pts[i]++; } });
            api.sfx[s.ok.some(Boolean) ? 'coin' : 'bad']();
          }
        } else if (s.phase === 'reveal' && s.t > 2.2) {
          if (s.round >= ROUNDS) { api.end(s.pts, s.pts.map((x) => x + (x === 1 ? ' Treffer' : ' Treffer'))); return; }
          newRound(s, s.round + 1);
        }
      },
      draw(g) {
        const s = this.s; const n = s.n || 3; const slots = s.slot || [];
        g.drawImage(tableImage(), 0, 0, W, H);
        text(g, `Runde ${s.round || 1} / ${ROUNDS} · ${n} Becher`, W / 2, TOP + 28, 20, '#fde68a');
        const y = 340;
        const ballSlot = slots.indexOf(s.ball);
        // Kugel (sichtbar beim Zeigen und Aufdecken)
        const lift = s.phase === 'show' ? Math.min(1, s.t * 2) * 70 * (s.t < 1.7 ? 1 : Math.max(0, (2.2 - s.t) / 0.5)) : s.phase === 'reveal' ? Math.min(1, s.t * 3) * 80 : 0;
        if (lift > 2 && ballSlot >= 0) { circle(g, slotX(s, ballSlot), y - 16, 15, '#fde047'); circle(g, slotX(s, ballSlot) - 5, y - 21, 5, '#fff'); }
        for (let c = 0; c < n; c++) {
          let k = slots.indexOf(c); if (k < 0) k = c; let x = slotX(s, k); let yy = y; let lf = 0;
          if (s.sw && (c === s.sw.a || c === s.sw.b)) {
            const other = c === s.sw.a ? s.sw.b : s.sw.a; const k2 = slots.indexOf(other); const e = (1 - Math.cos(Math.min(1, s.sw.k) * Math.PI)) / 2;
            x = slotX(s, k) + (slotX(s, k2) - slotX(s, k)) * e; yy = y + Math.sin(e * Math.PI) * 34 * (c === s.sw.a ? s.sw.up : -s.sw.up);
          }
          if (c === s.ball && (s.phase === 'show' || s.phase === 'reveal')) lf = lift;
          else if (s.phase === 'reveal') lf = Math.min(1, s.t * 3) * 30;
          cup(g, x, yy, lf);
        }
        // Auswahl der Spieler (Avatare über dem Becher)
        if (s.phase === 'pick' || s.phase === 'reveal') {
          const per = {};
          players.forEach((p, i) => { const k = (s.cur || [])[i] ?? 0; (per[k] = per[k] || []).push(i); });
          Object.entries(per).forEach(([k, list]) => list.forEach((i, j) => {
            const x = slotX(s, +k) + (j - (list.length - 1) / 2) * 30; const yy = y - 150 - (j % 2) * 8;
            rr(g, x - 15, yy - 15, 30, 30, 15, (s.lock || [])[i] ? players[i].color : 'rgba(255,255,255,.18)');
            drawEmoji(g, players[i].avatar, x, yy, 20);
            if (s.phase === 'reveal') text(g, (s.ok || [])[i] ? '✓' : '✗', x, yy + 26, 16, (s.ok || [])[i] ? '#4ade80' : '#f87171');
          }));
        }
        if (s.phase === 'show') text(g, 'Merk dir die Kugel! 👀', W / 2, 470, 26, '#fff');
        if (s.phase === 'mix') text(g, 'Mischen …', W / 2, 470, 26, '#fecaca');
        if (s.phase === 'pick') text(g, `◀ ▶ wählen · Aktion = festlegen · ${Math.max(0, Math.ceil(PICK - s.t))} s`, W / 2, 470, 22, '#fde68a');
        if (s.phase === 'reveal') text(g, (s.ok || []).some(Boolean) ? 'Gefunden! 🎉' : 'Niemand hat sie gefunden 😅', W / 2, 470, 26, '#fff');
        hud(g, players, (s.pts || []).map((x, i) => `${x}${s.phase === 'pick' && (s.lock || [])[i] ? ' 🔒' : ''}`));
      }
    };
  }
};
