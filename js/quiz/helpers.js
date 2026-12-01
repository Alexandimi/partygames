// =====================================================================
//  GEMEINSAME HELFER FÜR DIE QUIZ-SPIELE
// =====================================================================
import { esc, chip, toast } from '../ui.js';
import { aiQuestions, rememberedPool, topicKey } from '../ai.js';
import { CONTROLS } from '../config.js';
export { esc, chip };

export const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
export const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (n, min, max) => Math.max(min, Math.min(max, Number.isFinite(+n) ? +n : min));
export const money = (n) => (n || 0).toLocaleString('de-DE') + ' €';

// Antworten vergleichbar machen: "Göthe!" → "goethe"
export const normalize = (s) => String(s || '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');

// Fragenpool aus /data/NAME.json laden
const cache = {};
export function loadPool(name) {
  if (!cache[name]) {
    cache[name] = fetch(new URL(`../../data/${name}.json`, import.meta.url)).then((r) => {
      if (!r.ok) throw new Error('Fragenpool ' + name + ' nicht gefunden');
      return r.json();
    });
  }
  return cache[name];
}

// n Einträge ziehen, die zuletzt noch nicht dran waren (merkt sich das im Browser)
export function pickFresh(poolName, items, n, keyFn = (x) => x.q || x.word) {
  const k = 'used_' + poolName;
  let used;
  try { used = new Set(JSON.parse(localStorage.getItem(k) || '[]')); } catch (_) { used = new Set(); }
  let fresh = items.filter((x) => !used.has(keyFn(x)));
  if (fresh.length < n) { used = new Set(); fresh = items; }
  const chosen = shuffle(fresh).slice(0, n);
  chosen.forEach((x) => used.add(keyFn(x)));
  try { localStorage.setItem(k, JSON.stringify([...used])); } catch (_) { /* egal */ }
  return chosen;
}

// Eigene Fragen aus Textfeld. Trenner " | " (alte Listen mit " - " gehen auch)
export function parseLines(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    if (l.includes('|')) return l.split('|').map((p) => p.trim()).filter(Boolean);
    const m = l.match(/^(.*?)\s+[-–]\s+(.*)$/);
    return m ? [m[1].trim(), m[2].trim()] : [l];
  });
}

// =====================================================================
//  FRAGEN BESCHAFFEN: eigene Fragen → KI → Fragenpool (Ersatz)
// =====================================================================
// Diese Felder bekommen alle Quiz-Spiele in den Einstellungen
export const AI_FIELDS = [
  { key: 'source', label: 'Fragen', type: 'select', default: 'ai', options: [['ai', '🤖 KI erzeugt neue Fragen'], ['pool', '📚 Fragenpool (ohne KI)']] },
  { key: 'topic', label: 'Thema (für die KI)', type: 'text', default: 'Allgemeinwissen', placeholder: 'z. B. Fußball, Musik der 2000er, Geografie' },
  { key: 'difficulty', label: 'Schwierigkeit', type: 'select', default: 'mittel', options: [['leicht', 'Leicht'], ['mittel', 'Mittel'], ['schwer', 'Schwer']] }
];
export const ANSWER_FIELD = { key: 'answerMode', label: 'Antworten', type: 'select', default: 'ki',
  options: [['ki', '⌨️🎤 Tippen oder sprechen – KI bewertet'], ['oral', '🗣️ Laut sagen – Moderator bewertet']] };

// Ladeanzeige (wird z. B. beim Start angezeigt, während die KI arbeitet)
let busyFn = () => {};
export const setBusyHandler = (fn) => { busyFn = fn; };

async function fromAI(kind, s, n) {
  if (s.source !== 'ai' || n <= 0) return [];
  // schon gestellte Fragen zum gleichen Thema mitschicken → keine Wiederholungen
  const tk = topicKey(s.topic);
  const mem = rememberedPool(kind);
  const avoid = [...mem.filter((x) => x._topic === tk), ...mem.filter((x) => x._topic !== tk).slice(-10)].slice(-80).map((x) => String(ikey(x)).slice(0, 70));
  busyFn(`🤖 KI erstellt ${n} Fragen zum Thema „${s.topic || 'Allgemeinwissen'}“ (${s.difficulty || 'mittel'}) …`);
  try {
    const out = await aiQuestions(kind, { count: Math.min(40, n), topic: s.topic, difficulty: s.difficulty, avoid });
    if (out.length) toast(`🤖 ${out.length} neue KI-Fragen zum Thema „${s.topic || 'Allgemeinwissen'}“`);
    return out;
  } catch (e) {
    toast('⚠️ KI-Fragen gerade nicht möglich – nehme den Fragenpool. Grund: ' + e.message, 9000);
    return [];
  } finally { busyFn(''); }
}
// Fragenpool = mitgelieferte Datei + früher erzeugte KI-Fragen.
// Gab es zum gleichen Thema schon genug KI-Fragen, werden die bevorzugt.
async function pool(kind, file, s, need = 10) {
  const key = ikey;
  const mem = rememberedPool(kind);
  const tk = topicKey(s && s.topic);
  if (s && s.source === 'ai' && tk !== 'allgemeinwissen') {
    const same = mem.filter((x) => x._topic === tk);
    if (same.length >= need) return same;
  }
  const base = (await loadPool(file)).map((x) => (typeof x === 'string' ? { q: x } : x));
  const seen = new Set(base.map(key));
  return [...base, ...mem.filter((x) => !seen.has(key(x)))];
}

// Zahl aus Eingabe lesen: "2.962", "2962", "3,5", "1 000" → Zahl (oder NaN)
export function parseNum(t) {
  let x = String(t || '').trim().replace(/\s/g, '');
  if (!x) return NaN;
  if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, '');
  return parseFloat(x);
}
export const fmtNum = (n) => (Number.isFinite(n) ? n.toLocaleString('de-DE', { maximumFractionDigits: 2 }) : '–');

// Schlüssel eines Eintrags (Frage, Wort, Aussage oder Begriff)
export const ikey = (x) => x.q || x.word || x.s || x.w || '';

// Allgemein: eigene Einträge → KI → Fragenpool
async function getGeneric(kind, file, s, n, own) {
  if (own.length) return shuffle(own).slice(0, Math.max(n, own.length));
  const ai = await fromAI(kind, s, n);
  if (ai.length >= n) return ai.slice(0, n);
  const p = await pool(kind, file, s, n - ai.length);
  const used = new Set(ai.map(ikey));
  return [...ai, ...pickFresh(file, p.filter((x) => !used.has(ikey(x))), n - ai.length, ikey)];
}
// Schätzfragen: [{q, a (Zahl), u}]  –  eigene: "Frage | Zahl | Einheit"
export const getEst = (s, n) => getGeneric('est', 'schaetzen', s, n,
  parseLines(s.custom).filter((p) => p.length >= 2 && Number.isFinite(parseFloat(p[1].replace(',', '.')))).map((p) => ({ q: p[0], a: parseFloat(p[1].replace(',', '.')), u: p[2] || '' })));
// Wahr oder falsch: [{s, t, x}]  –  eigene: "Aussage | wahr/falsch | Erklärung"
export const getTF = (s, n) => getGeneric('tf', 'wahrfalsch', s, n,
  parseLines(s.custom).filter((p) => p.length >= 2 && /^(w|f|wahr|falsch|ja|nein|true|false)$/i.test(p[1])).map((p) => ({ s: p[0], t: /^(w|wahr|ja|true)$/i.test(p[1]), x: p[2] || '' })));
// Wer würde eher …?: [{q}]  –  eigene: eine Frage pro Zeile
export const getEher = (s, n) => getGeneric('eher', 'eher', s, n,
  String(s.custom || '').split('\n').map((l) => l.trim()).filter(Boolean).map((q) => ({ q: /^wer /i.test(q) ? q : 'Wer würde eher ' + q.replace(/^\.+\s*/, '') + (q.endsWith('?') ? '' : '?') })));
// Begriffe (Montagsmaler, Spion): [{w, c}]  –  eigene: "Begriff | Kategorie"
export const getBegriffe = (s, n) => getGeneric('begriffe', 'begriffe', s, n,
  parseLines(s.custom).map((p) => ({ w: p[0], c: p[1] || 'Begriff' })).filter((x) => x.w));

// Gerät weitergeben (lokal, für geheime Eingaben): Hinweis-Bildschirm
export const passScreen = (u, what, act = 'ready') => `<div class="stage-center pass-screen">
  <div class="huge">📱</div><h2>Gib das Gerät an</h2><div class="pass-name">${chip(u)}</div>
  <p class="muted">Alle anderen bitte wegschauen 🙈 – ${esc(what)}</p>
  <button class="btn btn-primary big-btn" data-act="${act}">Ich bin ${esc(u.name)} – los!</button></div>`;

// Platzierungs-Punkte nach Abstand (Schätzen): bester 3, zweiter 2, dritter 1
export function rankPoints(list, pts = [3, 2, 1]) {
  const out = {}; let place = 0; let last = null;
  list.forEach((x, i) => { if (x.v !== last) { place = i; last = x.v; } out[x.id] = pts[place] ?? 0; });
  return out;
}

// Millionär: [{q, a, w:[3], level}]
export async function getMC(s, n) {
  const own = parseLines(s.custom).filter((p) => p.length >= 5).map((p, i, arr) => ({ q: p[0], a: p[1], w: p.slice(2, 5), level: 1 + Math.floor((i * 3) / arr.length) }));
  if (own.length) return own;
  const ai = await fromAI('mc', s, n);
  if (ai.length >= n) return ai;
  const p = await pool('mc', 'millionaer', s, n - ai.length);
  const used = new Set(ai.map((x) => x.q));
  let rest = p.filter((x) => !used.has(x.q));
  // Schwierigkeit im Pool: leicht = Stufe 1–2, schwer = Stufe 2–3 (Stufen werden dafür verschoben)
  const shift = s.difficulty === 'leicht' ? -1 : s.difficulty === 'schwer' ? 1 : 0;
  if (shift) {
    const keep = rest.filter((x) => (shift < 0 ? (x.level || 2) <= 2 : (x.level || 2) >= 2));
    if (keep.length >= n - ai.length) rest = keep.map((x) => ({ ...x, level: Math.max(1, Math.min(3, (x.level || 2) - shift)) }));
  }
  return [...ai, ...pickFresh('millionaer', rest, n - ai.length)];
}
// Aus einer Fragenliste n Stück mit steigender Schwierigkeit ziehen (entfernt sie aus der Liste)
export function takeLadder(list, n) {
  const n1 = Math.ceil(n / 3); const n2 = Math.ceil((n - n1) / 2); const n3 = n - n1 - n2;
  const out = [];
  for (const [lvl, cnt] of [[1, n1], [2, n2], [3, n3]]) {
    for (let k = 0; k < cnt; k++) {
      let i = list.findIndex((x) => (x.level || 2) === lvl);
      if (i < 0) i = list.findIndex((x) => Math.abs((x.level || 2) - lvl) === 1);
      if (i < 0) i = 0;
      if (list[i]) out.push(list.splice(i, 1)[0]);
    }
  }
  return out;
}

// Freie Fragen (Kartoffel, Wer ist schlauer): [{q, a, alt?}]
export async function getQA(s, n = 30) {
  const own = parseLines(s.custom).filter((p) => p.length >= 2).map((p) => ({ q: p[0], a: p[1], alt: p.slice(2) }));
  if (own.length) return shuffle(own);
  const ai = await fromAI('qa', s, n);
  const p = await pool('qa', 'wissen', s, Math.max(10, n - ai.length));
  const used = new Set(ai.map((x) => x.q));
  return [...ai, ...pickFresh('wissen', p.filter((x) => !used.has(x.q)), Math.max(10, n - ai.length))];
}

// Silben-Wörter: [{word, syl, hint}]
export async function getWords(s, n) {
  const own = parseLines(s.custom).map((p) => ({ syl: p[0].split('-').map((x) => x.trim()).filter(Boolean), hint: p[1] || '' }))
    .filter((w) => w.syl.length >= 2).map((w) => ({ ...w, word: w.syl.join('') }));
  if (own.length) return shuffle(own).slice(0, n);
  const ai = await fromAI('silben', s, n);
  if (ai.length >= n) return ai.slice(0, n);
  const p = await pool('silben', 'silben', s, n - ai.length);
  const used = new Set(ai.map((x) => x.word.toLowerCase()));
  return [...ai, ...pickFresh('silben', p.filter((x) => !used.has(x.word.toLowerCase())), n - ai.length)];
}

// Eingabefeld + Mikrofon für Antworten. attr = 'data-act' (lokal) oder 'data-qa' (online)
export function answerBox(attr, { placeholder = 'Antwort eingeben …', busy = false } = {}) {
  if (busy) return '<div class="answer-box"><div class="banner">🤖 Antwort wird geprüft …</div></div>';
  const enter = attr === 'data-act' ? 'data-enter="submitAnswer"' : 'data-enter-qa="submitAnswer"';
  return `<div class="answer-box">
    <input id="ans-input" data-keep="ans" type="text" maxlength="100" autocomplete="off" placeholder="${esc(placeholder)}" ${enter}>
    <button class="btn btn-ghost mic-btn" ${attr}="mic" title="Sprechen">🎤</button>
    <button class="btn btn-ok" ${attr}="submitAnswer">Antworten ✅</button></div>`;
}
export const readAnswer = () => { const el = document.getElementById('ans-input'); const v = el ? el.value.trim() : ''; if (el) el.value = ''; return v; };

// Kreise für beantwortete Fragen (grün = richtig, rot = falsch, grau = offen)
export function dots(answers, max, unitId, clickable = true) {
  const list = answers || [];
  let html = '<span class="dots">';
  for (let i = 0; i < Math.max(max, list.length); i++) {
    const a = list[i];
    const cls = !a ? '' : a.ok ? 'ok' : 'bad';
    html += a && clickable
      ? `<button class="dot ${cls}" data-act="detail" data-unit="${esc(unitId)}" data-i="${i}" title="Details"></button>`
      : `<span class="dot ${cls}"></span>`;
  }
  return html + '</span>';
}

export const findUnit = (units, id) => (units || []).find((u) => u.id === id) || null;

// Welche Tastatur-Steuerung gehört zu einer Einheit? (erstes Mitglied mit Tasten)
export function unitCtl(unit, players) {
  const p = players.find((x) => unit.members.includes(x.id) && x.ctl >= 0);
  return p ? p.ctl : -1;
}
export const actionKeyName = (ctl) => (ctl >= 0 ? ['Leertaste', 'Enter', 'O', 'R'][ctl] : '');
export { CONTROLS };
