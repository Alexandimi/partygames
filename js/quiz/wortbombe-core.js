// =====================================================================
//  WORTBOMBE – gemeinsame Teile (Wörterbuch, Silben, Prüfung, Anzeige)
//  Spielidee wie "BombParty" auf jklm.fun: Die Bombe zeigt eine Silbe
//  (z. B. "ung"). Wer dran ist, tippt schnell ein Wort, das sie enthält
//  ("Wohnung"). Richtig → die Bombe wandert weiter. Wann sie explodiert,
//  weiß niemand. Wer sie dann hält, verliert ein Leben.
//
//  Wörterbuch: data/woerter.txt (~54 000 deutsche Wörter, abgeleitet aus
//  den frei verfügbaren Tesseract-Sprachdaten, Apache-Lizenz 2.0).
//  Zusammengesetzte Wörter ("Haustürschlüssel") erkennt das Spiel selbst.
// =====================================================================
import { esc, chip } from './helpers.js';

export const LETTERS = 'abcdefghijklmnoprstuvwz'.split('');   // ohne q, x, y: alle gesammelt → +1 Leben
let dict = null; let sylls = null; let loading = null;

export const normWord = (w) => String(w || '').toLowerCase().trim().replace(/[^a-zäöüß]/g, '');

export function loadWords() {
  if (dict) return Promise.resolve(true);
  if (loading) return loading;
  loading = fetch(new URL('../../data/woerter.txt', import.meta.url))
    .then((r) => { if (!r.ok) throw new Error('Wörterbuch nicht gefunden (data/woerter.txt hochgeladen?)'); return r.text(); })
    .then((t) => {
      const list = t.split('\n').map((x) => x.trim()).filter(Boolean);
      dict = new Set(list);
      // Wie viele Wörter enthalten welche 2er-/3er-Silbe?
      const cnt = new Map();
      for (const w of list) {
        const seen = new Set();
        for (let n = 2; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) seen.add(w.slice(i, i + n));
        seen.forEach((s) => cnt.set(s, (cnt.get(s) || 0) + 1));
      }
      const all = [...cnt.entries()].filter(([s]) => /^[a-zäöü]+$/.test(s));
      sylls = {
        leicht: all.filter(([, c]) => c >= 900).map(([s]) => s),
        mittel: all.filter(([s, c]) => c >= 280 && c < 2500 && s.length === 3 || (s.length === 2 && c >= 280 && c < 900)).map(([s]) => s),
        schwer: all.filter(([, c]) => c >= 70 && c < 280).map(([s]) => s)
      };
      return true;
    })
    .catch((e) => { loading = null; throw e; });
  return loading;
}

// Schwierigkeit: "steigend" wird mit jeder Runde schwerer
export function pickSyllable(diff, turn, last = '') {
  let lvl = diff;
  if (diff === 'steigend') lvl = turn < 8 ? 'leicht' : turn < 22 ? 'mittel' : (Math.random() < 0.6 ? 'schwer' : 'mittel');
  const list = sylls?.[lvl]?.length ? sylls[lvl] : ['er', 'en', 'ein', 'sch', 'ung', 'and', 'ver', 'ter'];
  let s = list[Math.floor(Math.random() * list.length)];
  for (let k = 0; k < 5 && s === last; k++) s = list[Math.floor(Math.random() * list.length)];
  return s;
}

function known(w) {
  if (dict.has(w)) return true;
  if (w.includes('ss') && dict.has(w.replace(/ss/g, 'ß'))) return true;      // "strasse" = "straße"
  return false;
}
// Zusammengesetzte Wörter: "haus" + "tür" + "schlüssel", auch mit Fugen-s/-n/-en/-es
function compound(w, depth = 0) {
  if (depth > 2) return false;
  for (let k = 3; k <= w.length - 3; k++) {
    const a = w.slice(0, k); const b = w.slice(k);
    const aOk = known(a) || (/(s|n|en|es|er)$/.test(a) && a.length > 4 && (known(a.replace(/(en|es|er)$/, '')) || known(a.slice(0, -1))));
    if (!aOk) continue;
    if ((b.length >= 3 && known(b)) || compound(b, depth + 1)) return true;
  }
  return false;
}
// Prüfen: { ok, why }
export function checkWord(raw, syl, used = []) {
  const w = normWord(raw);
  if (w.length < 3) return { ok: false, w, why: 'zu kurz (mind. 3 Buchstaben)' };
  if (!w.includes(syl)) return { ok: false, w, why: `„${syl.toUpperCase()}“ kommt nicht vor` };
  if ((used || []).includes(w)) return { ok: false, w, why: 'schon benutzt' };
  if (!dict) return { ok: true, w, why: '' };
  if (known(w) || compound(w)) return { ok: true, w, why: '' };
  return { ok: false, w, why: 'nicht im Wörterbuch' };
}

// neue Buchstaben aus einem Wort → (Liste, alle voll?)
export function addLetters(have, w) {
  const set = new Set(have || []);
  for (const ch of w.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 's')) if (LETTERS.includes(ch)) set.add(ch);
  const full = LETTERS.every((l) => set.has(l));
  return { list: full ? [] : LETTERS.filter((l) => set.has(l)), full };
}

// ---------- Anzeige: Spieler im Kreis, Bombe in der Mitte zeigt auf den Spieler, der dran ist ----------
export function circleView({ order, lives, holder, syl, units, letters, me, typed = '', flash = null, boom = null, maxLives = 3 }) {
  const n = order.length; const U = (id) => units.find((u) => u.id === id) || { name: '?', avatar: '❓', color: '#888' };
  const idx = Math.max(0, order.indexOf(holder));
  const ang = (i) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const seats = order.map((id, i) => {
    const a = ang(i); const x = 50 + Math.cos(a) * 38; const y = 47 + Math.sin(a) * 37;
    const u = U(id); const l = lives[id] || 0; const cur = id === holder && !boom;
    const lets = new Set(letters?.[id] || []);
    return `<div class="wb-seat ${cur ? 'cur' : ''} ${l > 0 ? '' : 'out'} ${boom === id ? 'hit' : ''}" style="left:${x}%;top:${y}%;--c:${esc(u.color || '#888')}">
      <div class="wb-av">${esc(u.avatar || '🙂')}</div>
      <div class="wb-name">${esc(u.name)}${id === me ? ' <small>(du)</small>' : ''}</div>
      <div class="wb-lives">${l > 0 ? '❤️'.repeat(Math.min(l, 9)) + '<span class="wb-empty">' + '🤍'.repeat(Math.max(0, maxLives - l)) + '</span>' : '💀'}</div>
      ${cur ? `<div class="wb-typed" id="wb-typed">${esc(typed)}</div>` : ''}
      <div class="wb-letters" title="Buchstaben-Bonus: alle sammeln = +1 Leben">${LETTERS.map((ch) => `<i class="${lets.has(ch) ? 'on' : ''}">${ch}</i>`).join('')}</div>
    </div>`;
  }).join('');
  const deg = (ang(idx) * 180) / Math.PI + 90;
  const bomb = boom ? '<div class="wb-bomb"><span class="wb-boomfx">💥</span></div>'
    : `<div class="wb-arrow" style="transform:translate(-50%,-50%) rotate(${deg}deg)"></div>
       <div class="wb-bomb"><span class="wb-b">💣</span><span class="wb-syl">${esc(String(syl || '').toUpperCase())}</span></div>`;
  const fl = flash ? `<div class="wb-flash ${flash.ok ? 'ok' : 'bad'}">${esc(flash.text)}</div>` : '';
  return `<div class="wb-ring">${bomb}${seats}${fl}</div>`;
}

export const WB_SETTINGS = [
  { key: 'diff', label: 'Silben', type: 'select', default: 'steigend', options: [['steigend', '📈 Werden immer schwerer'], ['leicht', '🙂 Leicht (häufige Silben)'], ['mittel', '😐 Mittel'], ['schwer', '😈 Schwer (seltene Silben)']] },
  { key: 'lives', label: 'Start-Leben', type: 'number', default: 2, min: 1, max: 5 },
  { key: 'maxLives', label: 'Höchstens Leben', type: 'number', default: 3, min: 1, max: 6 },
  { key: 'fuseMin', label: 'Zünder min. (Sek.)', type: 'number', default: 10, min: 4, max: 60 },
  { key: 'fuseMax', label: 'Zünder max. (Sek.)', type: 'number', default: 22, min: 5, max: 90 }
];
export const WB_HELP = 'Die Bombe zeigt eine Silbe. Wer dran ist, tippt schnell ein Wort, das sie enthält, und drückt Enter. Richtig → die Bombe geht weiter. Explodiert sie bei dir, verlierst du ein Leben. Jedes Wort nur einmal! Sammle alle Buchstaben (A–Z ohne Q, X, Y) → +1 Leben.';
export { chip };
