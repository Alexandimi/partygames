// BLOCK-DUELL (Tetris-artig) – 2 Spieler nebeneinander.
// Volle Reihen schicken Müll-Reihen zum Gegner. Wer oben anstößt, verliert.
import { W, H, text, bg } from './engine.js';

const COLS = 10; const ROWS = 20; const CELL = 22;
const SHAPES = {
  I: ['....', 'IIII', '....', '....'], O: ['OO', 'OO'], T: ['.T.', 'TTT', '...'],
  S: ['.SS', 'SS.', '...'], Z: ['ZZ.', '.ZZ', '...'], J: ['J..', 'JJJ', '...'], L: ['..L', 'LLL', '...']
};
const COLORS = { I: '#22d3ee', O: '#facc15', T: '#a855f7', S: '#22c55e', Z: '#ef4444', J: '#3b82f6', L: '#f97316', G: '#64748b' };
const GARBAGE = [0, 0, 1, 2, 4];
const TIME_LIMIT = 150;
const EMPTY = '.'.repeat(COLS);

// Formen als Text-Zeilen ('.' = leer) → lässt sich gut übers Internet schicken
const rotate = (m) => [...m[0]].map((_, i) => m.map((r) => r[i]).reverse().join(''));
const setChar = (row, x, c) => row.slice(0, x) + c + row.slice(x + 1);
const ox = (i) => (i === 0 ? 90 : W - 90 - COLS * CELL);

export default {
  smooth: false,   // Raster-Spiel: online keine weichen Zwischenbilder
  id: 'tetris', name: 'Block-Duell', icon: '🧱', min: 2, max: 2,
  short: 'Tetris gegeneinander – volle Reihen ärgern den Gegner.',
  help: 'LINKS/RECHTS schieben, HOCH drehen, RUNTER schneller, AKTION = fallen lassen. Volle Reihen schicken Müll zum Gegner!',

  create(players, api) {
    const bags = [[], []];
    const das = [{ left: 0, right: 0 }, { left: 0, right: 0 }];
    const fromBag = (i) => { if (!bags[i].length) bags[i] = Object.keys(SHAPES).sort(() => Math.random() - 0.5); return bags[i].pop(); };
    const collide = (b, m, x, y) => m.some((row, r) => [...row].some((c, k) => c !== '.' && (
      x + k < 0 || x + k >= COLS || y + r >= ROWS || (y + r >= 0 && b.grid[y + r][x + k] !== '.'))));

    const inst = {
      s: { time: 0, boards: [0, 1].map(() => ({ grid: Array(ROWS).fill(EMPTY), piece: null, next: '', lines: 0, pending: 0, dead: false, fall: 0 })) },
      update(dt) {
        const s = this.s;
        s.time += dt;
        const speed = Math.max(0.12, 0.75 * Math.pow(0.88, Math.floor(s.time / 20)));
        s.boards.forEach((b, i) => {
          if (b.dead) return;
          const pl = players[i];
          for (const dir of ['left', 'right']) {
            const dx = dir === 'left' ? -1 : 1;
            if (api.pressed(pl, dir)) { move(b, dx); das[i][dir] = -0.16; } else if (api.held(pl, dir)) {
              das[i][dir] += dt;
              while (das[i][dir] > 0.05) { move(b, dx); das[i][dir] -= 0.05; }
            }
          }
          if (api.pressed(pl, 'up')) turn(b);
          if (api.pressed(pl, 'action')) { while (drop(b, i)); return; }
          b.fall += dt * (api.held(pl, 'down') ? 12 : 1);
          if (b.fall >= speed) { b.fall = 0; drop(b, i); }
        });
        if (s.boards.some((b) => b.dead) || s.time >= TIME_LIMIT) {
          api.end(s.boards.map((b) => (b.dead ? 0 : 1000) + b.lines), s.boards.map((b) => (b.dead ? '💥 ' : '') + b.lines + ' Reihen'));
        }
      },
      draw(g) {
        const s = this.s;
        bg(g);
        (s.boards || []).forEach((b, i) => {
          const x0 = ox(i); const y0 = 50;
          const grid = b.grid || [];
          g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x0, y0, COLS * CELL, ROWS * CELL);
          g.strokeStyle = players[i].color; g.lineWidth = 3; g.strokeRect(x0 - 2, y0 - 2, COLS * CELL + 4, ROWS * CELL + 4);
          const cell = (x, y, c) => { g.fillStyle = COLORS[c] || '#888'; g.fillRect(x0 + x * CELL + 1, y0 + y * CELL + 1, CELL - 2, CELL - 2); };
          grid.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && cell(x, y, c)));
          const p = b.piece;
          if (p && !b.dead) p.m.forEach((row, r) => [...row].forEach((c, k) => c !== '.' && p.y + r >= 0 && cell(p.x + k, p.y + r, c)));
          text(g, players[i].avatar + ' ' + players[i].name, x0 + COLS * CELL / 2, 25, 20, players[i].color);
          const side = i === 0 ? x0 + COLS * CELL + 20 : x0 - 120;
          text(g, 'Reihen', side + 50, 90, 16, '#94a0c8');
          text(g, String(b.lines || 0), side + 50, 120, 34, '#fff');
          if (b.pending) text(g, '⚠️ +' + b.pending, side + 50, 170, 22, '#ef4444');
          if (b.next) {
            text(g, 'Nächstes', side + 50, 220, 16, '#94a0c8');
            SHAPES[b.next].forEach((row, r) => [...row].forEach((c, k) => {
              if (c !== '.') { g.fillStyle = COLORS[c]; g.fillRect(side + 20 + k * 16, 240 + r * 16, 15, 15); }
            }));
          }
          if (b.dead) text(g, 'K.O.', x0 + COLS * CELL / 2, y0 + ROWS * CELL / 2, 60, '#ef4444');
        });
        text(g, '⏱ ' + Math.max(0, Math.ceil(TIME_LIMIT - (s.time || 0))), W / 2, H - 30, 28, '#ffb020');
      }
    };

    function spawn(b, i) {
      const k = b.next || fromBag(i);
      b.next = fromBag(i);
      const m = [...SHAPES[k]];
      b.piece = { m, x: Math.floor((COLS - m[0].length) / 2), y: k === 'I' ? -1 : 0 };
      if (collide(b, b.piece.m, b.piece.x, b.piece.y)) b.dead = true;
    }
    function lock(b, i) {
      const p = b.piece;
      p.m.forEach((row, r) => [...row].forEach((c, k) => { if (c !== '.' && p.y + r >= 0) b.grid[p.y + r] = setChar(b.grid[p.y + r], p.x + k, c); }));
      const before = b.grid.length;
      b.grid = b.grid.filter((row) => row.includes('.'));
      const cleared = before - b.grid.length;
      while (b.grid.length < ROWS) b.grid.unshift(EMPTY);
      if (cleared) { b.lines += cleared; api.sfx.coin(); inst.s.boards[1 - i].pending += GARBAGE[cleared]; } else api.sfx.step();
      for (let n = 0; n < b.pending; n++) {
        const hole = Math.floor(Math.random() * COLS);
        b.grid.shift();
        b.grid.push(setChar('G'.repeat(COLS), hole, '.'));
      }
      b.pending = 0;
      spawn(b, i);
    }
    const move = (b, dx) => { if (!collide(b, b.piece.m, b.piece.x + dx, b.piece.y)) b.piece.x += dx; };
    function turn(b) {
      const m = rotate(b.piece.m);
      for (const kick of [0, -1, 1, -2, 2]) if (!collide(b, m, b.piece.x + kick, b.piece.y)) { b.piece.m = m; b.piece.x += kick; return; }
    }
    function drop(b, i) {
      if (!collide(b, b.piece.m, b.piece.x, b.piece.y + 1)) { b.piece.y++; return true; }
      lock(b, i);
      return false;
    }
    inst.s.boards.forEach(spawn);
    return inst;
  }
};
