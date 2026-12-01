// =====================================================================
//  CHARAKTERE MIT EIGENEM WÜRFEL (wie in Mario Party)
//
//  Jeder darf in seinem Zug wählen: normaler Würfel (1–10) ODER sein
//  Charakter-Würfel. Der normale Würfel ist immer dabei – die Charakter-
//  Würfel sind also Werkzeuge für bestimmte Situationen.
//
//  Ausbalanciert: Jeder Charakterwürfel bringt im Schnitt ungefähr gleich
//  viel wie der normale (≈ 5 Felder, Münzen zählen als ½ Feld).
//  Seiten: Zahl = so viele Felder · 'c5' = +5 Münzen (nicht laufen) ·
//          'c-3' = −3 Münzen (nicht laufen) · 0 = stehen bleiben
// =====================================================================
export const NORMAL_DIE = { id: 'normal', icon: '🎲', name: 'Normaler Würfel', faces: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };

export const CHARS = [
  { id: 'eule', icon: '🦉', name: 'Eule', title: 'Gleichmäßig', faces: [4, 4, 5, 5, 6, 6], tip: 'Immer 4–6 Felder. Sehr gut planbar.' },
  { id: 'hase', icon: '🐇', name: 'Hase', title: 'Alles oder nichts', faces: [1, 1, 1, 9, 10, 11], tip: 'Entweder kaum vorwärts – oder richtig weit.' },
  { id: 'baer', icon: '🐻', name: 'Bär', title: 'Münzsammler', faces: ['c5', 'c5', 'c5', 8, 8, 8], tip: 'Halbe Chance auf +5 Münzen, sonst 8 Felder.' },
  { id: 'loewe', icon: '🦁', name: 'Löwe', title: 'Mutig', faces: ['c-3', 6, 6, 6, 7, 7], tip: 'Meist 6–7 Felder, aber manchmal −3 Münzen.' },
  { id: 'schwein', icon: '🐷', name: 'Schwein', title: 'Sparsam', faces: ['c3', 2, 4, 6, 8, 9], tip: 'Gerade Schritte und ab und zu +3 Münzen.' },
  { id: 'krake', icon: '🐙', name: 'Krake', title: 'Chaos', faces: [0, 0, 3, 7, 10, 12], tip: 'Bis zu 12 Felder – oder gar nichts.' },
  { id: 'fuchs', icon: '🦊', name: 'Fuchs', title: 'Präzise', faces: ['c3', 3, 4, 5, 6, 7], tip: 'Ideal, wenn der Stern 3–7 Felder entfernt ist.' },
  { id: 'frosch', icon: '🐸', name: 'Frosch', title: 'Springer', faces: [2, 2, 2, 8, 8, 8], tip: '2 oder 8 – zwei klare Möglichkeiten.' }
];

export const charById = (id) => CHARS.find((c) => c.id === id) || null;

// Was bedeutet eine Würfelseite?
export function faceInfo(f) {
  if (typeof f === 'string' && f[0] === 'c') return { steps: 0, coins: +f.slice(1) };
  return { steps: +f || 0, coins: 0 };
}
// Beschriftung einer Seite (HTML)
export function faceLabel(f) {
  const { steps, coins } = faceInfo(f);
  if (coins) return `<span class="df-coin">🪙</span><span class="df-c ${coins < 0 ? 'neg' : ''}">${coins > 0 ? '+' : '−'}${Math.abs(coins)}</span>`;
  return String(steps);
}
// kurze Textliste der Seiten, z. B. "4 4 5 5 6 6"
export const facesText = (faces) => faces.map((f) => { const { steps, coins } = faceInfo(f); return coins ? `🪙${coins > 0 ? '+' : '−'}${Math.abs(coins)}` : steps; }).join(' ');

// Durchschnitt (für die Anleitung / Anzeige)
export function average(faces) {
  const v = faces.map(faceInfo);
  return { steps: v.reduce((a, b) => a + b.steps, 0) / v.length, coins: v.reduce((a, b) => a + b.coins, 0) / v.length };
}
