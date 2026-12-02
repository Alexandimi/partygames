// =====================================================================
//  KI-SERVERFUNKTION  (läuft bei Vercel unter  /api/ai)
//
//  Warum auf dem Server? Damit dein API-Schlüssel NICHT im Browser steht.
//  Die Schlüssel kommen aus den Vercel-Umgebungsvariablen:
//     GEMINI_API_KEY   (Google AI Studio, kostenlos)   ← Hauptanbieter
//     GROQ_API_KEY     (console.groq.com, kostenlos)    ← Ausweich, optional
//  Optional:  GEMINI_MODEL / GROQ_MODEL  (fester Modellname, sonst automatisch)
//
//  Aufgaben:
//   POST { task: 'questions', kind: 'mc'|'qa'|'silben', count, topic, difficulty, avoid: [...] }
//   POST { task: 'judge', question, correct, answer }
//   GET  → Status (ist ein Schlüssel eingerichtet?)
// =====================================================================

// Schlüssel aus Vercel lesen – robust gegen Leerzeichen, Zeilenumbrüche, Anführungszeichen
// und vertauschte Felder (Gemini-Schlüssel beginnen mit "AIza", Groq-Schlüssel mit "gsk_").
function keys() {
  const tidy = (v) => String(v || '').trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, '');
  const a = tidy(process.env.GEMINI_API_KEY); const b = tidy(process.env.GROQ_API_KEY);
  let gemini = ''; let groq = ''; const notes = [];
  for (const [k, field] of [[a, 'GEMINI_API_KEY'], [b, 'GROQ_API_KEY']]) {
    if (!k) continue;
    if (/^gsk_/.test(k)) { groq = groq || k; if (field !== 'GROQ_API_KEY') notes.push('Im Feld GEMINI_API_KEY steht ein Groq-Schlüssel (gsk_…) – wird trotzdem richtig benutzt.'); }
    else if (/^AIza/.test(k)) { gemini = gemini || k; if (field !== 'GEMINI_API_KEY') notes.push('Im Feld GROQ_API_KEY steht ein Gemini-Schlüssel (AIza…) – wird trotzdem richtig benutzt.'); }
    else if (field === 'GEMINI_API_KEY') { gemini = gemini || k; notes.push('Der GEMINI_API_KEY beginnt nicht mit "AIza" – wahrscheinlich falsch kopiert.'); }
    else { groq = groq || k; notes.push('Der GROQ_API_KEY beginnt nicht mit "gsk_" – wahrscheinlich falsch kopiert.'); }
  }
  return { gemini, groq, notes };
}

let geminiModels = null; // gemerkte Modell-Liste (bleibt erhalten, solange die Funktion "warm" ist)
let groqModels = null;
const hits = new Map();   // einfache Bremse gegen Missbrauch: Anfragen pro IP und Minute

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const K = keys();
    const status = { ready: !!(K.gemini || K.groq), gemini: !!K.gemini, groq: !!K.groq };
    // Diagnose: /api/ai?test=1 → prüft JEDEN Schlüssel einzeln mit einer echten Mini-Anfrage
    if (/[?&]test=1/.test(req.url || '')) {
      const report = await diagnose(K);
      if (/[?&]json=1/.test(req.url || '') || !/text\/html/.test(req.headers.accept || '')) return res.status(200).json({ ...status, ...report });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(diagnosePage(status, report));
    }
    return res.status(200).json(status);
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Nur POST erlaubt' });

  // Nur Anfragen von der eigenen Website erlauben
  const origin = req.headers.origin || req.headers.referer || '';
  try {
    if (origin && new URL(origin).host !== req.headers.host) return res.status(403).json({ error: 'Anfrage von fremder Seite' });
  } catch (_) { return res.status(403).json({ error: 'Ungültige Herkunft' }); }

  // max. 40 Anfragen pro Minute und IP
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unbekannt';
  const minute = Math.floor(Date.now() / 60000);
  const key = ip + ':' + minute;
  hits.set(key, (hits.get(key) || 0) + 1);
  if (hits.size > 5000) hits.clear();
  if (hits.get(key) > 40) return res.status(429).json({ error: 'Zu viele Anfragen – kurz warten' });

  if (!keys().gemini && !keys().groq) {
    return res.status(503).json({ error: 'Kein KI-Schlüssel eingerichtet (GEMINI_API_KEY in Vercel fehlt)' });
  }

  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body || '{}'); } catch (_) { body = {}; }
  body = body || {};
  if (JSON.stringify(body).length > 20000) return res.status(413).json({ error: 'Anfrage zu groß' });

  try {
    if (body.task === 'questions') return res.status(200).json(await makeQuestions(body));
    if (body.task === 'judge') return res.status(200).json(await judge(body));
    if (body.task === 'slf') return res.status(200).json(await judgeSLF(body));
    return res.status(400).json({ error: 'Unbekannte Aufgabe' });
  } catch (e) {
    return res.status(502).json({ error: String(e && e.message ? e.message : e) });
  }
};

// ---------------------------------------------------------------------
//  Fragen erzeugen
// ---------------------------------------------------------------------
const DIFF = {
  leicht: `LEICHT: Fragen, die fast jeder kennt (auch 12-Jährige). Sehr bekannte Fakten, berühmteste Namen, Grundbegriffe.
Beispiel-Niveau (Thema Länder): "Welche Hauptstadt hat Frankreich?"`,
  mittel: `MITTEL: Gutes Allgemeinwissen – etwa die Hälfte einer Gruppe Erwachsener weiß es. Nicht nur die allerbekanntesten Fakten.
Beispiel-Niveau (Thema Länder): "Welches Land hat die Hauptstadt Canberra?"`,
  schwer: `SCHWER: Wissen für echte Kenner und Quiz-Profis – höchstens 1 von 5 Leuten weiß es. Detailfragen, genaue Jahreszahlen,
weniger bekannte Personen, Fachbegriffe, Hintergründe. Auf KEINEN Fall leichte Standardfragen, die jeder kennt!
Beispiel-Niveau (Thema Länder): "Welches Land hat die meisten Zeitzonen (inkl. Überseegebiete)?" (Frankreich)`
};
// Blickwinkel sorgen für Abwechslung (pro Anfrage zufällig gemischt)
const ANGLES = ['Geschichte & Ursprünge', 'berühmte Personen', 'Zahlen & Maße (zeitlos)', 'Begriffe & Fachwörter', 'kuriose Fakten',
  'Orte & Herkunft', 'Technik & Funktionsweise', 'Kultur, Filme & Medien', 'Rekorde aus der Vergangenheit', 'Unterschiede & Vergleiche',
  'Erfindungen & Entdeckungen', 'Namen & Bezeichnungen', 'Sprache & Wortherkunft', 'Regeln & Abläufe', 'Symbole & Erkennungszeichen'];
const clean = (s, max = 160) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function makeQuestions(b) {
  const kind = ['mc', 'qa', 'silben', 'est', 'tf', 'eher', 'begriffe'].includes(b.kind) ? b.kind : 'qa';
  const count = Math.max(1, Math.min(40, parseInt(b.count, 10) || 10));
  const topic = clean(b.topic, 80) || 'Allgemeinwissen';
  const difficulty = DIFF[b.difficulty] ? b.difficulty : 'mittel';
  const avoid = (Array.isArray(b.avoid) ? b.avoid : []).slice(-80).map((x) => clean(x, 70)).filter(Boolean);

  // große Aufträge in Pakete à max. 15 teilen und gleichzeitig anfragen (viel schneller)
  const parts = Math.ceil(count / 15);
  const chunks = Array.from({ length: parts }, (_, i) => Math.floor(count / parts) + (i < count % parts ? 1 : 0));
  const angles = shuffle([...ANGLES]);
  const results = await Promise.allSettled(chunks.map((n, i) => askChunk(kind, n, topic, difficulty, avoid,
    angles.slice(i * 3, i * 3 + 3), i, chunks.length, count)));

  const seen = new Set(avoid.map((x) => x.toLowerCase()));
  const items = []; let provider = ''; const errors = [];
  results.forEach((r, ci) => {
    if (r.status !== 'fulfilled') { errors.push(r.reason && r.reason.message); return; }
    provider = provider || r.value.provider;
    for (const it of r.value.items) {
      const v = validate(kind, it, ci, chunks.length);
      if (!v) continue;
      const k = String(v.q || v.word || v.s || v.w).toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k); items.push(v);
    }
  });
  if (!items.length) throw new Error(errors[0] || 'KI hat keine brauchbaren Fragen geliefert');
  return { items: items.slice(0, count), provider };
}

async function askChunk(kind, n, topic, difficulty, avoid, angles, part, parts, total) {
  const general = /^(allgemein|allgemeinwissen|gemischt|alles|quer ?beet)/i.test(topic);
  const topicRule = general
    ? `Thema: bunt gemischtes Allgemeinwissen aus möglichst vielen verschiedenen Bereichen.`
    : `Thema: "${topic}". JEDE einzelne Frage MUSS eindeutig zum Thema "${topic}" gehören. Keine allgemeinen Fragen, die nichts mit "${topic}" zu tun haben!`;
  const rules = `${topicRule}
Schwierigkeit: ${DIFF[difficulty]}
Für Abwechslung: Schwerpunkte dieses Pakets (innerhalb des Themas): ${angles.join(', ')}. Vermeide die naheliegendsten Standardfragen,
sei originell und überraschend. (Zufallscode ${Math.floor(Math.random() * 1e6)} – nutze ihn, um ungewöhnliche Fragen auszuwählen.)
Regeln:
- Alles auf Deutsch. Fakten müssen absolut korrekt und eindeutig sein – lieber eine andere Frage nehmen, wenn du unsicher bist.
- Keine Fragen, deren Antwort sich mit der Zeit ändert (keine "aktuell", "derzeit", aktuellen Rekorde, Preise, Amtsinhaber).
- Keine Frage doppelt, keine zwei Fragen mit derselben Antwort.
- Die Antwort darf nicht schon in der Frage stehen. Familienfreundlich.
${avoid.length ? '- Diese Fragen gab es schon – NICHT wiederholen, auch nicht umformuliert: ' + avoid.join(' | ') : ''}
Antworte NUR mit JSON.`;

  let system; let user;
  if (kind === 'mc') {
    // Teil der Leiter: erstes Paket eher leichter, letztes eher schwerer
    const lv = parts === 1 ? 'Die Fragen werden steigend schwerer: erstes Drittel "level":1, zweites Drittel "level":2, letztes Drittel "level":3.'
      : part === 0 ? 'Dieses Paket ist der Anfang der Leiter: Hälfte "level":1, Hälfte "level":2.'
      : part === parts - 1 ? 'Dieses Paket ist das Ende der Leiter: Hälfte "level":2, Hälfte "level":3 (die schwersten).'
      : 'Mischung aus "level":1, 2 und 3.';
    system = 'Du erstellst Fragen für eine Quizshow im Stil von "Wer wird Millionär".\n' + rules;
    user = `Erstelle ${n} Multiple-Choice-Fragen. ${lv}
"level" ist relativ zur Schwierigkeit oben: level 1 = unteres Ende davon, level 3 = oberes Ende. Bei SCHWER ist also schon level 1 schwer.
Jede Frage hat genau EINE richtige Antwort "a" und drei falsche Antworten "w". ${difficulty === 'schwer' ? 'Die falschen Antworten müssen sehr plausibel und nah an der richtigen sein.' : 'Die falschen Antworten sollen plausibel sein.'}
Antworten kurz (max. 6 Wörter).
Format: {"items":[{"q":"Frage?","a":"richtig","w":["falsch1","falsch2","falsch3"],"level":1}]}`;
  } else if (kind === 'qa') {
    system = 'Du erstellst Fragen für ein schnelles Party-Quiz, bei dem frei (ohne Antwortmöglichkeiten) geantwortet wird.\n' + rules;
    user = `Erstelle ${n} Fragen.
Die Antwort muss kurz und eindeutig sein (1–4 Wörter oder eine Zahl). Gib in "alt" weitere akzeptierte Schreibweisen an (z. B. Nachname allein, Abkürzung, Zahl als Wort).
Format: {"items":[{"q":"Frage?","a":"Antwort","alt":["Variante"]}]}`;
  } else if (kind === 'est') {
    system = 'Du erstellst Schätzfragen für ein Party-Quiz. Die Antwort ist immer EINE Zahl.\n' + rules;
    user = `Erstelle ${n} Schätzfragen, deren Antwort eine eindeutige, belegbare Zahl ist (Jahreszahl, Höhe, Länge, Anzahl, Entfernung …).
Nur Werte, die sich nicht ändern. "a" ist die Zahl (ohne Tausenderpunkte), "u" die Einheit (z. B. "m", "km", "Jahre"; bei Jahreszahlen "").
Format: {"items":[{"q":"Wie hoch ist die Zugspitze?","a":2962,"u":"m"}]}`;
  } else if (kind === 'tf') {
    system = 'Du erstellst Aussagen für ein Wahr-oder-Falsch-Quiz.\n' + rules;
    user = `Erstelle ${n} kurze Aussagen (max. 18 Wörter), ungefähr die Hälfte wahr, die Hälfte falsch. Gern verbreitete Irrtümer und überraschende Fakten.
"t" ist true oder false, "x" ist eine sehr kurze Erklärung (max. 15 Wörter).
Format: {"items":[{"s":"Ein Oktopus hat drei Herzen.","t":true,"x":"Zwei für die Kiemen, eins für den Körper."}]}`;
  } else if (kind === 'eher') {
    system = 'Du erstellst lustige, harmlose Fragen für das Partyspiel "Wer würde eher …?". Niemand darf bloßgestellt oder verletzt werden, nichts Anzügliches, nichts Gemeines.\n' + rules.replace(/Schwierigkeit:[^\n]*\n([^\n]*\n)*?Für Abwechslung/, 'Für Abwechslung');
    user = `Erstelle ${n} Fragen, die alle mit "Wer würde eher" beginnen und mit "?" enden.
Format: {"items":[{"q":"Wer würde eher einen Marathon laufen?"}]}`;
  } else if (kind === 'begriffe') {
    system = 'Du erstellst Begriffe für Partyspiele (Zeichnen und Erraten). Nur konkrete Dinge, die man gut zeichnen kann.\n' + rules;
    user = `Erstelle ${n} deutsche Begriffe (1–2 Wörter, meist Nomen) mit einer passenden Oberkategorie "c" (z. B. Tiere, Essen, Gegenstände, Orte, Berufe).
${difficulty === 'leicht' ? 'Sehr einfache Begriffe.' : difficulty === 'schwer' ? 'Anspruchsvollere Begriffe, aber noch zeichenbar.' : ''}
Format: {"items":[{"w":"Leuchtturm","c":"Orte"}]}`;
  } else {
    system = 'Du erstellst Wörter für ein Silben-Puzzle. Die Silbentrennung muss der deutschen Rechtschreibung entsprechen.\n' + rules;
    user = `Erstelle ${n} deutsche Wörter (meist Nomen) mit ${difficulty === 'leicht' ? '3' : difficulty === 'schwer' ? '4 bis 6' : '3 bis 5'} Silben.
${difficulty === 'schwer' ? 'Nimm seltenere, lange Wörter.' : difficulty === 'leicht' ? 'Nimm sehr bekannte Wörter.' : ''}
"syl" sind die Silben in richtiger Reihenfolge (zusammengesetzt ergeben sie genau "word"). "hint" ist ein kurzer Hinweis (1–3 Wörter), der das Wort NICHT verrät.
Format: {"items":[{"word":"Schmetterling","syl":["Schmet","ter","ling"],"hint":"Insekt"}]}`;
  }
  const { json, provider } = await callAI(system, user, 1.0);
  const raw = Array.isArray(json) ? json : (json.items || json.questions || json.words || []);
  return { items: Array.isArray(raw) ? raw : [], provider };
}

function validate(kind, it, part = 0, parts = 1) {
  if (!it || (typeof it !== 'object' && !(kind === 'eher' && typeof it === 'string'))) return null;
  if (kind === 'mc') {
    const q = clean(it.q); const a = clean(it.a, 80);
    const w = (Array.isArray(it.w) ? it.w : []).map((x) => clean(x, 80)).filter(Boolean);
    const uniq = new Set([a.toLowerCase(), ...w.map((x) => x.toLowerCase())]);
    if (!q || !a || w.length < 3 || uniq.size < 4) return null;
    return { q, a, w: w.slice(0, 3), level: Math.max(1, Math.min(3, parseInt(it.level, 10) || (parts > 1 ? 1 + Math.round((2 * part) / (parts - 1)) : 2))) };
  }
  if (kind === 'est') {
    const q = clean(it.q); const a = Number(String(it.a).replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    if (!q || !/\d/.test(String(it.a)) || !Number.isFinite(a)) return null;
    return { q, a, u: clean(it.u, 15) };
  }
  if (kind === 'tf') {
    const st = clean(it.s, 200); const t = it.t === true || it.t === 'true' ? true : it.t === false || it.t === 'false' ? false : null;
    if (!st || t === null) return null;
    return { s: st, t, x: clean(it.x, 120) };
  }
  if (kind === 'eher') {
    const q = clean(typeof it === 'string' ? it : it.q, 140);
    if (!/^wer würde eher/i.test(q)) return null;
    return { q: q.endsWith('?') ? q : q + '?' };
  }
  if (kind === 'begriffe') {
    const w = clean(it.w, 30); const c = clean(it.c, 30);
    if (!w || w.split(' ').length > 3) return null;
    return { w, c: c || 'Begriff' };
  }
  if (kind === 'qa') {
    const q = clean(it.q); const a = clean(it.a, 80);
    if (!q || !a) return null;
    return { q, a, alt: (Array.isArray(it.alt) ? it.alt : []).map((x) => clean(x, 60)).filter(Boolean).slice(0, 5) };
  }
  const word = clean(it.word, 40).replace(/[^A-Za-zÄÖÜäöüß]/g, '');
  const syl = (Array.isArray(it.syl) ? it.syl : []).map((x) => clean(x, 15).replace(/[^A-Za-zÄÖÜäöüß]/g, '')).filter(Boolean);
  if (!word || syl.length < 2 || syl.length > 7 || syl.join('').toLowerCase() !== word.toLowerCase()) return null;
  return { word: word[0].toUpperCase() + word.slice(1), syl, hint: clean(it.hint, 40) };
}

// ---------------------------------------------------------------------
//  Antwort bewerten
// ---------------------------------------------------------------------
async function judge(b) {
  const question = clean(b.question, 200); const correct = clean(b.correct, 120); const answer = clean(b.answer, 120);
  if (!answer) return { correct: false, reason: 'Keine Antwort', provider: 'regel' };
  const system = `Du bist ein fairer Quiz-Schiedsrichter. Entscheide, ob die Antwort eines Spielers sinngemäß richtig ist.
Großzügig bei: Rechtschreibfehlern, Tippfehlern, Groß/Kleinschreibung, fehlenden Artikeln, Nachname statt vollem Namen, gängigen Abkürzungen, Zahlen als Wort oder Ziffer, Spracherkennungsfehlern, die eindeutig dasselbe meinen.
Streng bei: anderer Sache/Person/Zahl, zu ungenauen Oberbegriffen, mehreren geratenen Antworten.
Antworte NUR mit JSON: {"correct": true oder false, "reason": "kurze Begründung (max. 10 Wörter)"}`;
  const user = `Frage: ${question}\nRichtige Antwort: ${correct}\nAntwort des Spielers: ${answer}`;
  const { json, provider } = await callAI(system, user, 0);
  return { correct: json.correct === true || json.correct === 'true', reason: clean(json.reason, 100), provider };
}

// Stadt-Land-Fluss: Sind die Antworten gültig? (eine Anfrage für die ganze Runde)
async function judgeSLF(b) {
  const letter = clean(b.letter, 2).toUpperCase();
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 80).map((x, i) => ({ i, k: clean(x.cat, 30), a: clean(x.answer, 40) })).filter((x) => x.a);
  if (!items.length) return { ok: [], provider: 'regel' };
  const system = `Du bist Schiedsrichter bei "Stadt, Land, Fluss". Der Buchstabe ist "${letter}".
Prüfe für jede Antwort: Beginnt sie mit "${letter}" (Umlaute zählen als eigener Buchstabe nur, wenn der Buchstabe selbst ein Umlaut ist) und passt sie wirklich zur Kategorie?
Sei fair und großzügig bei Rechtschreibfehlern und weniger bekannten, aber echten Begriffen. Erfundene oder unpassende Begriffe sind ungültig.
Antworte NUR mit JSON: {"ok":[{"i":0,"v":true}]}`;
  const user = items.map((x) => `${x.i}: Kategorie "${x.k}" → "${x.a}"`).join('\n');
  const { json, provider } = await callAI(system, user, 0);
  const ok = (Array.isArray(json.ok) ? json.ok : []).filter((x) => x && Number.isInteger(+x.i)).map((x) => ({ i: +x.i, v: x.v === true || x.v === 'true' }));
  return { ok, provider };
}

// ---------------------------------------------------------------------
//  Anbieter: erst Gemini (mehrere Modelle), dann Groq
//  Kostenlose Stufe: Flash-LITE-Modelle erlauben viel mehr Anfragen pro Tag
//  als die großen Flash-Modelle → Lite zuerst.
// ---------------------------------------------------------------------
const blocked = new Map(); // Modell → gesperrt bis (Zeit), wenn das Kontingent leer ist

async function callAI(system, user, temperature) {
  const errors = [];
  const K = keys();
  const gKey = K.gemini;
  if (gKey) {
    for (const model of await geminiCandidates(gKey)) {
      if ((blocked.get(model) || 0) > Date.now()) continue;
      try { return { json: await gemini(gKey, model, system, user, temperature), provider: 'gemini:' + model }; } catch (e) {
        errors.push(e.message);
        if (e.status === 429) blocked.set(model, Date.now() + (/per.?day|daily|PerDay/i.test(e.message) ? 3600e3 : 60e3));
        if ((e.status === 400 || e.status === 403) && /API key|API_KEY/i.test(e.message)) break; // Schlüssel falsch
      }
    }
  }
  const qKey = K.groq;
  if (qKey) {
    for (const model of await groqCandidates(qKey)) {
      if ((blocked.get(model) || 0) > Date.now()) continue;
      try { return { json: await groq(qKey, model, system, user, temperature), provider: 'groq:' + model }; } catch (e) {
        errors.push(e.message);
        if (e.status === 429) blocked.set(model, Date.now() + 60e3);
      }
    }
  }
  if (!errors.length) throw new Error('Tageslimit der kostenlosen KI erreicht – setzt sich um 9 Uhr (deutsche Zeit) zurück. Tipp: GROQ_API_KEY als Ersatz eintragen.');
  if (errors.every((e) => / 429 /.test(e))) throw new Error('Limit der kostenlosen KI erreicht (zu viele Anfragen). Kurz warten oder GROQ_API_KEY als Ersatz eintragen. ' + errors[0].slice(0, 120));
  throw new Error('Keine KI erreichbar: ' + errors.slice(-3).join(' | '));
}

function parseJSON(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch (_) { /* weiter unten */ }
  const a = t.indexOf('{'); const z = t.lastIndexOf('}');
  if (a >= 0 && z > a) return JSON.parse(t.slice(a, z + 1));
  throw new Error('KI-Antwort war kein JSON');
}

async function http(url, options, label, ms = 40000) {
  const r = await fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.text()).replace(/\s+/g, ' ').slice(0, 300); } catch (_) { /* egal */ }
    const e = new Error(`${label} HTTP ${r.status} ${msg}`);
    e.status = r.status;
    throw e;
  }
  return r.json();
}

const gVer = (n) => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };

// Welche Gemini-Modelle darf dieser Schlüssel benutzen?
async function geminiCandidates(key) {
  if (process.env.GEMINI_MODEL) return process.env.GEMINI_MODEL.split(',').map((x) => x.trim()).filter(Boolean);
  if (geminiModels) return geminiModels;
  try {
    const j = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': key } }, 'Gemini-Modelle', 10000);
    const names = (j.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => /^gemini-/.test(n) && /flash/.test(n) && !/(image|tts|audio|live|embed|vision|exp|computer|robot|native|thinking|banana|-\d{3}$)/.test(n));
    // Reihenfolge: Lite vor Flash, stabil vor Preview, neuere Version zuerst
    names.sort((a, b) => (/lite/.test(b) - /lite/.test(a)) || (/preview/.test(a) - /preview/.test(b)) || (gVer(b) - gVer(a)) || (a.length - b.length));
    if (names.length) geminiModels = names.slice(0, 5);
  } catch (_) { /* dann feste Liste */ }
  return geminiModels || ['gemini-flash-lite-latest', 'gemini-flash-latest'];
}

// "Nachdenken" abschalten bzw. minimal halten → viel schneller, spart Kontingent
function thinkingFor(model) {
  if (/latest/.test(model)) return null;
  if (gVer(model) < 3) return { thinkingBudget: 0 };
  return { thinkingLevel: /lite/.test(model) ? 'minimal' : 'low' };
}

async function gemini(key, model, system, user, temperature, useThinking = true) {
  const cfg = { responseMimeType: 'application/json' };
  if (gVer(model) < 3) cfg.temperature = temperature; // Gemini 3+: Google empfiehlt die Standard-Temperatur
  const th = useThinking && thinkingFor(model);
  if (th) cfg.thinkingConfig = th;
  let j;
  try {
    j = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: cfg
      })
    }, 'Gemini ' + model);
  } catch (e) {
    // Modell kennt die Denk-Einstellung nicht → ohne nochmal
    if (th && e.status === 400 && /think/i.test(e.message)) return gemini(key, model, system, user, temperature, false);
    throw e;
  }
  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
  return parseJSON(parts.filter((p) => !p.thought).map((p) => p.text || '').join(''));
}

async function groqCandidates(key) {
  if (process.env.GROQ_MODEL) return process.env.GROQ_MODEL.split(',').map((x) => x.trim()).filter(Boolean);
  if (groqModels) return groqModels;
  const prefer = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'];
  try {
    const j = await http('https://api.groq.com/openai/v1/models', { headers: { Authorization: 'Bearer ' + key } }, 'Groq-Modelle', 10000);
    const ids = (j.data || []).filter((m) => m.active !== false).map((m) => m.id);
    let list = prefer.filter((p) => ids.includes(p));
    if (!list.length) list = ids.filter((id) => /(gpt-oss|llama|qwen|kimi)/i.test(id) && !/(guard|whisper|tts|vision|prompt)/i.test(id));
    if (list.length) groqModels = list.slice(0, 3);
  } catch (_) { /* feste Liste */ }
  return groqModels || prefer.slice(0, 2);
}

async function groq(key, model, system, user, temperature) {
  const body = { model, temperature: Math.min(temperature, 1), response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
  if (/gpt-oss/.test(model)) body.reasoning_effort = 'low';
  const j = await http('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(body)
  }, 'Groq ' + model);
  return parseJSON(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
}


// ---------------------------------------------------------------------
//  DIAGNOSE  (/api/ai?test=1) – verständliche Prüfseite
// ---------------------------------------------------------------------
function explain(msg) {
  const m = String(msg || '');
  if (/API key not valid|API_KEY_INVALID|invalid api key|Invalid API Key|HTTP 401/i.test(m)) return 'Der Schlüssel ist ungültig: falsch kopiert, gelöscht oder von einem anderen Konto. → Neuen Schlüssel erstellen, in Vercel ersetzen, dann Redeploy.';
  if (/HTTP 403|PERMISSION_DENIED|SERVICE_DISABLED/i.test(m)) return 'Zugriff verweigert: Der Schlüssel darf die Gemini-API nicht benutzen (z. B. API im Projekt nicht aktiviert oder Schlüssel eingeschränkt). → In Google AI Studio einen NEUEN Schlüssel „in neuem Projekt“ erstellen.';
  if (/HTTP 429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(m)) return 'Kontingent erschöpft: Die kostenlose Menge ist für heute bzw. diese Minute aufgebraucht. → Später erneut versuchen (Tageslimit setzt sich um ca. 9 Uhr deutscher Zeit zurück). Ein zweiter Anbieter (Groq) springt dann ein.';
  if (/HTTP 404|not found|NOT_FOUND/i.test(m)) return 'Modell nicht gefunden: Google hat ein Modell umbenannt/abgeschaltet. Die Funktion sucht automatisch ein anderes – falls GEMINI_MODEL in Vercel eingetragen ist, diesen Eintrag löschen.';
  if (/HTTP 5\d\d|UNAVAILABLE|overloaded/i.test(m)) return 'Der Anbieter ist gerade überlastet. → In ein paar Minuten nochmal versuchen.';
  if (/timeout|aborted/i.test(m)) return 'Zeitüberschreitung: Die KI hat zu lange gebraucht.';
  if (/kein JSON/i.test(m)) return 'Die KI hat unbrauchbar geantwortet (kommt selten vor) – nochmal versuchen.';
  return '';
}

async function diagnose(K) {
  const out = { hinweise: [...K.notes], anbieter: [] };
  const sys = 'Antworte NUR mit JSON: {"ok":true,"frage":"eine kurze Quizfrage auf Deutsch"}';
  if (K.gemini) {
    const r = { name: 'Google Gemini', schluessel: K.gemini.slice(0, 6) + '…' + K.gemini.slice(-4), ok: false };
    const t0 = Date.now();
    try {
      const j = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': K.gemini } }, 'Gemini-Modelle', 12000);
      r.schluesselGueltig = true; r.modelleVerfuegbar = (j.models || []).length;
      geminiModels = null;
      const cands = await geminiCandidates(K.gemini);
      r.modelle = cands; r.versuche = [];
      for (const model of cands) {
        try { const json = await gemini(K.gemini, model, sys, 'Los.', 0.5); r.ok = true; r.modell = model; r.antwort = json.frage || JSON.stringify(json).slice(0, 120); break; } catch (e) { r.versuche.push({ modell: model, fehler: String(e.message).slice(0, 220), erklaerung: explain(e.message) }); }
      }
      if (!r.ok) r.erklaerung = (r.versuche[0] && r.versuche[0].erklaerung) || 'Kein Modell hat geantwortet.';
    } catch (e) { r.schluesselGueltig = false; r.fehler = String(e.message).slice(0, 300); r.erklaerung = explain(e.message); }
    r.sekunden = (Date.now() - t0) / 1000;
    out.anbieter.push(r);
  }
  if (K.groq) {
    const r = { name: 'Groq', schluessel: K.groq.slice(0, 6) + '…' + K.groq.slice(-4), ok: false };
    const t0 = Date.now();
    try {
      groqModels = null;
      const cands = await groqCandidates(K.groq);
      r.modelle = cands; r.versuche = [];
      for (const model of cands) {
        try { const json = await groq(K.groq, model, sys, 'Los.', 0.5); r.ok = true; r.modell = model; r.antwort = json.frage || JSON.stringify(json).slice(0, 120); break; } catch (e) { r.versuche.push({ modell: model, fehler: String(e.message).slice(0, 220), erklaerung: explain(e.message) }); }
      }
      if (!r.ok) r.erklaerung = (r.versuche[0] && r.versuche[0].erklaerung) || 'Kein Modell hat geantwortet.';
    } catch (e) { r.fehler = String(e.message).slice(0, 300); r.erklaerung = explain(e.message); }
    r.sekunden = (Date.now() - t0) / 1000;
    out.anbieter.push(r);
  }
  out.ok = out.anbieter.some((a) => a.ok);
  return out;
}

function diagnosePage(status, rep) {
  const e = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const box = (ok, title, body) => `<section class="${ok ? 'ok' : 'bad'}"><h2>${ok ? '✅' : '❌'} ${title}</h2>${body}</section>`;
  let html = '';
  if (!status.ready) {
    html += box(false, 'Kein KI-Schlüssel gefunden', `<p>In <b>diesem</b> Vercel-Projekt ist weder <code>GEMINI_API_KEY</code> noch <code>GROQ_API_KEY</code> eingetragen
      (oder es wurde danach nicht neu veröffentlicht).</p><ol><li>Vercel → dein Projekt → <b>Settings → Environment Variables</b></li>
      <li>Name <code>GEMINI_API_KEY</code>, Wert = dein Schlüssel (beginnt mit <code>AIza</code>), alle drei Häkchen (Production, Preview, Development) → <b>Save</b></li>
      <li><b>Deployments</b> → beim obersten Eintrag ⋯ → <b>Redeploy</b>. Ohne Redeploy sieht die Seite den neuen Schlüssel nicht!</li></ol>
      <p>Hinweis: Ein <b>neues</b> Vercel-Projekt übernimmt keine Schlüssel aus dem alten – dort neu eintragen.</p>`);
  }
  for (const a of rep.anbieter) {
    let body = `<p>Schlüssel: <code>${e(a.schluessel)}</code></p>`;
    if (a.ok) body += `<p>Funktioniert mit Modell <code>${e(a.modell)}</code> (${a.sekunden.toFixed(1)} s).<br>Beispiel: „${e(a.antwort)}“</p>`;
    else body += `<p><b>${e(a.erklaerung || 'Unbekannter Fehler')}</b></p>`;
    if (a.versuche && a.versuche.length) body += `<details><summary>Technische Details (${a.versuche.length} Versuch(e))</summary><ul>${a.versuche.map((v) => `<li><code>${e(v.modell)}</code>: ${e(v.fehler)}</li>`).join('')}</ul></details>`;
    if (a.fehler) body += `<details><summary>Technische Details</summary><code>${e(a.fehler)}</code></details>`;
    html += box(a.ok, a.name, body);
  }
  if (status.ready && !status.groq) html += `<section class="info"><h2>💡 Tipp</h2><p>Zusätzlich einen kostenlosen <b>Groq</b>-Schlüssel als <code>GROQ_API_KEY</code> eintragen
    (console.groq.com → API Keys). Dann springt Groq ein, wenn Gemini sein Tageslimit erreicht hat.</p></section>`;
  if (rep.hinweise.length) html += `<section class="info"><h2>ℹ️ Hinweise</h2><ul>${rep.hinweise.map((h) => `<li>${e(h)}</li>`).join('')}</ul></section>`;
  const head = rep.ok ? '✅ Die KI funktioniert.' : status.ready ? '❌ Die KI funktioniert gerade nicht – Grund siehe unten.' : '❌ Die KI ist nicht eingerichtet.';
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KI-Prüfung</title>
<style>body{font-family:system-ui,sans-serif;background:#0b1020;color:#e5e7eb;max-width:760px;margin:0 auto;padding:20px;line-height:1.5}
h1{font-size:1.5rem}section{border-radius:14px;padding:12px 16px;margin:12px 0;background:#172036;border:2px solid #334155}
section.ok{border-color:#22c55e}section.bad{border-color:#ef4444}section.info{border-color:#3b82f6}code{background:#0f172a;padding:1px 5px;border-radius:5px;word-break:break-all}
h2{font-size:1.1rem;margin:.2rem 0}a{color:#93c5fd}details{margin-top:6px;color:#94a3b8}</style></head><body>
<h1>🤖 KI-Prüfung – ${head}</h1>${html}<p><a href="?test=1">🔄 Nochmal prüfen</a> · <a href="/">Zur Website</a></p></body></html>`;
}
