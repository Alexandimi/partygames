// =====================================================================
//  PARTY-BRETT IN 3D – Insel, Felder, Figuren, Kamera, Effekte
//  Nutzt die eigene Mini-3D-Engine (gfx/mini3d.js).
//
//  Für flüssiges Laufen: Alles, was sich nicht bewegt (Insel, Weg, Felder,
//  Bäume, Burg), wird in ein Zwischenbild gezeichnet und nur neu berechnet,
//  wenn sich die Kamera bewegt. Pro Bild werden sonst nur Figuren und
//  Effekte gezeichnet.
// =====================================================================
import { Scene3D, pawn, mix } from '../gfx/mini3d.js';
import { getMap } from './maps.js';

const TILE_Y = 0.55;

// ---------- Welt einer Karte (wird je Karte einmal berechnet) ----------
// Alles mit festem Zufall → auf allen Geräten gleich.
let M = null; let W3 = []; let N = 0; let ISLAND = []; let TREES = []; let WAVES = []; let FLOWERS = []; let TH = null;
const worlds = {};
function buildWorld(map) {
  let seed = { insel: 7, vulkan: 19, dschungel: 31 }[map.id] || 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const w3 = map.nodes.map((n) => [(n.x - 500) / 10, (n.y - 310) / 10]);
  const shape = { insel: [54, 35, 0.5, 0], vulkan: [55, 36, 0.55, 1], dschungel: [56, 36, 0.4, 0.5] }[map.id] || [54, 35, 0.5, 0];
  const island = [];
  for (let i = 0; i < 64; i++) {
    const t = (i / 64) * Math.PI * 2; const c = Math.cos(t); const sn = Math.sin(t);
    const wob = 1 + shape[3] * (0.035 * Math.sin(t * 5 + 1) + 0.025 * Math.sin(t * 11));
    island.push([shape[0] * wob * Math.sign(c) * Math.abs(c) ** shape[2], shape[1] * wob * Math.sign(sn) * Math.abs(sn) ** shape[2]]);
  }
  // Abstand zum Weg (über alle Kanten)
  const segDist = (x, z) => Math.min(...map.edges.map(([a, b]) => {
    const [x0, z0] = w3[a]; const [x1, z1] = w3[b]; const dx = x1 - x0; const dz = z1 - z0; const L2 = dx * dx + dz * dz || 1;
    const k = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L2)); return Math.hypot(x - x0 - dx * k, z - z0 - dz * k);
  }));
  const inside = (x, z, f) => (Math.abs(x) / (shape[0] - 3)) ** 4 + (Math.abs(z) / (shape[1] - 3)) ** 4 < f;
  const center = { castle: [12, 9], volcano: [16, 13], temple: [12, 10] }[map.theme.landmark];
  const want = map.id === 'dschungel' ? 60 : map.id === 'vulkan' ? 30 : 36;
  const trees = [];
  for (let k = 0; k < 900 && trees.length < want; k++) {
    const x = -52 + rnd() * 104; const z = -33 + rnd() * 66;
    if (!inside(x, z, 0.92) || (Math.abs(x) < center[0] && Math.abs(z) < center[1])) continue;
    if (segDist(x, z) < 4.2 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.2)) continue;
    const kinds = map.theme.trees; const cols = map.theme.treeCols;
    trees.push({ x, z, h: 2.4 + rnd() * 2.4, kind: kinds[Math.floor(rnd() * kinds.length)], c: cols[Math.floor(rnd() * cols.length)], r: rnd() * 6 });
  }
  const waves = Array.from({ length: 36 }, () => ({ x: -90 + rnd() * 180, z: -70 + rnd() * 140, p: rnd() * 6 }));
  const flowers = Array.from({ length: 60 }, () => ({ x: -48 + rnd() * 96, z: -30 + rnd() * 60, c: map.theme.flowers[Math.floor(rnd() * 4)] }))
    .filter((f) => inside(f.x, f.z, 0.85) && segDist(f.x, f.z) > 2.8 && !(Math.abs(f.x) < center[0] - 3 && Math.abs(f.z) < center[1] - 3));
  return { W3: w3, N: w3.length, ISLAND: island, TREES: trees, WAVES: waves, FLOWERS: flowers, TH: map.theme };
}
function useMap(id) {
  const map = getMap(id);
  if (M && M.id === map.id) return false;
  const w = worlds[map.id] || (worlds[map.id] = buildWorld(map));
  M = map; ({ W3, N, ISLAND, TREES, WAVES, FLOWERS, TH } = w);
  return true;
}
useMap('insel');

const INTRO = 3.6;   // Sekunden Eröffnungsflug
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const lerp = (a, b, k) => a + (b - a) * k;

export function createBoard3D(canvas) {
  const g = canvas.getContext('2d');
  const scene = new Scene3D(g, 10, 10);
  // Zwischenbild für die unbewegliche Welt
  const stc = document.createElement('canvas'); const sg = stc.getContext('2d');
  const sScene = new Scene3D(sg, 10, 10);
  let staticKey = ''; let lastKey = ''; let staticAt = 0;
  // Hat der Browser die Zeichenflächen verworfen (z. B. nach App-Wechsel am Handy)? → neu malen
  const invalidate = () => { staticKey = ''; };
  document.addEventListener('visibilitychange', invalidate);
  window.addEventListener('pageshow', invalidate);
  canvas.addEventListener('contextrestored', invalidate);
  stc.addEventListener?.('contextrestored', invalidate);

  let st = null; let active = null; let mode = localStorage.getItem('ph_cam') || 'follow';
  const disp = {};
  let cam = { p: [0, 80, 80], t: [0, -2, 3] };
  let running = true; let last = 0; let tAll = 0;
  let dprCap = 2; let slow = 0; let frames = 0;
  const stats = { n: 0, sum: 0, max: 0 };
  const fx = [];                  // laufende Effekte
  let prev = null;                // letzter Spielstand (für "was hat sich geändert?")
  let starFly = null;             // Stern fliegt zum neuen Feld
  let swoopUntil = 0;             // kurzer Überblick (Rundenwechsel)
  let lastActive = null;
  let idleAcc = 0;
  let starHold = 0;

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(dprCap, window.devicePixelRatio || 1, 1800 / Math.max(1, r.width));
    const w = Math.max(200, Math.round(r.width * dpr)); const h = Math.max(120, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; stc.width = w; stc.height = h; staticKey = ''; }
    scene.resize(w, h); sScene.resize(w, h);
  }

  // ---------- Bewegungen ----------
  function plan() {
    if (!st) return;
    st.order.forEach((id) => {
      if (!st.players[id]) return;
      const to = st.players[id].pos | 0;
      const d = disp[id];
      if (!d) { disp[id] = { at: to, queue: [], t: 0 }; return; }
      const target = d.queue.length ? d.queue[d.queue.length - 1].to : d.at;
      if (target === to) return;
      const jumped = st.jump && st.jump.id === id && st.jump.to === to && st.jump.at !== d.jumpAt;   // Boot/Liane → fliegen
      if (jumped) d.jumpAt = st.jump.at;
      const route = jumped ? null : M.route(target, to, 13);
      if (route) route.forEach((n) => d.queue.push({ to: n, fly: false }));
      else d.queue.push({ to, fly: true });
    });
  }
  // aktuelle Position des fliegenden Sterns (hoher Bogen)
  function starPos() {
    const k = ease(Math.min(1, Math.max(0, starFly.t) / starFly.dur)); const [x0, z0] = tileXZ(starFly.from); const [x1, z1] = tileXZ(starFly.to);
    return [lerp(x0, x1, k), TILE_Y + 4.4 + Math.sin(k * Math.PI) * 14, lerp(z0, z1, k)];
  }
  const tileXZ = (i) => W3[i | 0] || W3[0];
  function playerWorld(id) {
    const d = disp[id];
    if (!d) return [0, TILE_Y, 0, 0];
    if (!d.queue.length) {
      const group = st.order.filter((o) => disp[o] && disp[o].at === d.at && !disp[o].queue.length);
      const gi = group.indexOf(id);
      const off = group.length > 1 ? [Math.cos((gi / group.length) * Math.PI * 2) * 1.3, Math.sin((gi / group.length) * Math.PI * 2) * 1.3] : [0, 0];
      const [x, z] = tileXZ(d.at); return [x + off[0], TILE_Y, z + off[1], 0];
    }
    const step = d.queue[0]; const dur = step.fly ? 0.8 : 0.24;
    const k = Math.min(1, d.t / dur);
    const [x0, z0] = tileXZ(d.at); const [x1, z1] = tileXZ(step.to);
    const e = ease(k);
    return [lerp(x0, x1, e), TILE_Y, lerp(z0, z1, e), Math.sin(k * Math.PI) * (step.fly ? 6 : 1.6)];
  }

  // ---------- Effekte: aus Änderungen am Spielstand ableiten ----------
  function snapshot(s) {
    return { star: s.star, round: s.round, p: Object.fromEntries(s.order.filter((id) => s.players[id]).map((id) => [id, { coins: s.players[id].coins | 0, stars: s.players[id].stars | 0 }])) };
  }
  function diff(s) {
    if (!prev) {
      prev = snapshot(s);
      if (s.round && s.round <= (s.s?.rounds || 99)) fx.push({ k: 'ribbon', txt: `RUNDE ${s.round}`, sub: s.round === 1 ? "Los geht's!" : '', t: -INTRO + 0.6, dur: 2.2 });
      return;
    }
    // Wurde der Stern gerade gekauft? Dann erst einsammeln, danach fliegt er weg.
    const buyer = s.star !== prev.star ? s.order.find((id) => prev.p[id] && s.players[id].stars > prev.p[id].stars && s.players[id].pos === prev.star) : null;
    s.order.forEach((id) => {
      const a = prev.p[id]; const b = s.players[id];
      if (!a || !b) return;
      const dc = b.coins - a.coins;
      if (dc) addCoins(id, dc);
      if (b.stars > a.stars) addStarGet(id, id === buyer);
      if (b.stars < a.stars) fx.push({ k: 'label', id, txt: '−⭐', col: '#fca5a5', t: 0, dur: 1.6 });
    });
    if (s.star !== prev.star && Number.isInteger(s.star) && Number.isInteger(prev.star)) starFly = { from: prev.star, to: s.star, t: buyer ? -1.3 : 0, dur: 1.9 };
    const rounds = s.s?.rounds || 99;
    if (s.round !== prev.round && prev.round && s.round <= rounds) {
      swoopUntil = tAll + 2.4;
      fx.push({ k: 'ribbon', txt: `RUNDE ${s.round}`, sub: rounds >= 5 && s.round > rounds - 3 ? '🔥 Endspurt!' : '', t: 0, dur: 2.2 });
    }
    prev = snapshot(s);
  }
  function addCoins(id, dc) {
    const n = Math.min(9, Math.abs(dc));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2; const sp = 2 + Math.random() * 3;
      fx.push({ k: 'coin', id, gain: dc > 0, x: 0, y: dc > 0 ? 0.8 : 3, z: 0, vx: Math.cos(a) * sp, vy: dc > 0 ? 9 + Math.random() * 4 : 2 + Math.random() * 2, vz: Math.sin(a) * sp, t: -i * 0.05, dur: 1.3 });
    }
    fx.push({ k: 'label', id, txt: (dc > 0 ? '+' : '−') + Math.abs(dc) + ' 🪙', col: dc > 0 ? '#fde047' : '#f87171', t: 0, dur: 1.7 });
  }
  function addStarGet(id, collected) {
    fx.push({ k: 'label', id, txt: '+1 ⭐', col: '#fde047', t: -0.9, dur: 1.8 });
    if (!collected) fx.push({ k: 'stardrop', id, t: 0, dur: 1.1 });   // Stern fällt vom Himmel
    if (disp[id]) disp[id].land = tAll + 1.0;
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; fx.push({ k: 'spark', id, a, t: -1.0, dur: 1.2 }); }
    fx.push({ k: 'ring', id, col: '#ffd700', t: -1.0, dur: 1.2, r: 6 });
  }
  function onLand(id, tile, last) {
    const [x, z] = tileXZ(tile);
    if (disp[id]) disp[id].land = tAll;              // Figur staucht beim Aufkommen kurz zusammen
    for (let i = 0; i < 4; i++) { const a = Math.random() * Math.PI * 2; fx.push({ k: 'dust', x: x + Math.cos(a) * 0.8, z: z + Math.sin(a) * 0.8, vx: Math.cos(a) * 1.5, vz: Math.sin(a) * 1.5, t: 0, dur: 0.5 }); }
    if (last) {
      const info = M.info((st && (st.hot || []).includes(tile)) ? 'L' : M.nodes[tile].t);
      fx.push({ k: 'ring', x, z, col: info.color, t: 0, dur: 0.9, r: 4 });
      if (!/[+−]/.test(info.icon)) fx.push({ k: 'pop', x, z, icon: info.icon, t: 0, dur: 1.1 });   // Münzfelder zeigen schon "+3 🪙"
    }
  }

  // ---------- Bild für Bild ----------
  // Sichere Bildschleife: Selbst wenn beim Zeichnen etwas schiefgeht, läuft sie weiter
  // und setzt die Ansicht zurück (statt stehen zu bleiben und nur Wasser zu zeigen).
  let errors = 0;
  function frame(ts) {
    if (!running) return;
    if (!canvas.isConnected) { running = false; release(); return; }
    requestAnimationFrame(frame);
    try { step(ts); errors = 0; } catch (e) {
      if (errors++ < 3) console.warn('3D-Brett: Zeichenfehler, Ansicht wird zurückgesetzt', e);
      recover();
    }
  }
  function recover() {
    try { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.shadowBlur = 0; } catch (e) { /* egal */ }
    fx.length = 0; starFly = null; prev = null; staticKey = ''; lastKey = ''; swoopUntil = 0;
    cam = { p: [0, 66, 60], t: [0, -2, 3] };
    Object.values(disp).forEach((d) => { d.queue = []; d.t = 0; });
  }
  function release() { stc.width = 0; stc.height = 0; }   // Speicher sofort freigeben (wichtig für iPhones)

  function step(ts) {
    const raw = (ts - (last || ts)) / 1000; last = ts;
    // Nichts zeichnen, wenn man es nicht sieht (Tab im Hintergrund oder Minispiel läuft darüber)
    if (document.hidden || document.querySelector('.arcade')) { staticKey = ''; return; }
    const dt = Math.min(0.05, raw); tAll += dt;
    if (frames++ > 10 && frames < 240) { slow += raw > 0.045 ? 1 : 0; if (slow > 40 && dprCap > 1) { dprCap = 1; slow = 0; } else if (slow > 40) { dprCap = 0.75; slow = -999; } }
    resize();
    let moving = false;
    Object.entries(disp).forEach(([id, d]) => {
      if (!d.queue.length) return;
      moving = true; d.t += dt;
      const dur = d.queue[0].fly ? 0.8 : 0.24;
      if (d.t >= dur) { d.at = d.queue.shift().to; d.t = 0; onLand(id, d.at, !d.queue.length && !(st && st.moving && st.moving.id === id && st.moving.left > 0)); }
    });
    // Effekte fortschreiben
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t >= fx[i].dur) fx.splice(i, 1); }
    if (starFly) { starFly.t += dt; if (starFly.t >= starFly.dur) starFly = null; }
    if (active !== lastActive) { if (active && st && st.stage === 'turns') fx.push({ k: 'turn', id: active, t: 0, dur: 2 }); lastActive = active; }
    // Kamera
    let want;
    // Kamera-Ziel: die aktive Figur – oder der Stern, solange er zu seinem neuen Platz fliegt
    let focus = active && disp[active] ? playerWorld(active) : null;
    if (starFly && starFly.t >= 0) { const sp = starPos(); focus = [sp[0], 0, sp[2]]; starHold = tAll + 0.9; }
    else if (st && tAll < starHold && W3[st.star]) { const [sx, sz] = W3[st.star]; focus = [sx, 0, sz]; }
    if (tAll < INTRO) {                                 // Eröffnungsflug um die Insel
      const k = ease(tAll / INTRO); const a = lerp(-2.4, 0, k); const r = lerp(76, 60, k);
      want = { p: [Math.sin(a) * r, lerp(34, 66, k), Math.cos(a) * r], t: [0, lerp(2, -2, k), lerp(0, 3, k)] };
      cam = { p: want.p.slice(), t: want.t.slice() };
    } else if (mode === 'overview' || !focus || tAll < swoopUntil) {
      // schmale Bildschirme (Handy hochkant): etwas weiter weg, damit die ganze Insel draufpasst
      const far = Math.min(1.5, Math.max(1, 1.6 / (canvas.width / canvas.height)));
      want = { p: [0, 66 * far, 60 * far], t: [0, -2, 3] };
    } else {
      const D = canvas.width / canvas.height < 1.3 ? 24 : 30;   // am Handy näher ran an die Figur
      want = { p: [focus[0] * 0.8, D, focus[2] + D], t: [focus[0], 0, focus[2] + 4] };
    }
    const k = 1 - Math.exp(-dt * (moving ? 3.5 : 2.4));
    let camMoving = false;
    const step = (v, i, arr) => { const d = arr[i] - v; if (Math.abs(d) < 0.02) return arr[i]; camMoving = true; return v + d * k; };
    cam.p = cam.p.map((v, i) => step(v, i, want.p));
    cam.t = cam.t.map((v, i) => step(v, i, want.t));
    // Ruhephase (nichts läuft, Kamera steht): nur 30 Bilder pro Sekunde → schont Akku und Handy
    const idle = !moving && !camMoving && !fx.length && !starFly && tAll > INTRO;
    idleAcc = idle ? idleAcc + raw : 1;
    if (idle && idleAcc < 1 / 31) return;
    idleAcc = 0;
    if (![...cam.p, ...cam.t].every(Number.isFinite)) throw new Error('Kamera ungültig');
    const t0 = performance.now(); draw(); const ms = performance.now() - t0;
    stats.n++; stats.sum += ms; stats.max = Math.max(stats.max, ms); window.__b3d = stats;
  }

  function draw() {
    const w = canvas.width; const h = canvas.height; const t = tAll;
    // 1) Meer (jedes Bild, ist billig)
    const bgG = g.createLinearGradient(0, 0, 0, h);
    bgG.addColorStop(0, TH.sky[0]); bgG.addColorStop(0.35, TH.sky[1]); bgG.addColorStop(1, TH.sky[2]);
    g.fillStyle = bgG; g.fillRect(0, 0, w, h);
    // Erdbeben beim Vulkanausbruch: Kamera wackelt kurz
    const qk = st && st.quake ? (Date.now() - st.quake) / 1000 : 9;
    const sh = qk < 2.5 ? (2.5 - qk) * 0.35 : 0;
    const cp = sh ? [cam.p[0] + Math.sin(t * 47) * sh, cam.p[1] + Math.sin(t * 61) * sh, cam.p[2]] : cam.p;
    scene.camera(cp, cam.t, 48); sScene.camera(cp, cam.t, 48);
    scene.begin();
    WAVES.forEach((wv) => { if (!scene.inView(wv.x, -2.4, wv.z, 1.7)) return; const a = 0.22 + 0.22 * Math.sin(t * 1.6 + wv.p); scene.disc(wv.x, -2.4, wv.z, 1.6, '#e0f2fe', { alpha: a, under: true, rz: 0.35, n: 8 }); });
    scene.end();
    // 2) feste Welt: Steht die Kamera still, wird sie EINMAL in ein Zwischenbild gemalt und danach
    //    nur noch kopiert. Bewegt sich die Kamera, wird sie direkt gemalt (Zwischenbild lohnt dann nicht).
    const key = cp.map((v) => v.toFixed(2)).join() + cam.t.map((v) => v.toFixed(2)).join() + w + 'x' + h;
    if (tAll - staticAt > 2.5 || sg.isContextLost?.() || stc.width !== w || stc.height !== h) staticKey = '';   // Zwischenbild verloren/veraltet → neu malen
    if (g.isContextLost?.()) return;       // Zwischenbild ab und zu erneuern (falls der Browser es verworfen hat)
    if (key === lastKey) {
      if (key !== staticKey) { sg.clearRect(0, 0, w, h); drawStatic(sScene); staticKey = key; staticAt = tAll; }
      g.drawImage(stc, 0, 0);
    } else drawStatic(scene);
    lastKey = key;
    // 3) alles Bewegliche
    scene.begin();
    drawDynamic(scene, t);
    scene.end();
    // 4) Banner direkt auf dem Bildschirm ("RUNDE 3")
    fx.forEach((f) => { if (f.k === 'ribbon' && f.t >= 0) ribbon(g, w, h, f); });
  }

  function ribbon(gg, w, h, f) {
    const k = f.t / f.dur;
    const inn = Math.min(1, k / 0.18); const out = k > 0.8 ? (k - 0.8) / 0.2 : 0;
    const x = (1 - ease(inn)) * -w + ease(out) * w;          // fliegt von links rein und nach rechts raus
    const cy = h * 0.3; const bh = Math.min(h * 0.2, w * 0.11);
    gg.save();
    gg.translate(x, 0);
    gg.globalAlpha = 0.92;
    const gr = gg.createLinearGradient(0, cy - bh / 2, 0, cy + bh / 2);
    gr.addColorStop(0, '#7c3aed'); gr.addColorStop(1, '#db2777');
    gg.fillStyle = gr;
    gg.beginPath(); gg.moveTo(0, cy - bh / 2); gg.lineTo(w, cy - bh / 2 - bh * 0.12); gg.lineTo(w, cy + bh / 2 - bh * 0.12); gg.lineTo(0, cy + bh / 2); gg.fill();
    // Lichtstreifen, der über das Band huscht
    const sx = ((f.t * 1.4) % 1) * w * 1.4 - w * 0.2;
    const sh = gg.createLinearGradient(sx - bh, 0, sx + bh, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,.35)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    gg.fillStyle = sh; gg.fill();
    gg.globalAlpha = 1;
    gg.textAlign = 'center'; gg.textBaseline = 'middle';
    const fs = bh * (f.sub ? 0.5 : 0.62);
    gg.font = `900 ${fs}px "Segoe UI",system-ui,sans-serif`;
    gg.lineWidth = fs / 7; gg.strokeStyle = 'rgba(0,0,0,.45)';
    const ty = cy - bh * 0.06 - (f.sub ? bh * 0.14 : 0);
    gg.strokeText(f.txt, w / 2, ty); gg.fillStyle = '#fff'; gg.fillText(f.txt, w / 2, ty);
    if (f.sub) { gg.font = `800 ${bh * 0.24}px "Segoe UI",system-ui,sans-serif`; gg.fillStyle = '#fde68a'; gg.fillText(f.sub, w / 2, cy + bh * 0.26); }
    gg.restore();
  }

  function drawStatic(s) {
    s.begin();
    const [c0, c1] = TH.cliff;
    for (let i = 0; i < ISLAND.length; i++) {
      const [x0, z0] = ISLAND[i]; const [x1, z1] = ISLAND[(i + 1) % ISLAND.length];
      if (!s.inView((x0 + x1) / 2, -1.5, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 2)) continue;
      s.poly([[x0, 0, z0], [x1, 0, z1], [x1 * 1.02, -3, z1 * 1.02], [x0 * 1.02, -3, z0 * 1.02]], i % 2 ? c0 : c1, { center: [0, -1.5, 0], under: true });
    }
    s.poly(ISLAND.map(([x, z]) => [x * 1.035, -0.05, z * 1.035]), TH.sand, { n: [0, 1, 0], under: true, both: true });
    s.poly(ISLAND.map(([x, z]) => [x * 0.97, 0, z * 0.97]), TH.grass, { n: [0, 1, 0], under: true, both: true });
    s.poly(ISLAND.map(([x, z]) => [x * 0.6, 0.01, z * 0.55]), TH.grass2, { n: [0, 1, 0], under: true, both: true });
    FLOWERS.forEach((f) => s.inView(f.x, 0, f.z, 0.4) && s.disc(f.x, 0.02, f.z, 0.28, f.c, { under: true, n: 6 }));
    // Wege (alle Verbindungen, auch Abzweigungen)
    M.edges.forEach(([a, b]) => {
      const [x0, z0] = W3[a]; const [x1, z1] = W3[b];
      const dx = x1 - x0; const dz = z1 - z0; const l = Math.hypot(dx, dz) || 1; const nx = (-dz / l) * 1.1; const nz = (dx / l) * 1.1;
      if (!s.inView((x0 + x1) / 2, 0, (z0 + z1) / 2, l / 2 + 1.2)) return;
      s.poly([[x0 + nx, 0.04, z0 + nz], [x1 + nx, 0.04, z1 + nz], [x1 - nx, 0.04, z1 - nz], [x0 - nx, 0.04, z0 - nz]], TH.path, { n: [0, 1, 0], under: true, both: true });
    });
    // Boot/Rutsche/Liane: gepunktete Bahn zum Ziel
    Object.entries(M.links).forEach(([a, b]) => {
      const [x0, z0] = W3[a]; const [x1, z1] = W3[b]; const col = M.special.T.color;
      // Bogen nach außen (übers Wasser bzw. am Rand entlang)
      const mx = (x0 + x1) / 2; const mz = (z0 + z1) / 2; const ml = Math.hypot(mx, mz) || 1; const ox = (mx / ml) * 14; const oz = (mz / ml) * 10;
      for (let k = 1; k < 16; k++) { const f = k / 16; const b = Math.sin(f * Math.PI); const x = x0 + (x1 - x0) * f + ox * b; const z = z0 + (z1 - z0) * f + oz * b; if (s.inView(x, 0, z, 0.6)) s.disc(x, 0.06, z, 0.38, col, { under: true, n: 8 }); }
    });
    const lm = TH.landmark;
    if (s.inView(0, 4, 0.4, 14)) { if (lm === 'volcano') volcano(s); else if (lm === 'temple') temple(s); else castle(s); }
    TREES.forEach((tr) => { if (s.inView(tr.x, tr.h * 0.5, tr.z, tr.h * 0.6 + 2)) tree(s, tr); });
    for (let i = 0; i < N; i++) {
      const [x, z] = W3[i]; const info = M.info(M.nodes[i].t);
      if (!s.inView(x, 1, z, i === 0 ? 5 : 2.8)) continue;
      s.prism(x, 0, z, 2.25, TILE_Y, 12, mix(info.color, '#000000', 0.25), { top: info.color, rot: 0.26 });
      s.disc(x, TILE_Y + 0.01, z, 1.55, mix(info.color, '#ffffff', 0.28), { bias: 0.05 });
      if (info.icon.length <= 2 && /[+−]/.test(info.icon)) s.label([x, TILE_Y + 0.6, z], info.icon, 1.25, '#fff', { bias: -0.4 });
      else s.emoji([x, TILE_Y + 0.9, z], info.icon, 1.45, { bias: -0.4 });
      if (M.junctions[i]) { s.prism(x + 2.4, 0, z - 1.6, 0.1, 2.6, 5, '#78350f'); s.emoji([x + 2.4, 3, z - 1.6], '🪧', 1.5); }
      if (i === 0) { s.prism(x - 2.6, 0, z - 1.2, 0.12, 4.2, 6, '#e5e7eb'); s.emoji([x - 2.1, 4.1, z - 1.2], '🏁', 1.8); s.label([x - 2.6, 5.6, z - 1.2], 'START', 1.0, '#fde68a'); }
    }
    s.end();
  }

  function drawDynamic(s, t) {
    if (TH.landmark === 'castle') {   // Fahne auf der Burg
      s.sprite([0.9, 11.2 + Math.sin(t * 3) * 0.1, 0.4], (gg, x, y, k) => { gg.fillStyle = '#ff4f9a'; gg.beginPath(); gg.moveTo(x - 0.9 * k, y - 0.5 * k); gg.lineTo(x + 0.9 * k * (0.85 + Math.sin(t * 6) * 0.15), y); gg.lineTo(x - 0.9 * k, y + 0.5 * k); gg.fill(); });
    } else if (TH.landmark === 'volcano') {   // glühender Krater + Rauch
      const quake = st && st.quake && Date.now() - st.quake < 4000;
      s.disc(0, 8.05, 0, 3.3 + Math.sin(t * 5) * 0.15, quake ? '#fde047' : '#f97316', { alpha: 0.95, bias: 0.05 });
      for (let i = 0; i < (quake ? 7 : 4); i++) {
        const k = ((t * (quake ? 0.5 : 0.22) + i / (quake ? 7 : 4)) % 1);
        s.sprite([Math.sin(i * 2.1 + t * 0.3) * (1 + k * 3), 9 + k * (quake ? 16 : 10), Math.cos(i * 1.7) * k * 2], (gg, x, y, kk) => {
          gg.fillStyle = quake && i % 2 ? `rgba(249,115,22,${0.45 * (1 - k)})` : `rgba(120,113,108,${0.32 * (1 - k)})`;
          gg.beginPath(); gg.arc(x, y, Math.min(60, (0.8 + k * 1.8) * kk), 0, Math.PI * 2); gg.fill();
        }, -2);
      }
    } else if (TH.landmark === 'temple') {   // flackernde Fackeln am Tempel
      [[-2.2, 2.3], [2.2, 2.3]].forEach(([x, z]) => s.emoji([x, 9.2 + Math.sin(t * 9 + x) * 0.08, z], '🔥', 1.3 + Math.sin(t * 12 + x) * 0.12));
    }
    if (!st) return;
    // Lava-Felder (Vulkan-Ausbruch)
    (st.hot || []).forEach((i) => {
      if (!W3[i]) return; const [x, z] = W3[i];
      s.disc(x, TILE_Y + 0.04, z, 2.15, '#b91c1c', { alpha: 0.92, bias: 0.03 });
      s.disc(x, TILE_Y + 0.06, z, 1.3 + Math.sin(t * 4 + i) * 0.15, '#fb923c', { alpha: 0.9, bias: 0.02 });
      s.emoji([x, TILE_Y + 1.2 + Math.sin(t * 3 + i) * 0.15, z], '🔥', 1.6, { bias: -0.6 });
    });
    // Stern (oder Stern im Flug)
    if (starFly && starFly.t < 0) {
      // Stern wird eingesammelt: dreht sich, wird größer und saust in die Figur
      const k = Math.min(1, (starFly.t + 1.3) / 1.0); const [sx, sz] = W3[starFly.from];
      if (k < 1) s.emoji([sx, TILE_Y + 4.4 - ease(k) * 2.6, sz], '⭐', 3.4 * (1 + Math.sin(k * Math.PI) * 0.5) * (1 - k * k * 0.8), { glow: '#ffd700', bias: -6 });
    } else if (starFly) {
      const k = ease(Math.min(1, starFly.t / starFly.dur)); const [x0, z0] = tileXZ(starFly.from); const [x1, z1] = tileXZ(starFly.to);
      const [x, y, z] = starPos();
      s.emoji([x, y, z], '⭐', 3.6, { glow: '#ffd700' });
      for (let i = 1; i <= 5; i++) { const kk = Math.max(0, k - i * 0.04); s.emoji([lerp(x0, x1, kk), TILE_Y + 4.4 + Math.sin(kk * Math.PI) * 14, lerp(z0, z1, kk)], '✨', 1.4 - i * 0.18); }
    } else if (W3[st.star]) {
      const [sx, sz] = W3[st.star];
      s.prism(sx, TILE_Y, sz, 1.5, 9, 10, '#fde047', { alpha: 0.2, flat: true, rTop: 0.6 });
      s.disc(sx, TILE_Y + 0.03, sz, 2.4 + Math.sin(t * 4) * 0.2, '#ffd700', { alpha: 0.5, bias: 0.04 });
      s.emoji([sx, TILE_Y + 4.4 + Math.sin(t * 2.2) * 0.5, sz], '⭐', 3.4, { glow: '#ffd700' });
      for (let i = 0; i < 3; i++) { const a = t * 1.5 + (i * Math.PI * 2) / 3; s.emoji([sx + Math.cos(a) * 2.2, TILE_Y + 4.4 + Math.sin(t * 3 + i) * 0.8, sz + Math.sin(a) * 2.2], '✨', 0.9); }
    }
    // Figuren
    const pw = {};
    st.order.forEach((id) => {
      if (!disp[id] || !st.players[id]) return;
      const p = st.players[id]; const [x, y, z, hop] = playerWorld(id); pw[id] = [x, y + hop, z];
      const since = tAll - (disp[id].land ?? -9);
      const squash = since >= 0 && since < 0.22 ? Math.sin((since / 0.22) * Math.PI) : 0;
      pawn(s, x, y, z, p, { r: 0.95, hop, ring: id === active, t, squash });
    });
    // Schritt-Anzeige über der laufenden Figur
    if (st.moving && pw[st.moving.id] && st.moving.left > 0) {
      const [x, y, z] = pw[st.moving.id]; const col = st.players[st.moving.id].color;
      s.sprite([x, y + 4.4, z], (gg, sx, sy, k) => {
        const r = 1.05 * k; gg.fillStyle = col; gg.beginPath(); gg.arc(sx, sy, r, 0, Math.PI * 2); gg.fill();
        gg.lineWidth = r * 0.16; gg.strokeStyle = '#fff'; gg.stroke();
        gg.font = `900 ${r * 1.25}px "Segoe UI",system-ui,sans-serif`; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillStyle = '#fff'; gg.fillText(String(st.moving.left), sx, sy + r * 0.05);
      }, -5);
    }
    // Effekte
    fx.forEach((f) => {
      const k = Math.max(0, f.t / f.dur); if (f.t < 0) return;
      const base = f.id && pw[f.id] ? pw[f.id] : [f.x || 0, TILE_Y, f.z || 0];
      if (f.k === 'coin') {
        const tt = f.t; const x = base[0] + f.vx * tt * 0.6; const z = base[2] + f.vz * tt * 0.6; const y = base[1] + f.y + f.vy * tt - 14 * tt * tt;
        s.emoji([x, Math.max(TILE_Y + 0.3, y), z], '🪙', 0.9, { alpha: 1 - k * k, bias: -4 });
      } else if (f.k === 'label') {
        s.label([base[0], base[1] + 3.6 + k * 2.4, base[2]], f.txt, 1.7 * (k < 0.15 ? 0.6 + k * 2.7 : 1), f.col, { bias: -6 });
      } else if (f.k === 'stardrop') {
        const y = lerp(base[1] + 14, base[1] + 3, ease(Math.min(1, k * 1.1)));
        s.emoji([base[0], y, base[2]], '⭐', 3 * (1 + Math.sin(k * Math.PI) * 0.3), { glow: '#ffd700', bias: -6 });
      } else if (f.k === 'spark') {
        const r = 0.5 + k * 5; s.emoji([base[0] + Math.cos(f.a) * r, base[1] + 2.5 + Math.sin(k * Math.PI) * 2, base[2] + Math.sin(f.a) * r], '✨', 0.9 * (1 - k), { bias: -5 });
      } else if (f.k === 'ring') {
        s.disc(base[0], TILE_Y + 0.06, base[2], 1 + k * (f.r || 4), f.col, { alpha: 0.75 * (1 - k), bias: 0.02 });
      } else if (f.k === 'dust') {
        s.disc(f.x + f.vx * f.t, TILE_Y + 0.08 + k * 0.4, f.z + f.vz * f.t, 0.35 + k * 0.6, '#f1f5f9', { alpha: 0.6 * (1 - k), bias: -0.5 });
      } else if (f.k === 'pop') {
        const sc = k < 0.25 ? k * 4 : 1; s.emoji([f.x, TILE_Y + 2 + k * 2, f.z], f.icon, 2.2 * sc, { alpha: 1 - Math.max(0, k - 0.5) * 2, bias: -3 });
      } else if (f.k === 'turn' && pw[f.id]) {
        const p = st.players[f.id]; const a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
        s.prism(base[0], TILE_Y, base[2], 2.2, 16, 12, '#fff7cc', { alpha: 0.18 * a, flat: true, rTop: 0.3, bias: 2 });
        if (!(st.moving && st.moving.id === f.id)) flag(s, [base[0], base[1] + 6.6 + Math.sin(k * Math.PI) * 0.5, base[2]], `${p.name} ist dran!`, p.color, a);
      }
    });
  }

  requestAnimationFrame(frame);
  return {
    update(state, activeId) {
      if (state?.s && useMap(state.s.map)) { staticKey = ''; lastKey = ''; Object.keys(disp).forEach((k) => delete disp[k]); prev = null; }
      st = state; active = activeId; diff(state); plan();
    },
    toggleCam() { mode = mode === 'follow' ? 'overview' : 'follow'; localStorage.setItem('ph_cam', mode); return mode; },
    get mode() { return mode; },
    destroy() { running = false; }
  };
}

// Namensschild in Spielerfarbe (schaut immer zur Kamera)
function flag(s, p, txt, color, alpha = 1) {
  s.sprite(p, (g, x, y, k) => {
    const fs = Math.max(11, 1.05 * k); g.font = `900 ${fs}px "Segoe UI",system-ui,sans-serif`;
    const w = g.measureText(txt).width + fs * 1.2; const h = fs * 1.7;
    g.globalAlpha = alpha;
    g.fillStyle = color; g.beginPath();
    if (g.roundRect) g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); else g.rect(x - w / 2, y - h / 2, w, h);
    g.fill(); g.lineWidth = fs * 0.14; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
    g.beginPath(); g.moveTo(x - fs * 0.4, y + h / 2 - 1); g.lineTo(x + fs * 0.4, y + h / 2 - 1); g.lineTo(x, y + h / 2 + fs * 0.5); g.fillStyle = color; g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y + fs * 0.04);
  }, -7);
}

// ---------- Bäume & Wahrzeichen ----------
function tree(s, tr) {
  const { x, z, h, c } = tr;
  if (tr.kind !== 'rock') s.disc(x + 0.6, 0.02, z + 0.4, 1.4, [0, 0, 0], { alpha: 0.18, under: true });
  if (tr.kind === 'pine') {
    s.prism(x, 0, z, 0.35, h * 0.4, 6, '#7c4a1e');
    s.cone(x, h * 0.3, z, 1.6, h * 0.7, 7, c); s.cone(x, h * 0.62, z, 1.15, h * 0.6, 7, mix(c, '#ffffff', 0.08));
  } else if (tr.kind === 'palm') {
    const lean = 0.5 + (tr.r % 1) * 0.6; const dir = tr.r;
    const tx = x + Math.cos(dir) * lean; const tz = z + Math.sin(dir) * lean; const top = h * 1.15;
    s.prism(x, 0, z, 0.3, top * 0.5, 6, '#a16207'); s.prism((x + tx) / 2, top * 0.5, (z + tz) / 2, 0.26, top * 0.5, 6, '#92400e');
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + dir; const L = 2.6; const ex = tx + Math.cos(a) * L; const ez = tz + Math.sin(a) * L;
      const px = -Math.sin(a) * 0.45; const pz = Math.cos(a) * 0.45;
      s.poly([[tx, top, tz], [tx + Math.cos(a) * L * 0.5 + px, top + 0.25, tz + Math.sin(a) * L * 0.5 + pz], [ex, top - 1, ez], [tx + Math.cos(a) * L * 0.5 - px, top + 0.25, tz + Math.sin(a) * L * 0.5 - pz]],
        k % 2 ? c : mix(c, '#000000', 0.12), { both: true });
    }
  } else if (tr.kind === 'dead') {
    s.prism(x, 0, z, 0.28, h * 0.9, 5, '#44403c');
    s.box(x + 0.5, h * 0.55, z, 1.4, 0.18, 0.18, '#57534e', { rot: tr.r }); s.box(x - 0.4, h * 0.75, z, 1.1, 0.16, 0.16, '#57534e', { rot: tr.r + 2 });
  } else if (tr.kind === 'rock') {
    s.prism(x, 0, z, 0.9 + (tr.r % 1) * 0.8, 0.6 + (tr.r % 1) * 0.9, 6, '#57534e', { rTop: 0.5, top: '#78716c', rot: tr.r });
  } else if (tr.kind === 'jungle') {
    s.prism(x, 0, z, 0.4, h * 0.6, 6, '#713f12');
    s.prism(x, h * 0.55, z, 2.2, h * 0.35, 9, mix(c, '#000000', 0.15), { rTop: 1.6, top: c });
    s.prism(x, h * 0.85, z, 1.5, h * 0.3, 9, c, { rTop: 0.7, top: mix(c, '#ffffff', 0.12) });
  } else {
    s.prism(x, 0, z, 0.35, h * 0.4, 6, '#7c4a1e');
    s.prism(x, h * 0.35, z, 1.45, h * 0.55, 8, c, { rTop: 0.6, top: mix(c, '#ffffff', 0.12) }); s.prism(x, h * 0.2, z, 1.1, h * 0.18, 8, mix(c, '#000000', 0.12), { rTop: 1.45 });
  }
}
function volcano(s) {
  s.prism(0, 0, 0, 15, 8, 20, '#44403c', { rTop: 4.2, top: '#1c1917' });          // ein gleichmäßiger Kegel
  s.prism(0, 8, 0, 4.6, 0.5, 20, '#292524', { rTop: 4.2, top: '#1c1917' });       // Kraterrand
  // Lavaströme genau auf der Kegelfläche (leicht angehoben)
  [[0.5, 0.9], [2.4, 0.7], [4.3, 1]].forEach(([a, w]) => {
    const ca = Math.cos(a); const sa = Math.sin(a); const px = -sa; const pz = ca;
    const P = (r, y, side) => [ca * r + px * side, y + 0.18, sa * r + pz * side];
    s.poly([P(4.4, 7.9, w * 0.7), P(15.2, -0.1, w * 1.6), P(15.2, -0.1, -w * 1.6), P(4.4, 7.9, -w * 0.7)], '#ea580c', { flat: true, bias: -0.3 });
    s.poly([P(4.4, 7.95, w * 0.3), P(15.2, -0.05, w * 0.7), P(15.2, -0.05, -w * 0.7), P(4.4, 7.95, -w * 0.3)], '#fbbf24', { flat: true, bias: -0.35 });
  });
}
function temple(s) {
  const st = ['#a8a29e', '#9c958f', '#8f8882', '#827b75'];
  s.box(0, 0, 0, 19, 1.6, 15, st[0], { top: '#84cc16' });
  s.box(0, 1.6, 0, 15, 1.6, 12, st[1], { top: '#65a30d' });
  s.box(0, 3.2, 0, 11, 1.6, 9, st[2], { top: '#a3a3a3' });
  s.box(0, 4.8, 0, 7.5, 1.6, 6, st[3], { top: '#a3a3a3' });
  s.box(0, 6.4, 0, 4.4, 2.6, 3.6, '#78716c', { top: '#facc15' });
  s.box(0, 6.4, 1.85, 1.6, 1.8, 0.1, '#1c1917');
  for (let k = 0; k < 4; k++) s.box(0, k * 1.6, 7.4 - k * 1.55, 3, 1.6, 1.2, '#d6d3d1');   // Treppe
  s.prism(-2.2, 6.4, 2.3, 0.18, 2.6, 5, '#44403c'); s.prism(2.2, 6.4, 2.3, 0.18, 2.6, 5, '#44403c');
}
function castle(s) {
  const stone = '#e5e7eb'; const roof = '#ef4444';
  s.box(0, 0, 0, 10, 0.6, 7, '#9ca3af', { top: '#d1d5db' });
  s.box(0, 0.6, 0.4, 6.4, 3.6, 4.2, stone, { top: '#f3f4f6' });
  for (const [x, z] of [[-4.2, -2.8], [4.2, -2.8], [-4.2, 2.8], [4.2, 2.8]]) {
    s.prism(x, 0.6, z, 1.15, 4.6, 10, '#f3f4f6');
    s.cone(x, 5.2, z, 1.5, 2.6, 10, roof);
  }
  s.prism(0, 4.2, 0.4, 1.6, 2.6, 10, '#f9fafb');
  s.cone(0, 6.8, 0.4, 2.1, 3.2, 10, '#f97316');
  s.box(0, 0.6, 2.55, 1.6, 2.2, 0.1, '#7c2d12');
  s.emoji([0, 11, 0.4], '🎉', 2.2);
  s.prism(0, 10, 0.4, 0.07, 1.6, 4, '#6b7280');
}
