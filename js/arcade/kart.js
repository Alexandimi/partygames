// KART-RENNEN – 2–8 Spieler. 3 Runden auf einer kurvigen Strecke (von oben, 2D).
// Abkürzen durchs Gras zählt nicht: Der Fortschritt wird nur auf der Straße gemessen.
import { W, H, text, hud, r1, banner } from './engine.js';
import { cached, drawEmoji } from '../gfx/sprites.js';

const LAPS = 3; const TIME = 150; const ROAD = 62; const TOP = 42;

// ---------- Strecke: Stützpunkte (im Uhrzeigersinn), werden weich verbunden ----------
const CTRL = [
  [210, 498], [420, 500], [600, 494], [730, 470], [835, 412], [878, 330], [850, 250], [884, 170], [842, 98],
  [742, 84], [652, 108], [608, 190], [612, 282], [548, 340], [470, 300], [458, 206], [404, 118], [296, 92],
  [184, 102], [104, 160], [128, 246], [76, 326], [92, 418], [134, 478]
];
function catmull(pts, per) {
  const out = []; const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per; const t2 = t * t; const t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  return out;
}
// gleichmäßig verteilen (alle ~9 Pixel ein Punkt)
function resample(pts, step) {
  const out = [pts[0]]; let acc = 0;
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1]; const b = pts[i % pts.length]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]); let t0 = 0;
    while (acc + d >= step) { const k = (step - acc) / d; const p = [a[0] + (b[0] - a[0]) * (t0 + (1 - t0) * k), a[1] + (b[1] - a[1]) * (t0 + (1 - t0) * k)]; out.push(p); t0 += (1 - t0) * k; d = Math.hypot(b[0] - p[0], b[1] - p[1]); acc = 0; }
    acc += d;
  }
  if (Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < step * 0.5) out.pop();
  return out;
}
const PATH = resample(catmull(CTRL, 12), 9);
const N = PATH.length;
const DIR = PATH.map((p, i) => { const q = PATH[(i + 1) % N]; return Math.atan2(q[1] - p[1], q[0] - p[0]); });
const START = 4;                                     // Index der Start-/Ziellinie
const BOOSTS = [Math.round(N * 0.16), Math.round(N * 0.6), Math.round(N * 0.86)];   // Turbo-Pfeile auf der Strecke
const wrap = (i) => ((i % N) + N) % N;

// nächstgelegener Streckenpunkt in der Nähe des bisherigen (gegen Abkürzungen)
function nearest(x, y, seg) {
  let best = seg; let bd = Infinity;
  for (let k = -40; k <= 30; k++) {
    const i = wrap(seg + k); const p = PATH[i]; const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, d: Math.sqrt(bd) };
}
// Abstand zur Straßenmitte (für "im Gras?") – grob über alle Punkte
function roadDist(x, y, seg) {
  const a = nearest(x, y, seg).d;
  if (a < ROAD / 2) return a;
  let bd = Infinity;
  for (let i = 0; i < N; i += 2) { const p = PATH[i]; const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) bd = d; }
  return Math.sqrt(bd);
}

// ---------- Bilder (einmal malen) ----------
function trackImage() {
  return cached('kart-track-v2', W, H, (g) => {
    g.fillStyle = '#3f9a3c'; g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 24) { g.fillStyle = (y / 24) % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.035)'; g.fillRect(0, y, W, 24); }
    const path = () => { g.beginPath(); PATH.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
    g.lineJoin = 'round'; g.lineCap = 'round';
    path(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = ROAD + 22; g.stroke();
    path(); g.strokeStyle = '#f8fafc'; g.lineWidth = ROAD + 12; g.stroke();          // Randsteine
    path(); g.setLineDash([14, 14]); g.strokeStyle = '#ef4444'; g.lineWidth = ROAD + 12; g.stroke(); g.setLineDash([]);
    path(); g.strokeStyle = '#4b5563'; g.lineWidth = ROAD; g.stroke();             // Asphalt
    path(); g.strokeStyle = '#525c6b'; g.lineWidth = ROAD - 18; g.stroke();
    path(); g.setLineDash([16, 18]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.stroke(); g.setLineDash([]);
    // Start-/Ziellinie (Schachbrett)
    const [sx, sy] = PATH[START]; const a = DIR[START];
    g.save(); g.translate(sx, sy); g.rotate(a);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) { g.fillStyle = (r + c) % 2 ? '#111' : '#fff'; g.fillRect(-6 + r * 6, -ROAD / 2 + c * (ROAD / 8), 6, ROAD / 8); }
    g.restore();
    // Turbo-Pfeile
    BOOSTS.forEach((bi) => {
      const [x, y] = PATH[bi];
      g.save(); g.translate(x, y); g.rotate(DIR[bi]);
      g.fillStyle = 'rgba(250,204,21,.85)';
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-14 + k * 10, -13); g.lineTo(-4 + k * 10, 0); g.lineTo(-14 + k * 10, 13); g.lineTo(-19 + k * 10, 13); g.lineTo(-9 + k * 10, 0); g.lineTo(-19 + k * 10, -13); g.fill(); }
      g.restore();
    });
    // Deko: Bäume und Büsche auf freien Wiesenflächen
    let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let k = 0; k < 260; k++) {
      const x = 20 + rnd() * (W - 40); const y = TOP + 18 + rnd() * (H - TOP - 30);
      if (roadDist(x, y, 0) < ROAD / 2 + 26) continue;
      drawEmoji(g, rnd() < 0.6 ? '🌳' : rnd() < 0.5 ? '🌲' : '🌼', x, y, rnd() < 0.7 ? 26 : 16);
    }
  });
}
function carImage(color) {
  return cached('kart-car|' + color, 40, 26, (g) => {
    g.translate(20, 13);
    g.fillStyle = '#111827';                                    // Räder
    [[-10, -10], [6, -10], [-10, 7], [6, 7]].forEach(([x, y]) => g.fillRect(x, y, 8, 4));
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.roundRect ? g.roundRect(-15, -8, 32, 18, 6) : g.rect(-15, -8, 32, 18); g.fill();
    g.fillStyle = color; g.beginPath(); g.roundRect ? g.roundRect(-16, -9, 32, 18, 6) : g.rect(-16, -9, 32, 18); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-12, -7, 22, 3);
    g.fillStyle = '#bae6fd'; g.beginPath(); g.roundRect ? g.roundRect(2, -6, 7, 12, 2) : g.rect(2, -6, 7, 12); g.fill();   // Scheibe
    g.fillStyle = '#fef08a'; g.fillRect(14, -7, 2, 4); g.fillRect(14, 3, 2, 4);                                             // Lichter
  });
}

export default {
  id: 'kart', name: 'Kart-Rennen', icon: '🏎️', min: 2, max: 8,
  short: '3 Runden auf einer kurvigen Strecke – wer ist zuerst im Ziel?',
  help: 'HOCH = Gas, RUNTER = Bremse/Rückwärts, LINKS/RECHTS = lenken. AKTIONSTASTE = Turbo (alle 4 Sek.). Gelbe Pfeile auf der Straße geben Schub. Im Gras wirst du langsam, Abkürzen zählt nicht. Wer zuerst 3 Runden schafft, gewinnt!',

  create(players, api) {
    const n = players.length;
    const me = players.map((_, i) => {
      const back = 5 + Math.floor(i / 2) * 6;                 // Startaufstellung hinter der Linie
      const seg = wrap(START - back); const [x, y] = PATH[seg]; const a = DIR[seg];
      const side = (i % 2 ? 1 : -1) * 14;
      return { x: r1(x - Math.sin(a) * side), y: r1(y + Math.cos(a) * side), ang: a, v: 0, seg, prog: -back, lap: 0, done: 0, boost: 0, cd: 0, ww: 0 };
    });
    return {
      s: { time: 0, me, fin: 0 },
      update(dt) {
        const s = this.s;
        s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          const off = roadDist(m.x, m.y, m.seg) > ROAD / 2 + 4;
          m.cd = Math.max(0, m.cd - dt); m.boost = Math.max(0, m.boost - dt);
          if (!m.done) {
            if (api.held(p, 'up')) m.v += 430 * dt;
            if (api.held(p, 'down')) m.v -= 560 * dt;
            if (api.pressed(p, 'action') && m.cd <= 0) { m.boost = 1.1; m.cd = 4; api.sfx.coin(); }
            const turn = 3.1 * Math.min(1, Math.abs(m.v) / 110) * Math.sign(m.v || 1);
            if (api.held(p, 'left')) m.ang -= turn * dt;
            if (api.held(p, 'right')) m.ang += turn * dt;
          } else m.v *= Math.pow(0.3, dt);
          const max = (off ? 115 : 275) + (m.boost > 0 ? 150 : 0);
          m.v = Math.max(-110, Math.min(max + 40, m.v));
          if (m.v > max) m.v -= (m.v - max) * Math.min(1, dt * 4);   // im Gras sanft abbremsen
          m.v *= Math.pow(0.55, dt);
          m.ang = ((m.ang + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          m.x = r1(Math.max(12, Math.min(W - 12, m.x + Math.cos(m.ang) * m.v * dt)));
          m.y = r1(Math.max(TOP + 10, Math.min(H - 10, m.y + Math.sin(m.ang) * m.v * dt)));
          // Fortschritt nur, wenn man auf/nahe der Straße ist
          const nr = nearest(m.x, m.y, m.seg);
          if (nr.d < ROAD * 0.85) {
            let d = nr.i - m.seg; if (d > N / 2) d -= N; if (d < -N / 2) d += N;
            m.prog += d; m.seg = nr.i;
            m.ww = d < 0 ? Math.min(2, m.ww + dt * 2) : Math.max(0, m.ww - dt * 3);   // falsche Richtung?
            if (!off && BOOSTS.some((b) => Math.abs(wrap(nr.i - b + N / 2) - N / 2) < 3)) { if (m.boost < 0.5) api.sfx.coin(); m.boost = Math.max(m.boost, 0.7); }
          }
          const lap = Math.floor(m.prog / N);
          if (lap > m.lap && !m.done) {
            m.lap = lap;
            if (m.lap >= LAPS) { s.fin++; m.done = s.fin; api.sfx.win(); } else api.sfx.star();
          }
        });
        // Zusammenstöße
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
          const A = s.me[a]; const B = s.me[b]; const dx = B.x - A.x; const dy = B.y - A.y; const d = Math.hypot(dx, dy);
          if (d > 0 && d < 24) { const k = (24 - d) / 2; A.x = r1(A.x - (dx / d) * k); A.y = r1(A.y - (dy / d) * k); B.x = r1(B.x + (dx / d) * k); B.y = r1(B.y + (dy / d) * k); A.v *= 0.92; B.v *= 0.92; }
        }
        if (s.fin >= Math.max(1, n - 1) || s.time >= TIME) {
          api.end(s.me.map((m) => (m.done ? 100000 - m.done : m.prog)), s.me.map((m) => (m.done ? `🏁 Platz ${m.done}` : `Runde ${Math.min(LAPS, m.lap + 1)}/${LAPS}`)));
        }
      },
      draw(g) {
        const s = this.s; const t = s.time || 0; const me = s.me || [];
        g.drawImage(trackImage(), 0, 0, W, H);
        // Turbo-Pfeile blinken
        const pulse = 0.25 + 0.25 * Math.sin(t * 8);
        g.fillStyle = `rgba(253,224,71,${pulse})`;
        BOOSTS.forEach((bi) => { const [x, y] = PATH[bi]; g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.fill(); });
        // Autos (unten liegende zuerst)
        const order = me.map((m, i) => i).filter((i) => me[i]).sort((a, b) => me[a].y - me[b].y);
        order.forEach((i) => {
          const m = me[i]; const p = players[i]; if (!p) return;
          if (m.boost > 0) { g.fillStyle = 'rgba(251,146,60,.55)'; g.beginPath(); g.arc(m.x - Math.cos(m.ang) * 20, m.y - Math.sin(m.ang) * 20, 7 + Math.random() * 3, 0, Math.PI * 2); g.fill(); }
          g.save(); g.translate(m.x, m.y); g.rotate(m.ang || 0); g.drawImage(carImage(p.color), -20, -13); g.restore();
          drawEmoji(g, p.avatar, m.x, m.y - 22, 20);
          if (m.done) text(g, ['🥇', '🥈', '🥉'][m.done - 1] || `${m.done}.`, m.x + 18, m.y - 24, 16);
          else if (m.ww > 1) text(g, '⟲ falsch!', m.x, m.y + 24, 13, '#fecaca');
        });
        hud(g, players, me.map((m) => (m.done ? `🏁 ${m.done}.` : `R ${Math.min(LAPS, (m.lap || 0) + 1)}/${LAPS}`)), { time: Math.max(0, TIME - t) });
        if (t < 2.2) banner(g, `${LAPS} Runden – los geht's!`);
      }
    };
  }
};
