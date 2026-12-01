// =====================================================================
//  SILBENSALAT – ONLINE
//  Alle sehen dieselben Silben und bauen das Wort auf ihrem Gerät
//  (antippen oder Tasten 1–9, Rücktaste = zurück, Enter = abschicken).
//  Wer zuerst richtig ist: +3, Zweiter +2, alle weiteren Richtigen +1.
// =====================================================================
import { loadPool, shuffle, normalize, clamp, esc, chip, findUnit, getWords, AI_FIELDS } from '../../quiz/helpers.js';
import { timerPill } from '../../ui.js';

const POINTS = [3, 2];
const local = { key: '', picked: [] };
const mine = (g) => { const k = g.run + '-' + g.idx; if (local.key !== k) { local.key = k; local.picked = []; } return local; };
const R = (g) => g.rounds[g.idx];
const done = (g, id) => { const r = (g.res || {})[id]; return r && (r.ok || r.tries >= g.tries); };
function roundPoints(g) {
  const pts = {};
  Object.entries(g.res || {}).filter(([, r]) => r.ok).sort((a, b) => a[1].at - b[1].at).forEach(([id], i) => { pts[id] = POINTS[i] ?? 1; });
  return pts;
}

export default {
  id: 'silben', name: 'Silbensalat', icon: '🔤', minUnits: 1,
  short: 'Silben ordnen – Tempo zählt!',
  settings: [
    { key: 'rounds', label: 'Wörter', type: 'number', default: 8, min: 1, max: 30 },
    { key: 'timer', label: 'Zeit pro Wort (Sek.)', type: 'number', default: 40, min: 10, max: 180 },
    { key: 'decoys', label: 'Ablenk-Silben (schwerer)', type: 'select', default: '1', options: [['0', 'Keine'], ['1', '1 Silbe'], ['2', '2 Silben'], ['3', '3 Silben']] },
    { key: 'tries', label: 'Versuche pro Wort', type: 'number', default: 3, min: 1, max: 9 },
    { key: 'hint', label: 'Hinweis anzeigen', type: 'checkbox', default: true },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Wörter (optional)', type: 'textarea', placeholder: 'Schmet-ter-ling | Insekt', help: 'Silben mit Bindestrich, Hinweis nach dem |.' }
  ],

  async setup(room, s, units) {
    const n = clamp(s.rounds, 1, 30);
    const pool = await loadPool('silben');
    const words = await getWords(s, n);
    const all = pool.flatMap((w) => w.syl);
    const nd = clamp(s.decoys, 0, 3);
    const rounds = words.map((w) => {
      const low = w.syl.map((x) => x.toLowerCase());
      const dec = shuffle(all.filter((x) => !low.includes(x.toLowerCase()))).slice(0, nd);
      let tiles = shuffle([...w.syl, ...dec]);
      for (let t = 0; t < 10 && !dec.length && tiles.join() === w.syl.join(); t++) tiles = shuffle(tiles);
      return { word: w.word, syl: w.syl, hint: w.hint || '', tiles: tiles.map((x) => x.toUpperCase()) };
    });
    const points = Object.fromEntries(units.map((u) => [u.id, 0]));
    const timer = clamp(s.timer, 10, 180);
    return { phase: 'answer', idx: 0, rounds, points, timer, tries: clamp(s.tries, 1, 9), hint: !!s.hint, deadline: room.now() + timer * 1000 };
  },

  tick(room) {
    const g = room.quiz;
    if (g.phase === 'answer' && (g.units.every((u) => done(g, u.id)) || room.now() >= g.deadline) && room.once(`rev-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'reveal' });
  },

  commands: {
    guess(room, cmd) {
      const g = room.quiz; const u = cmd.unit;
      if (g.phase !== 'answer' || !u || done(g, u)) return;
      const old = (g.res || {})[u] || { tries: 0 };
      const text = String(cmd.data.text || '').slice(0, 80);
      room.updateQuiz({ ['res/' + u]: { tries: old.tries + 1, ok: normalize(text) === normalize(R(g).word), text, at: cmd.at, by: cmd.from } });
    },
    forceReveal(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'answer' && room.once(`rev-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'reveal' }); },
    override(room, cmd) {
      const g = room.quiz; const u = cmd.data.unit;
      if (!cmd.isHost || g.phase !== 'reveal') return;
      const r = (g.res || {})[u];
      room.updateQuiz(r ? { [`res/${u}/ok`]: !r.ok } : { ['res/' + u]: { tries: 0, ok: true, text: '(Gastgeber)', at: room.now(), by: cmd.from } });
    },
    next(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'reveal' || !room.once(`next-${g.run}-${g.idx}`)) return;
      const pts = roundPoints(g);
      const points = { ...g.points };
      Object.keys(pts).forEach((id) => { points[id] = (points[id] || 0) + pts[id]; });
      if (g.idx >= g.rounds.length - 1) {
        room.finishQuiz(g.units.map((u) => ({ unit: u, value: points[u.id] || 0, label: (points[u.id] || 0) + ' Pkt' })));
        return;
      }
      room.updateQuiz({ points, phase: 'answer', idx: g.idx + 1, res: null, deadline: room.now() + g.timer * 1000 });
    }
  },

  actions: {
    tile(ctx, d) { const l = mine(ctx.g); if (!l.picked.includes(+d.i) && +d.i < R(ctx.g).tiles.length) l.picked.push(+d.i); },
    undo(ctx) { mine(ctx.g).picked.pop(); },
    clear(ctx) { mine(ctx.g).picked = []; },
    send(ctx) {
      const l = mine(ctx.g);
      if (!l.picked.length) return;
      ctx.room.command('quiz', 'guess', { text: l.picked.map((i) => R(ctx.g).tiles[i]).join(''), run: ctx.g.run });
      l.picked = [];
    }
  },

  view(ctx) {
    const { g, units } = ctx; const r = R(g); const res = g.res || {};
    const pts = roundPoints(g);
    const status = units.map((u) => {
      const x = res[u.id];
      const tag = g.phase === 'reveal' ? (x?.ok ? ` ✅ +${pts[u.id]}` : ' ❌') : !x ? ' ⏳' : x.ok ? ' ✅' : x.tries >= g.tries ? ' ❌' : ` (${x.tries}✗)`;
      return chip(u, tag + ` · ⭐ ${g.points?.[u.id] || 0}`);
    }).join('');
    const head = `<div class="row between w100"><span class="pill">Wort ${g.idx + 1} / ${g.rounds.length}</span>${g.phase === 'answer' ? timerPill(g.deadline) : ''}</div>
      <div class="row wrap gap center-row">${status}</div>${g.hint && r.hint ? `<p class="hint">💡 ${esc(r.hint)}</p>` : ''}`;
    if (g.phase === 'reveal') {
      return `<div class="stage-center">${head}<div class="reveal-word">${esc(r.syl.join('·'))}</div>
        ${ctx.isHost ? `<div class="host-bar">👑 ${units.map((u) => `<button class="btn btn-small" data-cmd="override" data-unit="${esc(u.id)}">${esc(u.name)}: ${res[u.id]?.ok ? 'doch falsch' : 'doch richtig'}</button>`).join('')}
          <button class="btn btn-primary" data-cmd="next" data-key="Enter">${g.idx >= g.rounds.length - 1 ? '🏁 Ergebnis' : 'Nächstes Wort ➔'}</button></div>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
    }
    const x = ctx.unit ? res[ctx.unit] : null;
    let body;
    if (!ctx.unit) body = `<div class="tiles">${r.tiles.map((t) => `<span class="tile">${esc(t)}</span>`).join('')}</div><p class="muted">👀 Du schaust zu.</p>`;
    else if (x?.ok) body = `<div class="tiles">${r.tiles.map((t) => `<span class="tile">${esc(t)}</span>`).join('')}</div><div class="banner banner-ok">✅ Richtig! Warte auf die anderen …</div>`;
    else if (x && x.tries >= g.tries) body = `<div class="tiles">${r.tiles.map((t) => `<span class="tile">${esc(t)}</span>`).join('')}</div><div class="banner banner-bad">❌ Keine Versuche mehr</div>`;
    else {
      const l = mine(g);
      body = `<div class="built">${esc(l.picked.map((i) => r.tiles[i]).join('')) || '<span class="muted">Silben antippen oder Tasten 1–9 …</span>'}</div>
        ${x && !x.ok ? `<p class="bad-text">„${esc(x.text)}“ war falsch – noch ${g.tries - x.tries} Versuch(e)</p>` : ''}
        <div class="tiles">${r.tiles.map((t, i) => `<button class="tile tile-btn" data-qa="tile" data-i="${i}" data-key="${i + 1}" ${l.picked.includes(i) ? 'disabled' : ''}><small class="tile-num">${i + 1}</small>${esc(t)}</button>`).join('')}</div>
        <div class="row gap center-row"><button class="btn btn-ghost" data-qa="undo" data-key="Backspace">↩︎</button><button class="btn btn-ghost" data-qa="clear">Löschen</button>
        <button class="btn btn-ok big-btn" data-qa="send" data-key="Enter" ${l.picked.length ? '' : 'disabled'}>Abschicken ✅</button></div>`;
    }
    return `<div class="stage-center">${head}${body}${ctx.isHost ? '<div class="host-bar">👑 <button class="btn btn-small" data-cmd="forceReveal">⏩ Jetzt auflösen</button></div>' : ''}</div>`;
  }
};
