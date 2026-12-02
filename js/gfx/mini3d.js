// =====================================================================
//  MINI-3D – eine kleine eigene 3D-Engine für die normale Zeichenfläche
//  (ohne fremde Bibliotheken, läuft auch auf Handys).
//
//  Prinzip: Jedes Bild werden alle Flächen gesammelt, perspektivisch
//  umgerechnet, nach Entfernung sortiert (hinten zuerst) und mit Licht
//  schattiert gezeichnet ("Maleralgorithmus").
//
//  Benutzung:
//    const s = new Scene3D(ctx, breite, höhe);
//    s.camera([x,y,z], [zielX,zielY,zielZ], 50);   // y = oben
//    s.begin();  s.box(...); s.prism(...); s.sprite(...);  s.end();
// =====================================================================
import { drawEmoji, drawText, drawGlow, drawBall } from './sprites.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const colCache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = colCache.get(c);
  if (v) return v;
  let h = String(c).replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  colCache.set(c, v);
  return v;
}
export const mix = (a, b, t) => { const A = rgb(a); const B = rgb(b); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export class Scene3D {
  constructor(g, w, h) {
    this.g = g; this.w = w; this.h = h;
    this.light = norm([-0.45, 1, 0.35]);
    this.amb = 0.48; this.dif = 0.62;
    this.fog = null;          // { color: '#…', near, far }
    this.camera([0, 20, 30], [0, 0, 0], 50);
  }
  resize(w, h) { this.w = w; this.h = h; this.camera(this.cam, this.tgt, this.fov); }
  camera(pos, target, fov = 50) {
    this.cam = pos; this.tgt = target; this.fov = fov;
    this.fw = norm(sub(target, pos));
    this.rt = norm(cross(this.fw, [0, 1, 0]));
    this.up = cross(this.rt, this.fw);
    this.F = (this.h / 2) / Math.tan((fov * Math.PI) / 360);
  }
  // Welt → Bildschirm: [x, y, Tiefe]
  project(p) {
    const d = sub(p, this.cam);
    const z = dot(d, this.fw);
    return [this.w / 2 + (dot(d, this.rt) * this.F) / z, this.h / 2 - (dot(d, this.up) * this.F) / z, z];
  }
  scaleAt(z) { return this.F / z; }
  // Liegt eine Kugel (Mitte x,y,z, Radius r) zumindest teilweise im Bild? → sonst gar nicht erst zeichnen
  inView(x, y, z, r) {
    const dx = x - this.cam[0]; const dy = y - this.cam[1]; const dz = z - this.cam[2];
    const zz = dx * this.fw[0] + dy * this.fw[1] + dz * this.fw[2];
    if (zz < -r) return false;
    if (zz < r + 0.5) return true;
    const m = (r * this.F) / zz;
    const sx = this.w / 2 + ((dx * this.rt[0] + dy * this.rt[1] + dz * this.rt[2]) * this.F) / zz;
    const sy = this.h / 2 - ((dx * this.up[0] + dy * this.up[1] + dz * this.up[2]) * this.F) / zz;
    return sx > -m && sx < this.w + m && sy > -m && sy < this.h + m;
  }

  // Wie viele Ecken braucht ein runder Körper? Etwa eine Ecke pro 1,6 Bildpunkte Radius,
  // aber nie weniger als "min" und nie mehr als gewünscht.
  lod(x, y, z, r, n, min) {
    const zz = (x - this.cam[0]) * this.fw[0] + (y - this.cam[1]) * this.fw[1] + (z - this.cam[2]) * this.fw[2];
    if (zz <= 0.5) return n;
    return Math.max(min, Math.min(n, Math.round((r * this.F) / zz / 1.6)));
  }

  begin() { this.items = []; this.under = []; }

  // Fläche. pts = [[x,y,z],…]. opt: { n (Normale), center (Körpermitte), both (beidseitig), alpha, stroke, flat (kein Licht), under (zuerst zeichnen), glow }
  poly(pts, color, opt = {}) {
    let n = opt.n;
    if (!n) {
      n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
      if (opt.center) {
        const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length, a[2] + p[2] / pts.length], [0, 0, 0]);
        if (dot(n, sub(c, opt.center)) < 0) n = [-n[0], -n[1], -n[2]];
      }
    }
    if (!opt.both && dot(n, sub(this.cam, pts[0])) <= 0) return;   // Rückseite
    // in Kamera-Koordinaten umrechnen und an der vorderen Ebene abschneiden
    const NEAR = 0.5;
    const vs = pts.map((p) => { const d = sub(p, this.cam); return [dot(d, this.rt), dot(d, this.up), dot(d, this.fw)]; });
    let vv = vs;
    if (vs.some((v) => v[2] < NEAR)) {
      vv = [];
      for (let i = 0; i < vs.length; i++) {
        const a = vs[i]; const b = vs[(i + 1) % vs.length];
        const ai = a[2] >= NEAR; const bi = b[2] >= NEAR;
        if (ai) vv.push(a);
        if (ai !== bi) { const t = (NEAR - a[2]) / (b[2] - a[2]); vv.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); }
      }
      if (vv.length < 3) return;
    }
    const pr = []; let zs = 0;
    for (const v of vv) { pr.push([this.w / 2 + (v[0] * this.F) / v[2], this.h / 2 - (v[1] * this.F) / v[2], v[2]]); zs += v[2]; }
    const z = zs / vv.length;
    let c = rgb(color);
    if (!opt.flat) {
      const l = this.amb + this.dif * Math.max(0, dot(n, this.light));
      c = [Math.min(255, c[0] * l), Math.min(255, c[1] * l), Math.min(255, c[2] * l)];
    }
    if (this.fog) { const t = Math.max(0, Math.min(1, (z - this.fog.near) / (this.fog.far - this.fog.near))); if (t > 0) c = mix(c, this.fog.color, t * 0.85); }
    const item = { z: z + (opt.bias || 0), pr, c, a: opt.alpha ?? 1, s: opt.stroke, glow: opt.glow };
    (opt.under ? this.under : this.items).push(item);
  }
  quad(a, b, c, d, color, opt) { this.poly([a, b, c, d], color, opt); }

  // Quader: Mittelpunkt unten (x, y, z), Breite w, Höhe h, Tiefe d. opt.rot = Drehung um die Hochachse
  box(x, y, z, w, h, d, color, opt = {}) {
    if (!this.inView(x, y + h / 2, z, 0.5 * Math.sqrt(w * w + h * h + d * d))) return;   // außerhalb des Bildes: gar nicht erst rechnen
    const r = opt.rot || 0; const c = Math.cos(r); const sn = Math.sin(r);
    const P = (dx, dy, dz) => [x + dx * c - dz * sn, y + dy, z + dx * sn + dz * c];
    const N = (nx, nz) => [nx * c - nz * sn, 0, nx * sn + nz * c];
    const a = w / 2; const b = d / 2; const top = opt.top || color;
    this.poly([P(-a, h, -b), P(a, h, -b), P(a, h, b), P(-a, h, b)], top, { ...opt, n: [0, 1, 0] });
    const sk = opt.skip || '';                       // verdeckte Seiten weglassen: 'f' vorne, 'b' hinten, 'r' rechts, 'l' links
    if (!sk.includes('f')) this.poly([P(-a, 0, b), P(a, 0, b), P(a, h, b), P(-a, h, b)], opt.front || color, { ...opt, n: N(0, 1) });
    if (!sk.includes('b')) this.poly([P(-a, 0, -b), P(-a, h, -b), P(a, h, -b), P(a, 0, -b)], color, { ...opt, n: N(0, -1) });
    if (!sk.includes('r')) this.poly([P(a, 0, -b), P(a, h, -b), P(a, h, b), P(a, 0, b)], color, { ...opt, n: N(1, 0) });
    if (!sk.includes('l')) this.poly([P(-a, 0, -b), P(-a, 0, b), P(-a, h, b), P(-a, h, -b)], color, { ...opt, n: N(-1, 0) });
  }
  // Kugel (als schattierter Kreis, schaut immer zur Kamera) + Schatten
  ball(x, y, z, r, color, opt = {}) {
    if (opt.shadow !== false) this.disc(x + 0.25, 0.03, z + 0.2, r * Math.max(0.4, 1 - y / 12), [0, 0, 0], { alpha: 0.28, bias: 0.5 });
    const hi = mix(color, '#ffffff', 0.55); const lo = mix(color, '#000000', 0.45);
    const H = css(hi); const M = css(rgb(color)); const L = css(lo);
    this.sprite([x, y + r, z], (g, sx, sy, k) => {
      const rr = r * k; if (rr < 0.5) return;
      if (opt.glow) drawGlow(g, sx, sy, rr, opt.glow, rr * 1.2);
      drawBall(g, sx, sy, rr, H, M, L);
    }, opt.bias || 0);
  }
  // Prisma/Zylinder: Mitte unten (x,y,z), Radius r, Höhe h, Ecken n, rot = Drehung um y
  prism(x, y, z, r, h, n, color, opt = {}) {
    const top = []; const bot = []; const rot = opt.rot || 0; const r2 = opt.rTop ?? r;
    if (!this.inView(x, y + h / 2, z, Math.sqrt(Math.max(r, r2) ** 2 + h * h / 4))) return;
    n = this.lod(x, y + h / 2, z, Math.max(r, r2), n, 6);   // kleine/ferne Körper mit weniger Ecken (sieht man nicht, spart viel)
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      bot.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]);
      top.push([x + Math.cos(a) * r2, y + h, z + Math.sin(a) * r2]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; const a = rot + ((i + 0.5) / n) * Math.PI * 2;
      this.poly([bot[i], bot[j], top[j], top[i]], opt.side || color, { n: norm([Math.cos(a), (r - r2) / Math.max(0.01, h), Math.sin(a)]), ...opt, top: undefined });
    }
    if (r2 > 0.01) this.poly([...top].reverse(), opt.top || color, { n: [0, 1, 0], ...opt });
  }
  // Kegel (z. B. Baumkrone)
  cone(x, y, z, r, h, n, color, opt = {}) {
    const tip = [x, y + h, z];
    for (let i = 0; i < n; i++) {
      const a0 = (opt.rot || 0) + (i / n) * Math.PI * 2; const a1 = (opt.rot || 0) + ((i + 1) / n) * Math.PI * 2; const am = (a0 + a1) / 2;
      this.poly([[x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], tip], color, { n: norm([Math.cos(am), r / h, Math.sin(am)]), ...opt });
    }
  }
  // flache Scheibe am Boden (Schatten, Ringe)
  disc(x, y, z, r, color, opt = {}) {
    const pts = []; const n = this.lod(x, y, z, Math.max(r, opt.rz || r), opt.n || 18, 8);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([x + Math.cos(a) * r, y, z + Math.sin(a) * (opt.rz || r)]); }
    this.poly(pts, color, { n: [0, 1, 0], flat: true, both: true, ...opt });
  }
  // Bild/Emoji/Text, das immer zur Kamera schaut. draw(g, x, y, pixelProEinheit)
  sprite(p, draw, bias = 0) {
    const q = this.project(p);
    if (q[2] < 0.4) return;
    this.items.push({ z: q[2] + bias, sp: true, x: q[0], y: q[1], k: this.F / q[2], draw });
  }
  emoji(p, ch, size, opt = {}) {
    this.sprite(p, (g, x, y, k) => {
      const s = size * k;
      if (s < 3) return;
      if (opt.alpha != null) g.globalAlpha = opt.alpha;
      drawEmoji(g, ch, x, y, s, { glow: opt.glow || '', baseline: opt.base || 'middle' });
    }, opt.bias || 0);
  }
  label(p, txt, size, color = '#fff', opt = {}) {
    this.sprite(p, (g, x, y, k) => {
      drawText(g, txt, x, y, Math.max(9, size * k), color, 'center', { outline: true });
    }, opt.bias || -0.01);
  }

  end() {
    const g = this.g;
    const drawPoly = (it) => {
      g.beginPath();
      g.moveTo(it.pr[0][0], it.pr[0][1]);
      for (let i = 1; i < it.pr.length; i++) g.lineTo(it.pr[i][0], it.pr[i][1]);
      g.closePath();
      g.fillStyle = css(it.c, it.a);
      if (it.glow) { g.save(); g.shadowColor = it.glow; g.shadowBlur = 18; g.fill(); g.restore(); } else g.fill();
      // feine Kante in derselben Farbe gegen Lücken zwischen Flächen
      if (it.a >= 1) { g.strokeStyle = it.s || css(it.c, 1); g.lineWidth = it.s ? 1.5 : 0.8; g.stroke(); }
    };
    for (const it of this.under) drawPoly(it);
    this.items.sort((a, b) => b.z - a.z);
    for (const it of this.items) {
      if (it.sp) { g.save(); it.draw(g, it.x, it.y, it.k); g.restore(); } else drawPoly(it);
    }
    return this.items.length + this.under.length;
  }
}

// Spielfigur: Sockel in Spielerfarbe + Avatar darüber + Schatten
// squash 0…1 = kurz zusammengestaucht (beim Landen)
export function pawn(s, x, y, z, p, { r = 1, hop = 0, ring = false, t = 0, dim = false, squash = 0 } = {}) {
  s.disc(x, y + 0.02, z, r * 1.05 * (1 - Math.min(0.5, hop * 0.08)), [0, 0, 0], { alpha: 0.3, under: false, bias: 0.6 });
  if (ring) s.disc(x, y + 0.03, z, r * (1.45 + Math.sin(t * 6) * 0.12), '#ffd34d', { alpha: 0.85, bias: 0.5 });
  const yy = y + hop; const sy = 1 - squash * 0.35; const sx = 1 + squash * 0.18;
  s.prism(x, yy, z, r * sx, r * 0.45 * sy, 14, dim ? '#64748b' : p.color, { top: mix(p.color, '#ffffff', 0.35), bias: -1.6 });
  s.prism(x, yy + r * 0.45 * sy, z, r * 0.42 * sx, r * 0.9 * sy, 10, mix(p.color, '#000000', 0.15), { rTop: r * 0.32 * sx, bias: -1.7 });
  s.emoji([x, yy + r * (0.95 + 1.35 * sy), z], p.avatar, r * 1.6 * (1 + squash * 0.1), { bias: -1.8 });
}
