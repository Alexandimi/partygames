// SCHLANGEN-ARENA – 2–8 Spieler. Äpfel fressen, wachsen, nirgends dagegen fahren!
import { W, H, text, bg, rr, glow, hud, clamp } from './engine.js';

const CELL = 30; const COLS = W / CELL; const TOP = 48; const ROWS = Math.floor((H - TOP) / CELL);
const TIME = 45; const STEP = 0.13;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

export default {
  smooth: false,   // Raster-Spiel: online keine weichen Zwischenbilder
  id: 'snake', name: 'Schlangen-Arena', icon: '🐍', min: 2, max: 8,
  short: 'Friss Äpfel, werde lang – aber fahr nirgends dagegen!',
  help: 'Mit den RICHTUNGSTASTEN lenken. Äpfel = Punkte. Wer gegen Wand, sich selbst oder andere fährt, verliert 3 Punkte und startet neu. 45 Sekunden.',

  create(players, api) {
    const n = players.length;
    const occupied = (s) => { const set = new Set(); s.sn.forEach((x) => { if (!x.dead) x.b.forEach(([a, b]) => set.add(a + ',' + b)); }); return set; };
    const spawn = (s, i) => {
      const row = clamp(Math.round(((i + 0.5) * ROWS) / n), 1, ROWS - 2);
      const left = i % 2 === 0; const x0 = left ? 4 : COLS - 5;
      const d = left ? 'right' : 'left';
      s.sn[i] = { b: [[x0, row], [x0 - DIRS[d][0], row], [x0 - 2 * DIRS[d][0], row]], d, nd: d, dead: 0, sc: s.sn[i] ? s.sn[i].sc : 0, grow: 0 };
    };
    const apple = (s) => {
      const occ = occupied(s);
      for (let k = 0; k < 50; k++) {
        const a = [Math.floor(Math.random() * COLS), Math.floor(Math.random() * ROWS)];
        if (!occ.has(a + '') && !s.ap.some((p) => p[0] === a[0] && p[1] === a[1])) { s.ap.push([...a, Math.random() < 0.15 ? 3 : 1]); return; }
      }
    };
    const s = { time: 0, acc: 0, sn: [], ap: [] };
    players.forEach((_, i) => spawn(s, i));
    for (let k = 0; k < Math.max(3, Math.ceil(n * 0.8)); k++) apple(s);

    return {
      s,
      update(dt) {
        const s = this.s;
        s.ap = s.ap || [];
        s.time += dt; s.acc += dt;
        players.forEach((p, i) => {
          const sn = s.sn[i];
          for (const k of ['up', 'down', 'left', 'right']) if (api.pressed(p, k) && k !== OPP[sn.d]) sn.nd = k;
        });
        s.sn.forEach((sn, i) => { if (sn.dead) { sn.dead -= dt; if (sn.dead <= 0) spawn(s, i); } });
        if (s.acc >= STEP) {
          s.acc -= STEP;
          const heads = s.sn.map((sn) => {
            if (sn.dead) return null;
            sn.d = sn.nd;
            const [hx, hy] = sn.b[0];
            return [hx + DIRS[sn.d][0], hy + DIRS[sn.d][1]];
          });
          const occ = occupied(s);
          heads.forEach((h, i) => {
            if (!h) return;
            const sn = s.sn[i];
            const tail = sn.b[sn.b.length - 1];
            const crash = h[0] < 0 || h[1] < 0 || h[0] >= COLS || h[1] >= ROWS
              || (occ.has(h + '') && !(tail[0] === h[0] && tail[1] === h[1] && !sn.grow))
              || heads.some((o, j) => o && j !== i && o[0] === h[0] && o[1] === h[1]);
            if (crash) { sn.dead = 1.5; sn.sc = Math.max(0, sn.sc - 3); api.sfx.bad(); return; }
            sn.b.unshift(h);
            const ai = s.ap.findIndex((a) => a[0] === h[0] && a[1] === h[1]);
            if (ai >= 0) { sn.sc += s.ap[ai][2]; sn.grow += s.ap[ai][2]; s.ap.splice(ai, 1); api.sfx.coin(); apple(s); }
            if (sn.grow > 0) sn.grow--; else sn.b.pop();
          });
          // tote Schlangen: Körper entfernen (wird beim Neustart neu gesetzt)
          s.sn.forEach((sn) => { if (sn.dead && sn.b.length > 1) sn.b = [sn.b[0]]; });
        }
        if (s.time >= TIME) api.end(s.sn.map((x) => x.sc), s.sn.map((x) => x.sc + ' Äpfel'));
      },
      draw(g) {
        const s = this.s;
        bg(g, '#0f3d2e', '#071a14', false);
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
          if ((x + y) % 2) { g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(x * CELL, TOP + y * CELL, CELL, CELL); }
        }
        (s.ap || []).forEach(([x, y, v]) => {
          glow(g, x * CELL + 15, TOP + y * CELL + 15, v > 1 ? 11 : 9, v > 1 ? '#ffd700' : '#ef4444', 14);
          text(g, v > 1 ? '⭐' : '🍎', x * CELL + 15, TOP + y * CELL + 16, v > 1 ? 20 : 18);
        });
        (s.sn || []).forEach((sn, i) => {
          const p = players[i]; const b = sn.b || [];
          g.globalAlpha = sn.dead ? 0.3 : 1;
          b.forEach(([x, y], k) => {
            const pad = k === 0 ? 1 : 3;
            rr(g, x * CELL + pad, TOP + y * CELL + pad, CELL - 2 * pad, CELL - 2 * pad, 8, p.color);
            if (k > 0 && k % 2) { g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(x * CELL + 8, TOP + y * CELL + 8, CELL - 16, CELL - 16); }
          });
          if (b[0]) text(g, sn.dead ? '💥' : p.avatar, b[0][0] * CELL + 15, TOP + b[0][1] * CELL + 16, 22);
          g.globalAlpha = 1;
        });
        hud(g, players, (s.sn || []).map((x) => x.sc + ' 🍎'), { time: TIME - (s.time || 0) });
      }
    };
  }
};
