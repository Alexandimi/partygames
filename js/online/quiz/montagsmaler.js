// =====================================================================
//  MONTAGSMALER – ONLINE
//  Reihum zeichnet einer einen Begriff auf seinem Gerät (Maus/Finger),
//  alle anderen sehen live mit und tippen ihre Tipps ein.
//  Raten: 1. = 3 Pkt, 2. = 2 Pkt, danach 1 Pkt. Zeichner: +1 pro Treffer (max. 3).
// =====================================================================
import { getBegriffe, shuffle, clamp, esc, chip, findUnit, AI_FIELDS, answerBox, readAnswer } from '../../quiz/helpers.js';
import { closeEnough, isNear } from '../../ai.js';
import { timerPill } from '../../ui.js';
import { DrawPad, toolbar, maskWord } from '../../quiz/draw.js';

const T = (g) => g.turns[g.turn];
let pad = null; let padKey = '';
function getPad(g) {
  const k = g.run + '-' + g.turn;
  if (!pad) pad = new DrawPad();
  if (padKey !== k) { padKey = k; pad.reset(); }
  return pad;
}
const guessPts = (rank) => [3, 2][rank] ?? 1;

export default {
  id: 'montagsmaler', cat: 'party', name: 'Montagsmaler', icon: '🎨', minUnits: 2,
  short: 'Einer zeichnet, alle raten – live auf allen Geräten.',
  settings: [
    { key: 'per', label: 'Zeichen-Runden pro Spieler', type: 'number', default: 1, min: 1, max: 5 },
    { key: 'time', label: 'Zeit zum Zeichnen (Sek.)', type: 'number', default: 80, min: 30, max: 240 },
    ...AI_FIELDS.map((f) => (f.key === 'topic' ? { ...f, default: 'Gemischt', placeholder: 'z. B. Tiere, Urlaub, Weihnachten' } : f)),
    { key: 'custom', label: 'Eigene Begriffe (optional)', type: 'textarea', placeholder: 'Leuchtturm\nSchneemann', help: 'Ein Begriff pro Zeile.' }
  ],

  async setup(room, s, units) {
    const per = clamp(s.per, 1, 5);
    const order = shuffle(units.map((u) => u.id));
    const drawers = []; for (let r = 0; r < per; r++) drawers.push(...order);
    const words = shuffle(await getBegriffe(s, Math.min(40, drawers.length * 3)));
    const turns = drawers.map((d, i) => ({ d, opts: [0, 1, 2].map((k) => words[(i * 3 + k) % words.length].w) }));
    return { phase: 'choose', turn: 0, turns, time: clamp(s.time, 30, 240), points: Object.fromEntries(units.map((u) => [u.id, 0])) };
  },

  tick(room) {
    const g = room.quiz;
    if (g.phase !== 'draw') return;
    const t = T(g); const guessers = g.units.filter((u) => u.id !== t.d);
    const doneAll = guessers.every((u) => (g.hits || {})[u.id] !== undefined);
    if ((doneAll || room.now() >= g.deadline) && room.once(`rev-${g.run}-${g.turn}`)) { room.updateQuiz({ phase: 'reveal' }); return; }
    const frac = 1 - (g.deadline - room.now()) / (g.time * 1000);
    const level = frac > 0.75 ? 2 : frac > 0.45 ? 1 : 0;
    if (level > (g.hint || 0)) room.updateQuiz({ hint: level });
  },

  commands: {
    choose(room, cmd) {
      const g = room.quiz; const t = T(g);
      if (g.phase !== 'choose' || cmd.unit !== t.d) return;
      const w = t.opts[+cmd.data.i] || t.opts[0];
      room.updateQuiz({ phase: 'draw', word: w, deadline: room.now() + g.time * 1000, hint: 0, hits: null, feed: null, strokes: null });
    },
    guess(room, cmd) {
      const g = room.quiz; const u = cmd.unit; const t = T(g);
      if (g.phase !== 'draw' || !u || u === t.d || (g.hits || {})[u] !== undefined) return;
      const text = String(cmd.data.text || '').slice(0, 40).trim();
      if (!text) return;
      const ok = closeEnough(g.word, text);
      const feed = [...(g.feed || []), { u, t: ok ? '' : text, k: ok ? 'ok' : isNear(g.word, text) ? 'near' : 'no' }].slice(-8);
      const patch = { feed };
      if (ok) patch['hits/' + u] = Object.keys(g.hits || {}).length;
      room.updateQuiz(patch);
    },
    giveUp(room, cmd) { const g = room.quiz; if ((cmd.isHost || cmd.unit === T(g).d) && g.phase === 'draw' && room.once(`rev-${g.run}-${g.turn}`)) room.updateQuiz({ phase: 'reveal' }); },
    next(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'reveal' || !room.once(`next-${g.run}-${g.turn}`)) return;
      const points = { ...g.points }; const hits = g.hits || {}; const t = T(g);
      Object.entries(hits).forEach(([u, rank]) => { points[u] = (points[u] || 0) + guessPts(rank); });
      points[t.d] = (points[t.d] || 0) + Math.min(3, Object.keys(hits).length);
      if (g.turn >= g.turns.length - 1) {
        room.finishQuiz(g.units.map((u) => ({ unit: u, value: points[u.id] || 0, label: (points[u.id] || 0) + ' Pkt' })));
        return;
      }
      room.updateQuiz({ points, phase: 'choose', turn: g.turn + 1, word: null, hits: null, feed: null, strokes: null, hint: 0 });
    }
  },

  actions: {
    send(ctx) { const t = readAnswer(); if (t) ctx.room.command('quiz', 'guess', { text: t, run: ctx.g.run }); },
    dcolor(ctx, d) { getPad(ctx.g).color = d.c; },
    dsize(ctx, d) { getPad(ctx.g).size = +d.s; },
    dundo(ctx) { const id = getPad(ctx.g).undoId(); if (id) ctx.room.set('quiz/strokes/' + id, null); },
    dclear(ctx) { const p = getPad(ctx.g); p.reset(); ctx.room.set('quiz/strokes', null); }
  },

  view(ctx) {
    const { g, units } = ctx; const t = T(g);
    const U = (id) => findUnit(units, id);
    const drawer = U(t.d); const isDrawer = ctx.unit === t.d; const hits = g.hits || {};
    const score = `<div class="row wrap gap center-row">${units.map((u) => chip(u, (u.id === t.d ? ' ✏️' : hits[u.id] !== undefined ? ' ✅' : '') + ' · ⭐ ' + (g.points?.[u.id] || 0))).join('')}</div>`;
    const head = `<div class="row between w100"><span class="pill">Runde ${g.turn + 1} / ${g.turns.length}</span>${g.phase === 'draw' ? timerPill(g.deadline) : ''}</div>`;
    if (g.phase === 'choose') {
      return `<div class="stage-center">${head}<h2>✏️ ${chip(drawer)} zeichnet als Nächstes</h2>
        ${isDrawer ? `<p class="lead">Such dir einen Begriff aus (nur du siehst ihn):</p><div class="row wrap gap center-row">${t.opts.map((w, i) => `<button class="btn btn-primary big-btn" data-cmd="choose" data-i="${i}" data-key="${i + 1}">${esc(w)}</button>`).join('')}</div>`
          : '<p class="muted pulse">… sucht sich einen Begriff aus</p>'}${score}</div>`;
    }
    if (g.phase === 'reveal') {
      return `<div class="stage-center">${head}<h2>Der Begriff war: <span class="accent">${esc(g.word)}</span></h2>
        <div id="draw-host" class="draw-host" data-own></div>
        <div class="row wrap gap center-row">${Object.entries(hits).sort((a, b) => a[1] - b[1]).map(([u, r]) => chip(U(u), ` +${guessPts(r)}`)).join('') || '<span class="muted">Niemand hat’s erraten 😅</span>'}
          ${Object.keys(hits).length ? chip(drawer, ` ✏️ +${Math.min(3, Object.keys(hits).length)}`) : ''}</div>
        ${score}${ctx.isHost ? `<button class="btn btn-primary big-btn mt" data-cmd="next" data-key="Enter">${g.turn >= g.turns.length - 1 ? '🏁 Ergebnis' : 'Nächster Zeichner ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
    }
    const feed = (g.feed || []).map((f) => `<div class="feed-row ${f.k}">${chip(U(f.u))} ${f.k === 'ok' ? '<b>hat es erraten! 🎉</b>' : esc(f.t) + (f.k === 'near' ? ' <b>– knapp! 🔥</b>' : '')}</div>`).join('');
    let side;
    if (isDrawer) side = `<p class="lead">Dein Begriff: <b class="accent">${esc(g.word)}</b></p>${toolbar('data-qa', getPad(g))}
      <button class="btn btn-small btn-ghost" data-cmd="giveUp" data-confirm="Runde beenden?">⏭️ Aufgeben</button>`;
    else if (!ctx.unit) side = '<p class="muted">👀 Du schaust zu.</p>';
    else if (hits[ctx.unit] !== undefined) side = '<div class="banner banner-ok">✅ Richtig! Warte auf die anderen …</div>';
    else side = answerBox('data-qa', { placeholder: 'Was wird gezeichnet? Tippen + Enter …' }).replace(/data-qa="submitAnswer"/g, 'data-qa="send"').replace('data-enter-qa="submitAnswer"', 'data-enter-qa="send"').replace(/<button class="btn btn-ghost mic-btn"[^>]*>🎤<\/button>/, '');
    return `<div class="stage-center draw-stage">${head}
      <div class="draw-word">${isDrawer ? '✏️ Du zeichnest' : esc(maskWord(g.word, g.hint))} <small class="muted">(${[...g.word.replace(/ /g, '')].length} Buchstaben)</small></div>
      <div id="draw-host" class="draw-host" data-own></div>${side}
      <div class="feed">${feed}</div>${score}
      ${ctx.isHost && !isDrawer ? '<div class="host-bar">👑 <button class="btn btn-small" data-cmd="giveUp">⏩ Auflösen</button></div>' : ''}</div>`;
  },

  // nach jedem Neuzeichnen: Zeichenfläche einsetzen und Striche malen
  after(ctx, el) {
    const host = el && el.querySelector('#draw-host');
    if (!host) return;
    const g = ctx.g; const p = getPad(g);
    p.enabled = g.phase === 'draw' && ctx.unit === T(g).d;
    p.onStroke = (id, str) => ctx.room.set('quiz/strokes/' + id, str);
    p.mount(host);
    if (!p.enabled) p.local = {};
    p.render(g.strokes || {});
  }
};
