// LICHTRENNER – 2–4 Spieler ziehen Lichtspuren. Wer irgendwo dagegen fährt, ist raus.
// Die Spur wird als Liste von Knickpunkten gespeichert (klein → gut fürs Internet).
import { W, H, text, bg, rr } from './engine.js';
import { cached, drawEmoji, drawGlow } from '../gfx/sprites.js';

const C = 12; const COLS = W / C; const ROWS = H / C;
function gridImage() {
  return cached('tron-grid', W, H, (g) => {
    const gr = g.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.7); gr.addColorStop(0, '#0f1b3d'); gr.addColorStop(1, '#020617'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(56,189,248,.10)'; g.lineWidth = 1; g.beginPath();
    for (let x = 0; x <= W; x += C * 2) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); }
    for (let y = 0; y <= H; y += C * 2) { g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); }
    g.stroke(); g.strokeStyle = 'rgba(56,189,248,.5)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, W - 3, H - 3);
  });
}
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
const STARTS = [
  { x: 8, y: Math.floor(ROWS / 2), d: 'right' },
  { x: COLS - 9, y: Math.floor(ROWS / 2), d: 'left' },
  { x: Math.floor(COLS / 2), y: 5, d: 'down' },
  { x: Math.floor(COLS / 2), y: ROWS - 6, d: 'up' }
];

export default {
  smooth: false,   // Raster-Spiel: online keine weichen Zwischenbilder
  id: 'tron', name: 'Lichtrenner', icon: '🏍️', min: 2, max: 4,
  short: 'Zieh eine Lichtspur – wer zuletzt fährt, gewinnt.',
  help: 'Mit den RICHTUNGSTASTEN lenken. Nicht gegen Wände oder Spuren fahren! Wer als Letzter fährt, gewinnt.',

  create(players, api) {
    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(-1)); // nur beim Host benutzt
    const inst = {
      s: { ticks: 0, acc: 0, bikes: players.map((p, i) => ({ x: STARTS[i].x, y: STARTS[i].y, d: STARTS[i].d, next: STARTS[i].d, alive: true, diedAt: 0, pts: [[STARTS[i].x, STARTS[i].y]] })) },
      update(dt) {
        const s = this.s;
        s.bikes.forEach((b, i) => { for (const d of Object.keys(DIRS)) if (api.pressed(players[i], d) && d !== OPP[b.d]) b.next = d; });
        s.acc += dt;
        while (s.acc > 0.055) {
          s.acc -= 0.055; s.ticks++;
          const targets = s.bikes.map((b) => {
            if (!b.alive) return null;
            if (b.next !== b.d) { b.d = b.next; b.pts.push([b.x, b.y]); }
            return [b.x + DIRS[b.d][0], b.y + DIRS[b.d][1]];
          });
          s.bikes.forEach((b, i) => {
            if (!b.alive) return;
            const [x, y] = targets[i];
            const clash = targets.some((t, j) => j !== i && t && t[0] === x && t[1] === y);
            if (x < 0 || y < 0 || x >= COLS || y >= ROWS || grid[y][x] !== -1 || clash) { b.alive = false; b.diedAt = s.ticks; api.sfx.bad(); }
          });
          s.bikes.forEach((b, i) => { if (b.alive) { [b.x, b.y] = targets[i]; grid[b.y][b.x] = i; } });
          if (s.bikes.filter((b) => b.alive).length <= 1) {
            api.end(s.bikes.map((b) => (b.alive ? 1e6 : b.diedAt)), s.bikes.map((b) => (b.alive ? '🏆 überlebt' : 'gecrasht')));
            return;
          }
        }
      },
      draw(g) {
        const s = this.s;
        g.drawImage(gridImage(), 0, 0, W, H);
        (s.bikes || []).forEach((b, i) => {
          if (!b) return;
          const pts = [...(b.pts || []), [b.x, b.y]]; const col = players[i].color;
          const path = () => { g.beginPath(); pts.forEach(([x, y], k) => { const px = x * C + C / 2; const py = y * C + C / 2; k ? g.lineTo(px, py) : g.moveTo(px, py); }); };
          g.lineCap = 'round'; g.lineJoin = 'round';
          g.globalAlpha = b.alive ? 0.25 : 0.08; g.strokeStyle = col; g.lineWidth = C * 2.2; path(); g.stroke();     // Leuchten (günstig: breite, durchsichtige Linie)
          g.globalAlpha = b.alive ? 1 : 0.3; g.lineWidth = C * 0.8; path(); g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 2; path(); g.stroke();
          g.globalAlpha = 1;
          if (b.alive) { drawGlow(g, b.x * C + C / 2, b.y * C + C / 2, 7, col, 16); drawEmoji(g, players[i].avatar, b.x * C + C / 2, b.y * C - 12, 20); }
        });
        const alive = (s.bikes || []).filter((b) => b && b.alive).length;
        rr(g, W / 2 - 80, 8, 160, 30, 15, 'rgba(15,23,42,.7)');
        text(g, `🏍️ ${alive} im Rennen`, W / 2, 23, 16, '#e0f2fe');
      }
    };
    inst.s.bikes.forEach((b, i) => { grid[b.y][b.x] = i; });
    return inst;
  }
};
