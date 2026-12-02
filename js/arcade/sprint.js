// TASTEN-SPRINT – 2–4 Spieler. Abwechselnd LINKS und RECHTS drücken, um zu rennen.
// 👉 Kürzestes Minispiel – gut als VORLAGE für eigene Spiele:
//   s       = kompletter Zustand (wird online an alle geschickt)
//   update  = Spiel-Logik (läuft nur beim Gastgeber bzw. lokal)
//   draw    = Zeichnen (läuft auf jedem Gerät)
//   api.held / api.pressed = Tasten, api.end([Punkte]) = Spiel vorbei
import { W, H, text, bg, hud } from './engine.js';
import { cached, drawEmoji } from '../gfx/sprites.js';

// Laufbahn (einmal malen)
function trackImage(n) {
  return cached('sprint-track-' + n, W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#16a34a'); gr.addColorStop(1, '#15803d'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const lh = (H - 120) / n;
    g.fillStyle = '#c2410c'; g.fillRect(0, 96, W, lh * n);
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.05)'; g.fillRect(0, 96 + i * lh, W, lh); }
    g.fillStyle = '#fff'; for (let i = 0; i <= n; i++) g.fillRect(0, 96 + i * lh - 2, W, 4);
    for (let r = 0; r < Math.ceil(lh * n / 10); r++) for (let c = 0; c < 2; c++) { g.fillStyle = (r + c) % 2 ? '#111' : '#fff'; g.fillRect(GOAL + 20 + c * 10, 96 + r * 10, 10, 10); }
    g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(58, 96, 4, lh * n);
  });
}

const GOAL = W - 120;

export default {
  id: 'sprint', name: 'Tasten-Sprint', icon: '🏃', min: 2, max: 4,
  predict: true, self: 'run',   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Links-Rechts-Links-Rechts so schnell du kannst!',
  help: 'Abwechselnd LINKS und RECHTS drücken. Zweimal dieselbe Taste zählt nicht! Wer zuerst im Ziel ist, gewinnt.',

  create(players, api) {
    return {
      s: { time: 0, done: 0, run: players.map(() => ({ x: 80, last: 'none', finished: 0 })) },
      update(dt) {
        const s = this.s;
        s.time += dt;
        s.run.forEach((r, i) => {
          if (r.finished) return;
          for (const k of ['left', 'right']) {
            if (api.pressed(players[i], k) && r.last !== k) { r.x += 14; r.last = k; if (Math.random() < 0.3) api.sfx.step(); }
          }
          if (r.x >= GOAL) { r.x = GOAL; r.finished = s.time; s.done++; api.sfx.coin(); }
        });
        if (s.done >= Math.max(1, players.length - 1) || s.time > 25) {
          api.end(s.run.map((r) => (r.finished ? 1000 - r.finished : r.x / 10)),
            s.run.map((r) => (r.finished ? r.finished.toFixed(2) + ' s' : Math.round(((r.x - 80) / (GOAL - 80)) * 100) + ' %')));
        }
      },
      draw(g) {
        const s = this.s; const n = players.length; const t = s.time || 0;
        g.drawImage(trackImage(n), 0, 0, W, H);
        const lh = (H - 120) / n;
        (s.run || []).forEach((r, i) => {
          if (!r) return; const y = 96 + i * lh + lh / 2; const p = players[i];
          const bob = r.finished ? 0 : Math.abs(Math.sin(t * 14 + i)) * Math.min(8, lh * 0.12);
          g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(r.x, y + lh * 0.28, 18, 5, 0, 0, Math.PI * 2); g.fill();
          drawEmoji(g, p.avatar, r.x, y - bob, Math.min(46, lh * 0.7));
          if (r.finished) text(g, '🏁', r.x + 34, y - 18, 22);
        });
        hud(g, players, (s.run || []).map((r) => (r?.finished ? '🏁' : Math.round(((r?.x || 60) - 60) / (GOAL - 60) * 100) + ' %')));
        text(g, '⏱ ' + t.toFixed(1), W / 2, 66, 20, '#fff');
      }
    };
  }
};
