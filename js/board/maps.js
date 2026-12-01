// =====================================================================
//  BRETT-KARTEN – Insel, Vulkan, Dschungel (mit Weggabelungen)
//
//  Jede Karte besteht aus einem Rundweg ("loop") und Abzweigungen
//  ("branches"). An einer Abzweigung entscheidet der Spieler, welchen Weg
//  er nimmt. Feldarten (Buchstaben):
//   B = blau (+3)  R = rot (−3)  E = Ereignis ❓  D = Duell ⚔️  S = Laden 🛒
//   V = Graf Raffzahn 👹  C = Glücksrad 🎰
//   T = Transport (Boot / Lavarutsche / Liane) – bringt dich ein Stück weiter
//   L = Gefahr (Krabbe / Lava / Schlange) – kostet Münzen
//   K = Schatz (Schatzkiste / Edelstein / Bananen) – zufällig 3–10 Münzen
//  Koordinaten: Spielfeld 1000 × 620 (wie die 2D-Ansicht).
// =====================================================================
export const VIEW_W = 1000;
export const VIEW_H = 620;

export const BASE_INFO = {
  B: { color: '#2f6bff', icon: '+3', name: 'Blaues Feld' },
  R: { color: '#e23b3b', icon: '−3', name: 'Rotes Feld' },
  E: { color: '#16a34a', icon: '❓', name: 'Ereignis' },
  D: { color: '#7c3aed', icon: '⚔️', name: 'Duell' },
  S: { color: '#d97706', icon: '🛒', name: 'Laden' },
  V: { color: '#1f2937', icon: '👹', name: 'Graf Raffzahn' },
  C: { color: '#db2777', icon: '🎰', name: 'Glücksrad' }
};

const DEFS = {
  insel: {
    name: 'Sonneninsel', icon: '🏝️', short: 'Strände, Hängebrücke und ein Boot zur anderen Seite.',
    theme: { sky: ['#8fd3f4', '#3f97cf', '#0f4c81'], sand: '#f2d79b', grass: '#4ca64a', grass2: '#5cb85a', cliff: ['#8b5a2b', '#7c4f25'], path: '#e9d3a1',
      trees: ['palm', 'round', 'pine'], treeCols: ['#15803d', '#16a34a', '#166534', '#4d7c0f'], flowers: ['#f472b6', '#fde047', '#ffffff', '#c084fc'], svgBg: ['#1d4d3a', '#0e2a22'], landmark: 'castle' },
    special: {
      T: { color: '#0ea5e9', icon: '⛵', name: 'Boot', desc: 'Für 3 Münzen fährt dich das Boot über die Bucht.', cost: 3 },
      L: { color: '#ea580c', icon: '🦀', name: 'Krabbe', desc: 'Zwick! −4 Münzen.', loss: 4 },
      K: { color: '#ca8a04', icon: '💰', name: 'Schatzkiste', desc: 'Zufällig 3–10 Münzen.' }
    },
    loop: [[500, 62], [680, 70], [830, 95], [912, 180], [928, 310], [912, 440], [830, 525], [680, 552], [500, 560], [320, 552], [170, 525], [88, 440], [72, 310], [88, 180], [170, 95], [320, 70]],
    types: 'BBRBEBBDBSBRBBTEBBBRVBCBBKBDBR',
    links: { 14: 22 },
    branches: [
      { from: 3, to: 11, pts: [[700, 175], [690, 290], [745, 415]], types: 'KBLB', label: '🌉 Hängebrücke', desc: 'kürzer, mit Schatz – aber Krabben' },
      { from: 18, to: 25, pts: [[300, 460], [330, 330], [290, 200]], types: 'BKELB', label: '🏴‍☠️ Schatzpfad', desc: 'Schätze und Überraschungen' }
    ]
  },
  vulkan: {
    name: 'Vulkaninsel', icon: '🌋', short: 'Lavapfad, Edelsteinmine – und alle 3 Runden bricht der Vulkan aus!',
    theme: { sky: ['#fca5a5', '#7c2d12', '#1c1917'], sand: '#57534e', grass: '#44403c', grass2: '#3a3532', cliff: ['#292524', '#1c1917'], path: '#a8a29e',
      trees: ['dead', 'rock', 'pine'], treeCols: ['#3f6212', '#365314', '#57534e', '#44403c'], flowers: ['#f97316', '#fbbf24', '#ef4444', '#fb923c'], svgBg: ['#3b1d12', '#1c0f0a'], landmark: 'volcano' },
    special: {
      T: { color: '#f97316', icon: '🛝', name: 'Lavarutsche', desc: 'Für 3 Münzen rutschst du ein gutes Stück weiter.', cost: 3 },
      L: { color: '#b91c1c', icon: '🔥', name: 'Lava', desc: 'Heiß! −5 Münzen.', loss: 5 },
      K: { color: '#0891b2', icon: '💎', name: 'Edelstein', desc: 'Zufällig 3–10 Münzen.' }
    },
    loop: [[500, 70], [650, 62], [800, 95], [900, 170], [935, 290], [905, 410], [820, 505], [690, 555], [540, 548], [400, 565], [250, 535], [130, 470], [70, 350], [95, 220], [190, 120], [340, 78]],
    types: 'BBBREBDBSBRBBEBBRTBVBCBBLBDR',
    links: { 17: 23 },
    eruption: 3,
    branches: [
      { from: 2, to: 11, pts: [[690, 175], [735, 300], [700, 425]], types: 'LBLK', label: '🔥 Lavapfad', desc: 'viel kürzer – aber heiß' },
      { from: 15, to: 22, pts: [[300, 455], [320, 330], [270, 205]], types: 'KEBK', label: '⛏️ Edelsteinmine', desc: 'Edelsteine und Ereignisse' }
    ]
  },
  dschungel: {
    name: 'Dschungel', icon: '🌴', short: 'Uralter Tempel (Eintritt 5 Münzen), Lianen und Schlangen.',
    theme: { sky: ['#bbf7d0', '#15803d', '#052e16'], sand: '#a16207', grass: '#166534', grass2: '#15803d', cliff: ['#713f12', '#5b3410'], path: '#d6b97a',
      trees: ['palm', 'jungle', 'palm'], treeCols: ['#15803d', '#166534', '#14532d', '#65a30d'], flowers: ['#f43f5e', '#facc15', '#a855f7', '#fb923c'], svgBg: ['#14532d', '#052e16'], landmark: 'temple' },
    special: {
      T: { color: '#65a30d', icon: '🌿', name: 'Liane', desc: 'Schwing dich kostenlos ein Stück weiter!', cost: 0 },
      L: { color: '#7c2d12', icon: '🐍', name: 'Schlange', desc: 'Zisch! −5 Münzen.', loss: 5 },
      K: { color: '#ca8a04', icon: '🍌', name: 'Bananenstaude', desc: 'Zufällig 3–10 Münzen.' }
    },
    loop: [[480, 60], [620, 82], [760, 62], [880, 110], [930, 220], [880, 320], [935, 430], [860, 530], [720, 555], [580, 530], [450, 560], [310, 540], [180, 555], [85, 470], [110, 360], [65, 250], [110, 140], [230, 80], [350, 92]],
    types: 'BBBEBRBDBSBBRBTBEBVBBCBLBBDBRB',
    links: { 14: 19 },
    branches: [
      { from: 2, to: 11, pts: [[690, 180], [660, 305], [690, 430]], types: 'KBEB', label: '🛕 Tempelpfad', desc: 'Abkürzung durch den Tempel', cost: 5 },
      { from: 20, to: 27, pts: [[290, 450], [310, 320], [300, 190]], types: 'BLKB', label: '🐊 Sumpfweg', desc: 'kürzer, aber Schlangen' }
    ]
  }
};

export const MAP_LIST = Object.entries(DEFS).map(([id, d]) => ({ id, name: d.name, icon: d.icon, short: d.short }));

// ---------- Hilfen: weiche Kurven ----------
function spline(pts, closed, per = 40) {
  const out = []; const n = pts.length; const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]; const p1 = pts[i];
    const p2 = pts[(i + 1) % n]; const p3 = pts[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per; const t2 = t * t; const t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
// count Punkte gleichmäßig auf der Kurve verteilen
function spread(curve, count, closed, skipEnds = false) {
  const len = [0];
  for (let i = 1; i < curve.length; i++) len.push(len[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
  let total = len[len.length - 1];
  if (closed) total += Math.hypot(curve[0][0] - curve[curve.length - 1][0], curve[0][1] - curve[curve.length - 1][1]);
  const out = []; let j = 0;
  for (let k = 0; k < count; k++) {
    const target = skipEnds ? ((k + 1) / (count + 1)) * total : (k / count) * total;
    while (j < len.length - 1 && len[j + 1] < target) j++;
    const a = curve[j]; const b = curve[(j + 1) % curve.length]; const seg = (len[j + 1] ?? total) - len[j] || 1;
    const f = Math.min(1, Math.max(0, (target - len[j]) / seg));
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

const cache = {};
export function getMap(id) {
  if (!DEFS[id]) id = 'insel';
  if (cache[id]) return cache[id];
  const d = DEFS[id];
  const loopPts = spread(spline(d.loop, true), d.types.length, true);
  const nodes = loopPts.map(([x, y], i) => ({ x, y, t: d.types[i] }));
  const L = nodes.length;
  const next = nodes.map((_, i) => [(i + 1) % L]);
  const junctions = {};
  d.branches.forEach((b, bi) => {
    const a = loopPts[b.from]; const z = loopPts[b.to];
    const pts = spread(spline([a, ...b.pts, z], false), b.types.length, false, true);
    const first = nodes.length;
    pts.forEach(([x, y], k) => { nodes.push({ x, y, t: b.types[k], branch: bi }); next.push([k < pts.length - 1 ? first + k + 1 : b.to]); });
    next[b.from] = [...next[b.from], first];
    junctions[b.from] = [{ to: (b.from + 1) % L, label: '➡️ Hauptweg', desc: '' }, { to: first, label: b.label, desc: b.desc, cost: b.cost || 0 }];
  });
  const prev = nodes.map(() => []);
  next.forEach((ns, i) => ns.forEach((n) => prev[n].push(i)));
  const info = (t) => d.special[t] || BASE_INFO[t] || BASE_INFO.B;
  const m = { id, name: d.name, icon: d.icon, short: d.short, theme: d.theme, special: d.special, nodes, next, prev, junctions, links: d.links || {}, eruption: d.eruption || 0, N: nodes.length, loopN: L, info,
    // Kanten (für Wege zeichnen)
    edges: next.flatMap((ns, i) => ns.map((n) => [i, n])) };
  // kürzester Weg (vorwärts) von a nach b – für Animationen
  m.route = (a, b, max = 14) => {
    if (a === b) return [];
    const from = new Map([[a, -1]]); let q = [a];
    for (let depth = 0; depth < max && q.length; depth++) {
      const nq = [];
      for (const u of q) for (const v of m.next[u] || []) if (!from.has(v)) { from.set(v, u); if (v === b) { const path = [v]; let c = u; while (c !== a) { path.unshift(c); c = from.get(c); } return path; } nq.push(v); }
      q = nq;
    }
    return null;
  };
  // Abstand in Schritten (vorwärts), z. B. "wie weit ist der Stern weg?"
  m.dist = (a, b) => { const r = m.route(a, b, 40); return r ? r.length : 99; };
  cache[id] = m;
  return m;
}
