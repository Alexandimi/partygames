// =====================================================================
//  ZEICHENFLÄCHE (für Montagsmaler, lokal und online)
//  Ein Strich wird als kurzer Text gespeichert: "farbe|breite|x,y;x,y;…"
//  (Koordinaten 0–999, damit es auf jedem Bildschirm gleich aussieht).
// =====================================================================
export const DW = 800; export const DH = 500;
export const COLORS = ['#111827', '#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#92400e', '#ffffff'];
export const SIZES = [4, 9, 18];

export function encode(st) { return `${st.c}|${st.w}|${st.p.map(([x, y]) => x + ',' + y).join(';')}`; }
export function decode(str) {
  const [c, w, pts] = String(str || '').split('|');
  return { c, w: +w || 4, p: (pts || '').split(';').filter(Boolean).map((xy) => xy.split(',').map(Number)) };
}

export class DrawPad {
  constructor() {
    this.c = document.createElement('canvas');
    this.c.width = DW; this.c.height = DH; this.c.className = 'draw-canvas';
    this.g = this.c.getContext('2d');
    this.color = COLORS[0]; this.size = SIZES[1];
    this.enabled = false; this.cur = null; this.local = {}; this.order = [];
    this.onStroke = null; this.lastFlush = 0; this.strokes = {};
    const pos = (e) => {
      const r = this.c.getBoundingClientRect();
      return [Math.round(Math.max(0, Math.min(999, ((e.clientX - r.left) / r.width) * 999))), Math.round(Math.max(0, Math.min(999, ((e.clientY - r.top) / r.height) * 999)))];
    };
    this.c.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      try { this.c.setPointerCapture(e.pointerId); } catch (_) { /* egal */ }
      const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
      this.cur = { id, c: this.color, w: this.size, p: [pos(e)] };
      this.local[id] = encode(this.cur); this.order.push(id);
      this.render(); this.flush(true);
    });
    this.c.addEventListener('pointermove', (e) => {
      if (!this.cur) return;
      e.preventDefault();
      const p = pos(e); const l = this.cur.p[this.cur.p.length - 1];
      if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 4) return;
      this.cur.p.push(p);
      this.local[this.cur.id] = encode(this.cur);
      this.drawStroke(this.cur, this.cur.p.length - 2);
      if (Date.now() - this.lastFlush > 140) this.flush();
    });
    const up = () => { if (this.cur) { this.flush(true); this.cur = null; } };
    this.c.addEventListener('pointerup', up);
    this.c.addEventListener('pointercancel', up);
    this.c.addEventListener('lostpointercapture', up);
  }
  flush(force) {
    if (!this.cur || !this.onStroke) return;
    if (!force && Date.now() - this.lastFlush < 140) return;
    this.lastFlush = Date.now();
    this.onStroke(this.cur.id, encode(this.cur));
  }
  mount(host) { if (host && this.c.parentNode !== host) host.appendChild(this.c); }
  // strokes: { id: "text" } aus der Datenbank (oder lokal)
  render(strokes) {
    if (strokes) this.strokes = strokes;
    const all = { ...this.strokes, ...this.local };
    const g = this.g;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, DW, DH);
    Object.keys(all).sort().forEach((id) => { if (all[id]) this.drawStroke(decode(all[id])); });
  }
  drawStroke(st, from = 0) {
    const g = this.g; const sx = DW / 999; const sy = DH / 999;
    g.strokeStyle = st.c; g.fillStyle = st.c; g.lineWidth = st.w; g.lineCap = 'round'; g.lineJoin = 'round';
    if (st.p.length === 1) { g.beginPath(); g.arc(st.p[0][0] * sx, st.p[0][1] * sy, st.w / 2, 0, Math.PI * 2); g.fill(); return; }
    g.beginPath();
    g.moveTo(st.p[Math.max(0, from)][0] * sx, st.p[Math.max(0, from)][1] * sy);
    for (let i = Math.max(1, from + 1); i < st.p.length; i++) g.lineTo(st.p[i][0] * sx, st.p[i][1] * sy);
    g.stroke();
  }
  // eigene Striche vergessen (z. B. neue Runde)
  reset() { this.local = {}; this.order = []; this.cur = null; this.strokes = {}; this.render({}); }
  undoId() { const id = this.order.pop(); if (id) delete this.local[id]; return id; }
}

// Werkzeugleiste (attr = 'data-act' lokal, 'data-qa' online)
export function toolbar(attr, pad) {
  return `<div class="draw-tools">
    ${COLORS.map((c) => `<button class="swatch ${pad.color === c ? 'on' : ''}" style="--sw:${c}" ${attr}="dcolor" data-c="${c}" title="${c === '#ffffff' ? 'Radierer' : 'Farbe'}">${c === '#ffffff' ? '🧽' : ''}</button>`).join('')}
    <span class="tool-sep"></span>
    ${SIZES.map((s) => `<button class="size-btn ${pad.size === s ? 'on' : ''}" ${attr}="dsize" data-s="${s}"><i style="width:${s + 2}px;height:${s + 2}px"></i></button>`).join('')}
    <span class="tool-sep"></span>
    <button class="btn btn-small" ${attr}="dundo">↩︎ Zurück</button>
    <button class="btn btn-small btn-bad" ${attr}="dclear">🗑 Löschen</button></div>`;
}

// Begriff als Lücken anzeigen, mit level aufgedeckten Buchstaben
export function maskWord(word, level) {
  const chars = [...word];
  const idx = chars.map((ch, i) => i).filter((i) => /[A-Za-zÄÖÜäöüß]/.test(chars[i]));
  let h = 0; for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const order = idx.map((i) => ({ i, k: ((i + 1) * 2654435761 + h) >>> 0 })).sort((a, b) => a.k - b.k).map((x) => x.i);
  const show = new Set(order.slice(0, Math.floor(idx.length * [0, 0.25, 0.45][level || 0])));
  return chars.map((ch, i) => (ch === ' ' ? '  ' : !/[A-Za-zÄÖÜäöüß]/.test(ch) || show.has(i) ? ch.toUpperCase() : '_')).join(' ');
}
