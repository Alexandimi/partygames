// =====================================================================
//  AUTOMATISCHE BILDQUALITÄT FÜR MINISPIELE
//  Kommt ein Gerät nicht hinterher (weniger als ~42 Bilder pro Sekunde),
//  wird die Zeichenfläche etwas kleiner gerechnet. Das sieht man kaum,
//  läuft aber deutlich flüssiger. Die Stufe wird für alle weiteren
//  Spiele gemerkt (bis die Seite neu geladen wird).
// =====================================================================
const LEVELS = [1, 0.8, 0.64];
let level = 0;

export function adaptive(canvas, g, w, h) {
  let n = 0; let slow = 0;
  const apply = () => {
    const q = LEVELS[level];
    const cw = Math.round(w * q); const ch = Math.round(h * q);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  };
  apply();
  return {
    // einmal pro Bild aufrufen (raw = Sekunden seit dem letzten Bild)
    begin(raw) {
      if (raw > 0 && raw < 0.3) {
        n++; if (raw > 0.024) slow++;
        if (n >= 90) {
          if (slow > 45 && level < LEVELS.length - 1) { level++; apply(); }
          n = 0; slow = 0;
        }
      }
      const q = LEVELS[level];
      g.setTransform(q, 0, 0, q, 0, 0);
    },
    get level() { return level; }
  };
}
