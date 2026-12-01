// =====================================================================
//  STADT, LAND, FLUSS – ONLINE
//  Alle füllen gleichzeitig die Kategorien mit dem Buchstaben aus.
//  Wer fertig ist, ruft STOPP → alle anderen haben noch 10 Sekunden.
//  Punkte: einzige gültige Antwort 20 · eigene Antwort 10 · doppelt 5.
//  Die KI prüft auf Wunsch, ob die Antworten gelten (der Gastgeber kann umschalten).
// =====================================================================
import { shuffle, clamp, esc, chip, findUnit, normalize } from '../../quiz/helpers.js';
import { aiSLF } from '../../ai.js';
import { timerPill } from '../../ui.js';

export const LETTERS = 'ABDEFGHIKLMNOPRSTUW';
export const DEFAULT_CATS = 'Stadt, Land, Fluss, Name, Tier, Beruf';
export const parseCats = (t) => String(t || DEFAULT_CATS).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 10);
export const startsOk = (ans, letter) => { const a = normalize(ans); const l = normalize(letter); return a.length >= 2 && a.startsWith(l); };
// Punkte einer Runde: ans {unit:{cat:text}}, valid {unit:{cat:bool}}
export function slfScores(cats, ans, valid, units) {
  const pts = {}; const cell = {};
  units.forEach((u) => { pts[u.id] = 0; cell[u.id] = {}; });
  cats.forEach((c, ci) => {
    const good = units.filter((u) => (ans[u.id] || {})[ci] && (valid[u.id] || {})[ci]);
    good.forEach((u) => {
      const me = normalize(ans[u.id][ci]);
      const same = good.filter((o) => normalize(ans[o.id][ci]) === me).length;
      const p = good.length === 1 ? 20 : same > 1 ? 5 : 10;
      pts[u.id] += p; cell[u.id][ci] = p;
    });
  });
  return { pts, cell };
}

export default {
  id: 'slf', cat: 'party', name: 'Stadt, Land, Fluss', icon: '🏙️', minUnits: 1,
  short: 'Der Klassiker: Zufallsbuchstabe, alle tippen gleichzeitig – STOPP!',
  settings: [
    { key: 'rounds', label: 'Runden (Buchstaben)', type: 'number', default: 4, min: 1, max: 15 },
    { key: 'time', label: 'Max. Zeit pro Runde (Sek.)', type: 'number', default: 120, min: 30, max: 300 },
    { key: 'cats', label: 'Kategorien (mit Komma getrennt)', type: 'text', default: DEFAULT_CATS, placeholder: DEFAULT_CATS },
    { key: 'aiCheck', label: '🤖 KI prüft die Antworten', type: 'checkbox', default: true }
  ],

  async setup(room, s, units) {
    const n = clamp(s.rounds, 1, 15);
    return {
      phase: 'write', idx: 0, letters: shuffle([...LETTERS]).slice(0, n), cats: parseCats(s.cats),
      time: clamp(s.time, 30, 300), aiCheck: !!s.aiCheck, deadline: room.now() + clamp(s.time, 30, 300) * 1000,
      points: Object.fromEntries(units.map((u) => [u.id, 0]))
    };
  },

  tick(room) {
    const g = room.quiz;
    if (g.phase === 'write' && room.now() >= g.deadline && room.once(`col-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'collect', collectUntil: room.now() + 2500 });
    if (g.phase === 'collect' && room.now() >= g.collectUntil && room.once(`chk-${g.run}-${g.idx}`)) check(room);
  },

  commands: {
    save(room, cmd) {
      const g = room.quiz;
      if (!['write', 'collect'].includes(g.phase) || !cmd.unit) return;
      const a = {}; (Array.isArray(cmd.data.a) ? cmd.data.a : []).slice(0, g.cats.length).forEach((x, i) => { a[i] = String(x || '').slice(0, 40); });
      room.updateQuiz({ ['ans/' + cmd.unit]: a });
    },
    stop(room, cmd) {
      const g = room.quiz;
      if (g.phase !== 'write' || !cmd.unit || g.stopBy) return;
      room.updateQuiz({ stopBy: cmd.unit, deadline: Math.min(g.deadline, room.now() + 10000) });
    },
    toggle(room, cmd) {
      const g = room.quiz; const u = cmd.data.unit; const c = cmd.data.c;
      if (!cmd.isHost || g.phase !== 'review') return;
      room.updateQuiz({ [`valid/${u}/${c}`]: !((g.valid || {})[u] || {})[c] });
    },
    next(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'review' || !room.once(`next-${g.run}-${g.idx}`)) return;
      const { pts } = slfScores(g.cats, g.ans || {}, g.valid || {}, g.units);
      const points = { ...g.points }; Object.keys(pts).forEach((id) => { points[id] = (points[id] || 0) + pts[id]; });
      if (g.idx >= g.letters.length - 1) {
        room.finishQuiz(g.units.map((u) => ({ unit: u, value: points[u.id] || 0, label: (points[u.id] || 0) + ' Pkt' })));
        return;
      }
      room.updateQuiz({ points, phase: 'write', idx: g.idx + 1, ans: null, valid: null, stopBy: null, aiBy: null, deadline: room.now() + g.time * 1000 });
    }
  },

  actions: {
    stop(ctx) {
      const a = readInputs(ctx.g);
      if (a.some((x) => !x.trim())) { ctx.local.warn = 'Erst alle Felder ausfüllen!'; return; }
      ctx.room.command('quiz', 'save', { a, run: ctx.g.run });
      ctx.room.command('quiz', 'stop', { run: ctx.g.run });
    }
  },

  view(ctx) {
    const { g, units } = ctx; const L = g.letters[g.idx];
    const U = (id) => findUnit(units, id);
    const head = `<div class="row between w100"><span class="pill">Runde ${g.idx + 1} / ${g.letters.length}</span>${g.phase === 'write' ? timerPill(g.deadline) : ''}</div>
      <div class="slf-letter">${esc(L)}</div>`;
    if (g.phase === 'write' || g.phase === 'collect') {
      const has = g.ans || {};
      return `<div class="stage-center">${head}
        ${g.stopBy ? `<div class="banner banner-bad">✋ ${chip(U(g.stopBy))} hat STOPP gerufen – nur noch wenige Sekunden!</div>` : ''}
        ${g.phase === 'collect' ? '<div class="banner pulse">⏳ Zeit um – Antworten werden eingesammelt …</div>' : ''}
        ${ctx.unit ? `<div class="slf-form">${g.cats.map((c, i) => `<label class="slf-field"><span>${esc(c)}</span>
          <input data-keep="slf-${g.idx}-${i}" data-slf="${i}" autocomplete="off" placeholder="${esc(L)} …" ${g.phase === 'collect' ? 'disabled' : ''}></label>`).join('')}</div>
          ${ctx.local.warn ? `<p class="bad-text">${esc(ctx.local.warn)}</p>` : ''}
          ${g.phase === 'write' && !g.stopBy ? '<button class="btn btn-bad big-btn" data-qa="stop">✋ STOPP! (alles ausgefüllt)</button>' : ''}` : '<p class="muted">👀 Du schaust zu.</p>'}
        <div class="row wrap gap center-row mt">${units.map((u) => chip(u, has[u.id] ? ' ✍️' : ' ⏳')).join('')}</div></div>`;
    }
    if (g.phase === 'checking') return `<div class="stage-center">${head}<div class="huge pulse">🤖</div><p class="lead">Die KI prüft die Antworten …</p></div>`;
    const ans = g.ans || {}; const valid = g.valid || {};
    const { pts, cell } = slfScores(g.cats, ans, valid, units);
    return `<div class="stage-center">${head}
      <div class="slf-table-wrap"><table class="slf-table"><thead><tr><th></th>${units.map((u) => `<th>${chip(u)}</th>`).join('')}</tr></thead><tbody>
      ${g.cats.map((c, ci) => `<tr><th>${esc(c)}</th>${units.map((u) => {
        const a = (ans[u.id] || {})[ci] || ''; const ok = (valid[u.id] || {})[ci];
        const inner = a ? `${esc(a)} <b>${ok ? '+' + (cell[u.id][ci] || 0) : '✗'}</b>` : '<span class="muted">–</span>';
        return `<td class="${a ? (ok ? 'ok' : 'bad') : ''}">${ctx.isHost && a ? `<button class="slf-cell" data-cmd="toggle" data-unit="${esc(u.id)}" data-c="${ci}" title="gültig/ungültig umschalten">${inner}</button>` : inner}</td>`;
      }).join('')}</tr>`).join('')}
      <tr class="sum"><th>Runde</th>${units.map((u) => `<td><b>+${pts[u.id]}</b></td>`).join('')}</tr>
      <tr class="sum"><th>Gesamt</th>${units.map((u) => `<td><b>${(g.points?.[u.id] || 0) + pts[u.id]}</b></td>`).join('')}</tr></tbody></table></div>
      <p class="muted small">${g.aiBy ? '🤖 von der KI geprüft' : '✔️ geprüft: Anfangsbuchstabe'} · 20 = einzige Antwort, 10 = eigene, 5 = doppelt${ctx.isHost ? ' · 👑 Antwort antippen = gültig/ungültig' : ''}</p>
      ${ctx.isHost ? `<button class="btn btn-primary big-btn" data-cmd="next" data-key="Enter">${g.idx >= g.letters.length - 1 ? '🏁 Ergebnis' : 'Nächster Buchstabe ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
  },

  // Eingaben regelmäßig an den Gastgeber schicken (und am Ende garantiert)
  after(ctx, el) {
    const g = ctx.g;
    if (!ctx.unit || !['write', 'collect'].includes(g.phase)) return;
    const key = g.run + '-' + g.idx;
    if (ctx.local.slfKey !== key) { ctx.local.slfKey = key; ctx.local.sent = ''; ctx.local.warn = ''; }
    const send = () => {
      const a = readInputs(g); const j = JSON.stringify(a);
      if (j !== ctx.local.sent) { ctx.local.sent = j; ctx.room.command('quiz', 'save', { a, run: g.run }); }
    };
    if (g.phase === 'collect') { send(); return; }
    el.querySelectorAll('[data-slf]').forEach((inp) => {
      if (inp.__bound) return;
      inp.__bound = true;
      inp.addEventListener('input', () => { clearTimeout(ctx.local.tmr); ctx.local.tmr = setTimeout(send, 900); });
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const next = el.querySelector(`[data-slf="${+inp.dataset.slf + 1}"]`);
        if (next) next.focus(); else send();
      });
    });
  }
};

function readInputs(g) { return g.cats.map((_, i) => (document.querySelector(`[data-slf="${i}"]`)?.value || '').trim()); }

async function check(room) {
  const g = room.quiz; const L = g.letters[g.idx]; const ans = g.ans || {};
  const valid = {};
  g.units.forEach((u) => { valid[u.id] = {}; g.cats.forEach((_, ci) => { const a = (ans[u.id] || {})[ci]; valid[u.id][ci] = !!a && startsOk(a, L); }); });
  if (!g.aiCheck) { room.updateQuiz({ phase: 'review', valid }); return; }
  room.updateQuiz({ phase: 'checking' });
  const items = []; const map = [];
  g.units.forEach((u) => g.cats.forEach((c, ci) => { const a = (ans[u.id] || {})[ci]; if (a && valid[u.id][ci]) { map.push([u.id, ci]); items.push({ cat: c, answer: a }); } }));
  const res = items.length ? await aiSLF(L, items) : null;
  if (res) res.forEach((r) => { const m = map[r.i]; if (m) valid[m[0]][m[1]] = r.v; });
  room.updateQuiz({ phase: 'review', valid, aiBy: res ? 'ki' : null });
}
