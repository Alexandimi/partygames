// =====================================================================
//  EIGENE FIGUR SOFORT BEWEGEN (Vorhersage) – nur bei Mitspielern,
//  nicht beim Gastgeber (der rechnet das Spiel ja selbst).
//
//  Ohne Vorhersage reagiert die eigene Figur erst, wenn die Taste beim
//  Gastgeber angekommen ist und der neue Spielstand zurückkommt
//  (je nach Internet 0,1–0,3 Sekunden). Das fühlt sich wie "Lag" an.
//
//  Deshalb rechnet dieses Gerät das Spiel zusätzlich selbst weiter
//  (eine "Schatten-Rechnung") und zeigt die EIGENE Figur daraus an.
//  Alle anderen Figuren und der Rest kommen weiter vom Gastgeber –
//  der Gastgeber entscheidet also immer noch, wer gewinnt.
//  Bei jedem neuen Stand vom Gastgeber wird die Schatten-Rechnung neu
//  aufgesetzt; kleine Abweichungen werden unsichtbar weich ausgeglichen.
// =====================================================================
import { W, H } from '../arcade/engine.js';
import { anyHeld, pressCount, onPress, onChange, BUTTONS } from '../input.js';
import { POS, ANG } from './smooth.js';

const STEP = 1 / 60;
const silent = new Proxy({}, { get: () => () => {} });
const wrapAng = (d) => ((((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

export function createPredictor(game, players, meIdx) {
  const key = game.self || 'me';                       // wo die Spielfiguren im Spielstand liegen
  const extra = new Set(game.smoothKeys || []);
  const me = players[meIdx];
  // Zeitpunkt jedes eigenen Tastendrucks (Nr. → Zeit), damit die Schatten-Rechnung ihn im richtigen Moment einsetzt
  const times = Object.fromEntries(BUTTONS.map((b) => [b, new Map()]));
  const offPress = onPress((p, b) => { if (times[b]) times[b].set(pressCount(b), performance.now()); });
  // gehaltene Tasten mit Zeitpunkt merken (die letzten ~2 Sekunden), damit das Nachrechnen genau stimmt
  const mask = () => BUTTONS.reduce((m, b, i) => (anyHeld(b) ? m | (1 << i) : m), 0);
  const hist = [[0, mask()]];
  const offChange = onChange(() => {
    const now = performance.now(); const m = mask();
    if (hist[hist.length - 1][1] !== m) hist.push([now, m]);
    while (hist.length > 2 && hist[1][0] < now - 2000) hist.shift();
  });
  const heldAt = (b, t) => {
    let m = hist[0][1];
    for (let i = hist.length - 1; i >= 0; i--) if (hist[i][0] <= t) { m = hist[i][1]; break; }
    return !!(m & (1 << BUTTONS.indexOf(b)));
  };

  let ghost = null; let fails = 0;
  let used = {};            // wie viele eigene Drücke die Schatten-Rechnung schon verarbeitet hat
  let simNow = 0;           // welchem Zeitpunkt (performance.now) die Schatten-Rechnung gerade entspricht
  let last = 0;
  let lat = 0.15;           // geschätzte Verzögerung: Taste → Gastgeber → zurück (Sekunden)
  let lastQ = null;
  let off = {};             // Rest-Abweichung, die weich abgebaut wird
  const stats = { n: 0, sum: 0, max: 0, big: 0 };   // nur zur Kontrolle: wie groß waren die Korrekturen?

  const api = {
    W, H, online: true, sfx: silent, end() {}, lag: () => 0, report: () => null,
    held: (pl, b) => pl.id === me.id && heldAt(b, simNow),
    pressed: (pl, b) => {
      if (pl.id !== me.id) return false;
      const nxt = (used[b] || 0) + 1;
      if (nxt > pressCount(b)) return false;
      const at = times[b].get(nxt);
      if (at !== undefined && at > simNow) return false;
      used[b] = nxt;
      return true;
    }
  };
  const self = () => { const a = ghost?.s?.[key]; return Array.isArray(a) && a[meIdx] && typeof a[meIdx] === 'object' ? a[meIdx] : null; };
  const step = (dt) => { simNow += dt * 1000; ghost.update(dt); };

  return {
    // neuer Spielstand vom Gastgeber angekommen
    sync(S) {
      if (fails > 2 || !S || !Array.isArray(S[key])) return;
      const now = performance.now();
      // Verzögerung messen: Der Gastgeber schickt die Zeitmarke meiner letzten Eingabe zurück
      const q = S._q?.[me.id];
      if (typeof q === 'number' && q !== lastQ) {
        lastQ = q;
        const r = (now - q) / 1000;
        if (r > 0 && r < 1.5) lat = lat * 0.7 + Math.min(0.45, r) * 0.3;
      }
      const prev = self() ? { ...self() } : null;
      try {
        if (!ghost) ghost = game.create(players, api);
        ghost.s = clone(S);
        const c = S._c?.[me.id];
        BUTTONS.forEach((b, i) => { used[b] = Array.isArray(c) && typeof c[i] === 'number' ? c[i] : pressCount(b); });
        // vom (alten) Stand des Gastgebers bis "jetzt" nachrechnen – mit meinen eigenen Tasten
        simNow = now - lat * 1000;
        const n = Math.min(30, Math.round(lat / STEP));
        for (let i = 0; i < n; i++) step(STEP);
        simNow = now; last = now;
      } catch (e) {
        fails++; ghost = null; off = {};
        console.warn('Vorhersage abgeschaltet (Fehler in der Schatten-Rechnung)', e);
        return;
      }
      // Sprung zwischen alter und neuer Vorhersage nicht sichtbar machen, sondern weich abbauen
      const now2 = self();
      if (!prev || !now2) { off = {}; return; }
      const nOff = {};
      for (const k in now2) {
        const a = prev[k]; const b = now2[k];
        if (typeof a !== 'number' || typeof b !== 'number') continue;
        const isAng = ANG.has(k);
        if (!isAng && !POS.has(k) && !extra.has(k)) continue;
        let d = a + (off[k] || 0) - b;
        if (isAng) d = wrapAng(d);
        if (Math.abs(d) < (isAng ? 1.2 : 120)) nOff[k] = d;   // große Sprünge (Neustart, Teleport) sofort übernehmen
      }
      off = nOff;
      const m = Math.hypot(nOff.x || 0, nOff.y || 0, nOff.z || 0);
      stats.n++; stats.sum += m; stats.max = Math.max(stats.max, m); stats.big += m > 8 ? 1 : 0;
    },
    // jedes Bild: Schatten-Rechnung bis "jetzt" weiterführen
    tick() {
      if (!ghost) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      if (dt <= 0) return;
      try { simNow = now - dt * 1000; step(dt); simNow = now; } catch (e) { fails++; ghost = null; off = {}; return; }
      const k = Math.exp(-dt / 0.12);
      for (const p in off) off[p] *= k;
    },
    // Stand zum Zeichnen: alles vom Gastgeber, nur die eigene Figur aus der Vorhersage
    apply(base) {
      const e0 = self();
      if (!e0 || !base || !Array.isArray(base[key]) || !base[key][meIdx]) return base;
      const e = { ...e0 };
      for (const p in off) if (typeof e[p] === 'number') e[p] += off[p];
      const arr = base[key].slice(); arr[meIdx] = e;
      return { ...base, [key]: arr };
    },
    get lat() { return lat; },
    get stats() { return { ...stats, avg: stats.n ? stats.sum / stats.n : 0, lat }; },
    destroy() { offPress(); offChange(); ghost = null; }
  };
}
