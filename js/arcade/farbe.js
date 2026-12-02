// FARBKLECKS – 2–8 Spieler. Lauf übers Feld und färbe so viel wie möglich in deiner Farbe.
import { W, H, text, bg, token, hud, clamp, r1, glow } from './engine.js';

const CELL = 30; const TOP = 42; const COLS = W / CELL; const ROWS = Math.floor((H - TOP) / CELL);
const TIME = 35; const SPEED = 250;

export default {
  id: 'farbe', name: 'Farbklecks', icon: '🎨', min: 2, max: 8,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Färbe das Spielfeld in deiner Farbe ein!',
  help: 'Mit den RICHTUNGSTASTEN laufen – überall, wo du langläufst, wird das Feld deine Farbe. 💣 Farbbomben färben eine große Fläche. Am Ende zählt, wem die meisten Felder gehören.',

  create(players, api) {
    const n = players.length;
    const paint = (s, cx, cy, ch, rad = 0) => {
      const g = s.grid.split('');
      for (let y = cy - rad; y <= cy + rad; y++) for (let x = cx - rad; x <= cx + rad; x++) {
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS && (rad < 2 || Math.hypot(x - cx, y - cy) <= rad + 0.3)) g[y * COLS + x] = ch;
      }
      s.grid = g.join('');
    };
    return {
      s: {
        time: 0, grid: '0'.repeat(COLS * ROWS), bombs: [], nextBomb: 3,
        me: players.map((_, i) => { const a = (i / n) * Math.PI * 2; return { x: r1(W / 2 + Math.cos(a) * 330), y: r1(TOP + (H - TOP) / 2 + Math.sin(a) * 180) }; })
      },
      update(dt) {
        const s = this.s;
        s.bombs = s.bombs || [];
        s.time += dt; s.nextBomb -= dt;
        if (s.nextBomb <= 0 && s.bombs.length < 2) { s.nextBomb = 4 + Math.random() * 3; s.bombs.push([Math.floor(2 + Math.random() * (COLS - 4)), Math.floor(2 + Math.random() * (ROWS - 4))]); }
        s.me.forEach((m, i) => {
          const p = players[i];
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy) || 1;
          m.x = r1(clamp(m.x + (dx / l) * SPEED * dt, 16, W - 16));
          m.y = r1(clamp(m.y + (dy / l) * SPEED * dt, TOP + 16, H - 16));
          const cx = Math.floor(m.x / CELL); const cy = Math.floor((m.y - TOP) / CELL);
          paint(s, cx, cy, String(i + 1), 1);
          const bi = s.bombs.findIndex(([bx, by]) => bx === cx && by === cy);
          if (bi >= 0) { s.bombs.splice(bi, 1); paint(s, cx, cy, String(i + 1), 3); api.sfx.boom(); }
        });
        if (s.time >= TIME) {
          const cnt = players.map((_, i) => s.grid.split(String(i + 1)).length - 1);
          api.end(cnt, cnt.map((c) => Math.round((c / (COLS * ROWS)) * 100) + ' %'));
        }
      },
      draw(g) {
        const s = this.s;
        bg(g, '#f1f5f9', '#cbd5e1', false);
        const grid = s.grid || '';
        for (let k = 0; k < grid.length; k++) {
          const c = grid.charCodeAt(k) - 49;
          if (c < 0) continue;
          const x = (k % COLS) * CELL; const y = TOP + Math.floor(k / COLS) * CELL;
          g.fillStyle = players[c] ? players[c].color : '#999';
          g.beginPath(); g.roundRect ? g.roundRect(x + 1, y + 1, CELL - 2, CELL - 2, 7) : g.rect(x + 1, y + 1, CELL - 2, CELL - 2); g.fill();
        }
        (s.bombs || []).forEach(([bx, by]) => { glow(g, bx * CELL + 15, TOP + by * CELL + 15, 14, '#111827', 20); text(g, '💣', bx * CELL + 15, TOP + by * CELL + 16, 24); });
        (s.me || []).forEach((m, i) => token(g, m.x, m.y, 17, players[i]));
        const cnt = players.map((_, i) => Math.round(((grid.split(String(i + 1)).length - 1) / (COLS * ROWS)) * 100) + '%');
        hud(g, players, cnt, { time: TIME - (s.time || 0) });
      }
    };
  }
};
