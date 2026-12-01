// BOMBEN-LABYRINTH – 2–4 Spieler. Bomben legen, Kisten sprengen, Extras sammeln – wer zuletzt steht, gewinnt.
import { W, H, text, hud, rr, circle, token, banner } from './engine.js';
import { cached, drawEmoji, drawGlow } from '../gfx/sprites.js';

const COLS = 15; const ROWS = 9; const TOP = 42; const C = 52;
const OX = (W - COLS * C) / 2; const OY = TOP + (H - TOP - ROWS * C) / 2;
const FUSE = 2.2; const SPEED = 6.5; const TIME = 90;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const START = [[0, 0], [COLS - 1, ROWS - 1], [COLS - 1, 0], [0, ROWS - 1]];
const idx = (x, y) => y * COLS + x;
const pillar = (x, y) => x % 2 === 1 && y % 2 === 1;

function floorImage() {
  return cached('bomben-floor', W, H, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1e293b'); gr.addColorStop(1, '#0f172a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    rr(g, OX - 14, OY - 14, COLS * C + 28, ROWS * C + 28, 18, '#334155');
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      g.fillStyle = (x + y) % 2 ? '#3f7d3a' : '#468c40'; g.fillRect(OX + x * C, OY + y * C, C, C);
      if (pillar(x, y)) {
        rr(g, OX + x * C + 3, OY + y * C + 6, C - 6, C - 6, 8, 'rgba(0,0,0,.3)');
        rr(g, OX + x * C + 3, OY + y * C + 2, C - 6, C - 6, 8, '#64748b');
        rr(g, OX + x * C + 8, OY + y * C + 6, C - 16, 8, 4, '#94a3b8');
      }
    }
  });
}
function crate(g, x, y) {
  const px = OX + x * C; const py = OY + y * C;
  rr(g, px + 4, py + 5, C - 8, C - 8, 6, '#78350f');
  rr(g, px + 4, py + 3, C - 8, C - 8, 6, '#b45309');
  g.strokeStyle = '#78350f'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(px + 9, py + 9); g.lineTo(px + C - 9, py + C - 11); g.moveTo(px + C - 9, py + 9); g.lineTo(px + 9, py + C - 11); g.stroke();
}

export default {
  id: 'bomben', name: 'Bomben-Labyrinth', icon: '💣', min: 2, max: 4, smooth: false,
  short: 'Leg Bomben, spreng Kisten, sammle Extras – wer zuletzt steht, gewinnt!',
  help: 'Laufen mit den Richtungstasten, AKTIONSTASTE = Bombe legen. Die Explosion geht in alle 4 Richtungen. Kisten verstecken Extras: 🔥 = größere Explosion, 💣 = eine Bombe mehr. Wer getroffen wird, ist raus.',

  create(players, api) {
    const n = players.length;
    let g0 = '';
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const nearStart = START.slice(0, Math.max(2, n)).some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 1);
      g0 += pillar(x, y) ? '#' : nearStart ? '.' : Math.random() < 0.62 ? 'x' : '.';
    }
    const me = players.map((_, i) => { const [x, y] = START[i]; return { x, y, px: x, py: y, mt: 1, alive: 1, out: 0, max: 1, range: 2 }; });
    const cellFree = (s, x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && s.grid[idx(x, y)] !== '#' && s.grid[idx(x, y)] !== 'x' && !(s.bombs || []).some((b) => b.x === x && b.y === y);
    function explode(s, b) {
      const cells = [[b.x, b.y]];
      Object.values(DIRS).forEach(([dx, dy]) => {
        for (let k = 1; k <= b.r; k++) {
          const x = b.x + dx * k; const y = b.y + dy * k;
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS) break;
          const c = s.grid[idx(x, y)];
          if (c === '#') break;
          cells.push([x, y]);
          if (c === 'x') {   // Kiste zerstören, vielleicht ein Extra
            const r = Math.random(); const drop = r < 0.18 ? 'r' : r < 0.33 ? 'b' : '.';
            s.grid = s.grid.slice(0, idx(x, y)) + drop + s.grid.slice(idx(x, y) + 1);
            break;
          }
        }
      });
      s.fl = [...(s.fl || []), { c: cells.map(([x, y]) => idx(x, y)), t: 0.5 }];
      api.sfx.bad();
    }
    return {
      s: { time: 0, grid: g0, me, bombs: [], fl: [], outs: 0 },
      update(dt) {
        const s = this.s;
        s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          if (!m.alive) { api.pressed(p, 'action'); return; }
          if (m.mt < 1) m.mt = Math.min(1, m.mt + dt * SPEED);
          if (m.mt >= 1) {
            for (const [d, [dx, dy]] of Object.entries(DIRS)) {
              if (api.held(p, d) && cellFree(s, m.x + dx, m.y + dy)) { m.px = m.x; m.py = m.y; m.x += dx; m.y += dy; m.mt = 0; break; }
            }
            // Extras einsammeln
            const c = s.grid[idx(m.x, m.y)];
            if (c === 'r' || c === 'b') {
              if (c === 'r') m.range = Math.min(6, m.range + 1); else m.max = Math.min(5, m.max + 1);
              s.grid = s.grid.slice(0, idx(m.x, m.y)) + '.' + s.grid.slice(idx(m.x, m.y) + 1); api.sfx.coin();
            }
          }
          if (api.pressed(p, 'action')) {
            const bx = m.mt < 0.5 ? m.px : m.x; const by = m.mt < 0.5 ? m.py : m.y;
            const mine = s.bombs.filter((b) => b.o === i).length;
            if (mine < m.max && !s.bombs.some((b) => b.x === bx && b.y === by)) { s.bombs.push({ x: bx, y: by, t: FUSE, r: m.range, o: i }); api.sfx.step(); }
          }
        });
        // Bomben ticken, Kettenreaktionen
        s.bombs = s.bombs || [];
        s.bombs.forEach((b) => { b.t -= dt; });
        for (let guard = 0; guard < 20; guard++) {
          const boom = s.bombs.find((b) => b.t <= 0);
          if (!boom) break;
          s.bombs = s.bombs.filter((b) => b !== boom);
          explode(s, boom);
          const hit = new Set(s.fl[s.fl.length - 1].c);
          s.bombs.forEach((b) => { if (hit.has(idx(b.x, b.y))) b.t = Math.min(b.t, 0.05); });
        }
        // Flammen treffen Spieler
        s.fl = (s.fl || []).filter((f) => (f.t -= dt) > 0);
        const hot = new Set(s.fl.flatMap((f) => f.c));
        const dead = [];
        s.me.forEach((m) => { if (m.alive && hot.has(idx(m.mt < 0.5 ? m.px : m.x, m.mt < 0.5 ? m.py : m.y))) dead.push(m); });
        if (dead.length) { s.outs++; dead.forEach((m) => { m.alive = 0; m.out = s.outs; }); }
        const alive = s.me.filter((m) => m.alive).length;
        if (alive <= 1 || s.time >= TIME) {
          api.end(s.me.map((m) => (m.alive ? 100 : m.out)), s.me.map((m) => (m.alive ? '🏆 überlebt' : `${m.out}. raus`)));
        }
      },
      draw(g) {
        const s = this.s; const t = s.time || 0; const grid = s.grid || '';
        g.drawImage(floorImage(), 0, 0, W, H);
        for (let i = 0; i < grid.length; i++) {
          const x = i % COLS; const y = Math.floor(i / COLS); const c = grid[i];
          if (c === 'x') crate(g, x, y);
          else if (c === 'r' || c === 'b') drawEmoji(g, c === 'r' ? '🔥' : '💣', OX + x * C + C / 2, OY + y * C + C / 2 + Math.sin(t * 5 + i) * 2, 26);
        }
        (s.fl || []).forEach((f) => (f.c || []).forEach((ci) => {
          const x = OX + (ci % COLS) * C; const y = OY + Math.floor(ci / COLS) * C; const a = Math.min(1, (f.t || 0) * 3);
          g.globalAlpha = a; rr(g, x + 2, y + 2, C - 4, C - 4, 12, '#f97316'); rr(g, x + 10, y + 10, C - 20, C - 20, 10, '#fde047'); g.globalAlpha = 1;
        }));
        (s.bombs || []).forEach((b) => {
          if (!b) return;
          const x = OX + b.x * C + C / 2; const y = OY + b.y * C + C / 2; const pulse = 1 + Math.sin(t * (b.t < 0.8 ? 30 : 12)) * 0.06;
          circle(g, x + 2, y + 5, 17 * pulse, 'rgba(0,0,0,.35)'); circle(g, x, y, 17 * pulse, '#111827'); circle(g, x - 5, y - 6, 5, 'rgba(255,255,255,.35)');
          drawGlow(g, x + 9, y - 16, 4, b.t < 0.8 ? '#ef4444' : '#fbbf24', 12);
        });
        (s.me || []).forEach((m, i) => {
          if (!m || !m.alive) return;
          const k = m.mt ?? 1; const x = OX + ((m.px ?? m.x) + (m.x - (m.px ?? m.x)) * k) * C + C / 2; const y = OY + ((m.py ?? m.y) + (m.y - (m.py ?? m.y)) * k) * C + C / 2;
          token(g, x, y - 2, 18, players[i]);
        });
        hud(g, players, (s.me || []).map((m) => (m.alive ? `💣${m.max} 🔥${m.range}` : '💀')), { time: Math.max(0, TIME - t) });
        if (t < 2) banner(g, 'Sprengt euch den Weg frei!');
      }
    };
  }
};
