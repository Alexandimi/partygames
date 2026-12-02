// =====================================================================
//  KI IM BROWSER – spricht mit der eigenen Serverfunktion /api/ai
//  (der API-Schlüssel liegt nur auf dem Server bei Vercel).
//  Fällt die KI aus, entscheidet eine einfache Regel – überstimmen geht immer.
// =====================================================================
const normalize = (s) => String(s || '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/^(der|die|das|ein|eine)\s+/, '').replace(/[^a-z0-9]/g, '');

const API = new URL('../api/ai', import.meta.url).href;
let statusCache = null;

async function post(body, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'KI-Fehler ' + r.status);
    return j;
  } finally { clearTimeout(t); }
}

// Ist die KI eingerichtet? → { ready, gemini, groq } oder { ready:false, offline:true }
export async function aiStatus() {
  if (statusCache) return statusCache;
  try {
    const r = await fetch(API, { method: 'GET' });
    statusCache = r.ok ? await r.json() : { ready: false, offline: true };
  } catch (_) { statusCache = { ready: false, offline: true }; }
  return statusCache;
}

// Fragen erzeugen. kind: 'mc' (4 Antworten), 'qa' (freie Antwort), 'silben'
export let lastAI = null; // { ok, text } – letzte Fragen-Anfrage (für die Statuszeile)
export async function aiQuestions(kind, { count = 10, topic = '', difficulty = 'mittel', avoid = [] } = {}) {
  try {
    const j = await post({ task: 'questions', kind, count, topic, difficulty, avoid: avoid.slice(-80) }, 58000);
    const items = (j.items || []).map((x) => ({ ...x, _topic: topicKey(topic), _diff: difficulty }));
    remember(kind, items);
    lastAI = { ok: true, text: `${items.length} Fragen von ${String(j.provider || 'KI').replace(/^\w+:/, '')}` };
    return items;
  } catch (e) {
    lastAI = { ok: false, text: e.name === 'AbortError' ? 'KI hat zu lange gebraucht' : e.message };
    throw e;
  }
}
export const topicKey = (t) => normalize(t || 'allgemeinwissen');

// Antwort bewerten → { correct, reason, by: 'regel' | 'ki' | 'offline' }
export async function aiJudge({ question, correct, answer, alt = [] }) {
  const quick = quickCheck(correct, answer, alt);
  if (quick !== null) return { correct: quick, reason: quick ? 'stimmt überein' : 'keine Antwort', by: 'regel' };
  if (fuzzy(correct, answer) || alt.some((x) => fuzzy(x, answer))) return { correct: true, reason: 'fast gleich geschrieben', by: 'regel' };
  try {
    const j = await post({ task: 'judge', question, correct, answer }, 15000);
    return { correct: !!j.correct, reason: j.reason || '', by: 'ki' };
  } catch (e) {
    // Ohne KI: ähnliche Schreibweise gilt als richtig (Tippfehler), sonst falsch
    const ok = fuzzy(correct, answer) || alt.some((x) => fuzzy(x, answer));
    return { correct: ok, reason: 'KI nicht erreichbar – Schnell-Prüfung', by: 'offline' };
  }
}

// Eindeutige Fälle ohne KI entscheiden (spart Kontingent)
function quickCheck(correct, answer, alt) {
  const a = normalize(answer);
  if (!a) return false;
  const options = [correct, ...alt].map(normalize).filter(Boolean);
  if (options.includes(a)) return true;
  // Zahlen: gleiche Ziffern = richtig
  const num = (s) => (String(s).match(/\d+([.,]\d+)?/) || [''])[0].replace(',', '.');
  if (num(answer) && num(correct) && num(answer) === num(correct)) return true;
  return null; // unklar → KI fragen
}

function lev(a, b) {
  const m = a.length; const n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
function fuzzy(correct, answer) {
  const c = normalize(correct); const a = normalize(answer);
  if (!a || !c) return false;
  if (a.length >= 4 && c.includes(a) && a.length >= c.length / 3) return true; // z. B. "goethe" in "johannwolfgangvongoethe"
  return lev(a, c) <= (c.length >= 8 ? 2 : c.length >= 5 ? 1 : 0);
}

// KI-Fragen im Browser sammeln → wachsender Ersatz-Pool, falls die KI später nicht erreichbar ist
function remember(kind, items) {
  try {
    const k = 'ai_pool_' + kind;
    const old = JSON.parse(localStorage.getItem(k) || '[]');
    const key = (x) => x.q || x.word || x.s || x.w;
    const seen = new Set(old.map(key));
    const merged = [...old, ...items.filter((x) => !seen.has(key(x)))].slice(-600);
    localStorage.setItem(k, JSON.stringify(merged));
  } catch (_) { /* Speicher voll – egal */ }
}
export function rememberedPool(kind) {
  try { return JSON.parse(localStorage.getItem('ai_pool_' + kind) || '[]'); } catch (_) { return []; }
}

// Text für die Statuszeile in den Quiz-Einstellungen
export function aiStatusText(st) {
  if (!st) return '🤖 KI-Status wird geprüft …';
  let t = st.ready ? `🤖 KI bereit (${[st.gemini && 'Gemini', st.groq && 'Groq'].filter(Boolean).join(' + ')})`
    : st.offline ? '⚠️ KI nicht erreichbar (lokal geöffnet? Die KI läuft nur auf Vercel) – es wird der Fragenpool benutzt.'
      : '⚠️ KI nicht eingerichtet: GEMINI_API_KEY in Vercel eintragen (siehe ANLEITUNG). Bis dahin: Fragenpool.';
  if (st.ready && lastAI) t += lastAI.ok ? ` · zuletzt: ✅ ${lastAI.text}` : `<br><span class="bad-text">⚠️ Letzte KI-Anfrage fehlgeschlagen: ${String(lastAI.text).replace(/[<>&]/g, '')}</span>`;
  if (!st.offline) t += ` · <a href="${API}?test=1" target="_blank" rel="noopener">🩺 KI prüfen</a>`;
  return t;
}

// Für Ratespiele: richtig oder fast richtig geschrieben? (ohne KI)
export function closeEnough(correct, answer) {
  const c = normalize(correct); const a = normalize(answer);
  if (!a || !c) return false;
  if (a === c) return true;
  return lev(a, c) <= (c.length >= 8 ? 2 : c.length >= 5 ? 1 : 0);
}
export const isNear = (correct, answer) => { const c = normalize(correct); const a = normalize(answer); return a.length > 2 && lev(a, c) <= (c.length >= 6 ? 3 : 2); };

// Stadt-Land-Fluss: Antworten prüfen lassen → [{i, v}] oder null (dann gilt die Buchstaben-Regel)
export async function aiSLF(letter, items) {
  try {
    const j = await post({ task: 'slf', letter, items }, 25000);
    return j.ok || null;
  } catch (_) { return null; }
}
