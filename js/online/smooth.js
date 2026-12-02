// =====================================================================
//  WEICHE BEWEGUNGEN ONLINE
//  Der Gastgeber schickt ca. 20 Spielstände pro Sekunde. Würde man nur
//  diese zeichnen, sähe es bei den anderen ruckelig aus (20 statt 60
//  Bilder). Deshalb wird zwischen zwei Ständen weich übergeblendet –
//  aber nur bei Positionen (x, y, z) und Winkeln, nie bei Punkten o. Ä.
// =====================================================================
export const POS = new Set(['x', 'y', 'z', 'px', 'py']);
export const ANG = new Set(['a', 'ang', 'angle', 'rot']);
const JUMP = 160;       // größere Sprünge (z. B. Neustart, Teleport) nicht überblenden

function mix(a, b, k, key, extra) {
  if (typeof b === 'number') {
    if (typeof a !== 'number' || key == null) return b;
    if (POS.has(key) || (extra && extra.has(key))) return Math.abs(b - a) > JUMP ? b : a + (b - a) * k;
    if (ANG.has(key)) {
      let d = b - a;
      if (Math.abs(d) > 40) return b;
      d = ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
      return a + d * k;
    }
    return b;
  }
  if (Array.isArray(b)) {
    if (!Array.isArray(a) || !b.length || typeof b[0] !== 'object' || b[0] === null) return b;   // Zahlen-Listen bleiben, wie sie sind
    const out = new Array(b.length);
    for (let i = 0; i < b.length; i++) out[i] = mix(a[i], b[i], k, null, extra);
    return out;
  }
  if (b && typeof b === 'object') {
    if (!a || typeof a !== 'object' || Array.isArray(a)) return b;
    const out = {};
    for (const key in b) out[key] = mix(a[key], b[key], k, key, extra);
    return out;
  }
  return b;
}

export function createSmoother(extraKeys = []) {
  const extra = new Set(extraKeys);
  let from = null; let to = null; let at = 0; let gap = 50; let shown = null; let lastRef = null;
  return {
    // neuer Stand vom Gastgeber
    push(state) {
      if (!state || state === lastRef) return;
      lastRef = state;
      const now = performance.now();
      if (to) gap = Math.min(200, Math.max(30, gap * 0.8 + (now - at) * 0.2));
      from = shown || state; to = state; at = now;
    },
    // Stand, der jetzt gezeichnet werden soll
    get() {
      if (!to) return null;
      const k = Math.min(1, (performance.now() - at) / gap);
      shown = k >= 1 ? to : mix(from, to, k, null, extra);
      return shown;
    }
  };
}
