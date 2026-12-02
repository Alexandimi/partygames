// =====================================================================
//  BILD-ZWISCHENSPEICHER (macht alles flüssiger)
//  Emojis, Schrift mit Schatten und Leuchtpunkte sind für den Browser
//  teuer – besonders unter Windows. Deshalb wird jedes davon EINMAL in
//  ein kleines unsichtbares Bild gemalt und danach nur noch kopiert.
// =====================================================================
const cache = new Map();
export const stats = { made: 0 };
if (typeof window !== 'undefined') window.__spr = stats;
const MAX = 900;
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const TEXT_FONT = '"Segoe UI",system-ui,sans-serif';

const seenTxt = new Set();
function get(key, make) {
  let c = cache.get(key);
  if (c) { cache.delete(key); cache.set(key, c); return c; }     // zuletzt benutzt → nach hinten (wird zuletzt verworfen)
  if (cache.size >= MAX) {                                         // voll: nur die ältesten 15 % wegwerfen, nicht alles
    let k = Math.ceil(MAX * 0.15);
    for (const old of cache.keys()) { cache.delete(old); if (--k <= 0) break; }
  }
  c = make();
  cache.set(key, c);
  stats.made++;
  return c;
}
function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
// eine kleine Fläche nur zum Ausmessen von Text (wird wiederverwendet)
let measure = null;
const mctx = () => (measure || (measure = newCanvas(4, 4).getContext('2d')));

// Größen in Stufen runden, damit nicht für jede Kommazahl ein neues Bild entsteht
const step = (n) => (n <= 24 ? Math.ceil(n) : n <= 64 ? Math.ceil(n / 2) * 2 : n <= 160 ? Math.ceil(n / 4) * 4 : Math.ceil(n / 8) * 8);

// Emoji (oder kurzer Text ohne Rand), Mitte bei x,y
export function drawEmoji(g, ch, x, y, size, { glow = '', baseline = 'middle' } = {}) {
  if (!(size >= 2) || !ch) return;
  if (size > 180) {   // sehr groß (z. B. direkt vor der Kamera): direkt malen statt riesiges Zwischenbild
    g.font = `${size}px ${EMOJI_FONT}`; g.textAlign = 'center'; g.textBaseline = baseline; g.fillStyle = '#000';
    g.fillText(ch, x, y); return;
  }
  const s = step(size);
  const spr = get(`e|${ch}|${s}|${glow}`, () => {
    const pad = Math.ceil(glow ? s * 0.75 : s * 0.2);
    const m = mctx(); m.font = `${s}px ${EMOJI_FONT}`;
    const w = Math.max(s, m.measureText(ch).width);
    const c = newCanvas(w + pad * 2, s * 1.3 + pad * 2); const cg = c.getContext('2d');
    cg.font = `${s}px ${EMOJI_FONT}`; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillStyle = '#000';
    if (glow) { cg.shadowColor = glow; cg.shadowBlur = s * 0.6; }
    cg.fillText(ch, c.width / 2, c.height / 2);
    return c;
  });
  const k = size / s; const w = spr.width * k; const h = spr.height * k;
  const dy = baseline === 'bottom' ? -size * 0.5 : baseline === 'top' ? size * 0.5 : 0;
  g.drawImage(spr, x - w / 2, y - h / 2 + dy, w, h);
}

// Schrift mit dunklem Schatten (ohne teuren Weichzeichner). align: left|center|right
export function drawText(g, txt, x, y, size, color = '#fff', align = 'center', { weight = 900, outline = false } = {}) {
  txt = String(txt);
  if (!(size >= 2) || !txt) return;
  // Texte mit Zahlen (Zeit, Punkte) ändern sich oft: beim ERSTEN Mal direkt malen. Erst wenn derselbe Text
  // wieder gebraucht wird, lohnt sich ein fertiges Bild (so entsteht nicht für jede kurz sichtbare Zahl ein neues).
  const s = step(size);
  const key = `t|${txt}|${s}|${color}|${weight}|${outline}`;
  let direct = size > 180;
  if (!direct && /\d/.test(txt) && !cache.has(key) && !seenTxt.has(key)) { seenTxt.add(key); if (seenTxt.size > 3000) seenTxt.clear(); direct = true; }
  if (direct) {
    g.font = `${weight} ${Math.round(size)}px ${TEXT_FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    if (outline) { g.lineJoin = 'round'; g.lineWidth = size / 5; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(txt, x, y); }
    else { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillText(txt, x, y + Math.max(1, size / 14)); }
    g.fillStyle = color; g.fillText(txt, x, y); return;
  }
  const spr = get(key, () => {
    const font = `${weight} ${s}px ${TEXT_FONT}`;
    const m = mctx(); m.font = font;
    const pad = Math.ceil(s * 0.25);
    const w = m.measureText(txt).width;
    const c = newCanvas(w + pad * 2, s * 1.45 + pad * 2); const cg = c.getContext('2d');
    cg.font = font; cg.textAlign = 'left'; cg.textBaseline = 'middle';
    const ty = c.height / 2;
    if (outline) { cg.lineJoin = 'round'; cg.lineWidth = s / 5; cg.strokeStyle = 'rgba(0,0,0,.6)'; cg.strokeText(txt, pad, ty); }
    else { cg.fillStyle = 'rgba(0,0,0,.5)'; cg.fillText(txt, pad, ty + Math.max(1, s / 14)); }
    cg.fillStyle = color; cg.fillText(txt, pad, ty);
    c.pad = pad; c.tw = w;
    return c;
  });
  const k = size / s; const w = spr.width * k; const h = spr.height * k; const pad = spr.pad * k;
  const left = align === 'left' ? x - pad : align === 'right' ? x - spr.tw * k - pad : x - w / 2;
  g.drawImage(spr, left, y - h / 2, w, h);
}

// leuchtender Kreis
export function drawGlow(g, x, y, r, color, blur = 18) {
  if (!(r > 0)) return;
  const rs = step(r); const bs = Math.round(blur);
  const spr = get(`g|${color}|${rs}|${bs}`, () => {
    const pad = bs * 1.6 + 2; const c = newCanvas((rs + pad) * 2, (rs + pad) * 2); const cg = c.getContext('2d');
    cg.shadowColor = color; cg.shadowBlur = bs; cg.fillStyle = color;
    cg.beginPath(); cg.arc(c.width / 2, c.height / 2, rs, 0, Math.PI * 2); cg.fill();
    return c;
  });
  const k = r / rs; const w = spr.width * k;
  g.drawImage(spr, x - w / 2, y - w / 2, w, w);
}

// Kugel mit Glanz (für 3D-Bälle)
export function drawBall(g, x, y, r, hi, mid, lo) {
  if (!(r >= 0.5)) return;
  const rs = step(r);
  const spr = get(`b|${hi}|${mid}|${lo}|${rs}`, () => {
    const c = newCanvas(rs * 2 + 2, rs * 2 + 2); const cg = c.getContext('2d'); const cx = rs + 1;
    const gr = cg.createRadialGradient(cx - rs * 0.35, cx - rs * 0.4, rs * 0.1, cx, cx, rs);
    gr.addColorStop(0, hi); gr.addColorStop(0.55, mid); gr.addColorStop(1, lo);
    cg.fillStyle = gr; cg.beginPath(); cg.arc(cx, cx, rs, 0, Math.PI * 2); cg.fill();
    return c;
  });
  const k = r / rs; const w = spr.width * k;
  g.drawImage(spr, x - w / 2, y - w / 2, w, w);
}

// beliebiges Bild einmal malen und merken (z. B. Hintergründe, Spielfiguren)
export function cached(key, w, h, paint) {
  return get('c|' + key, () => { const c = newCanvas(w, h); paint(c.getContext('2d'), c); return c; });
}
