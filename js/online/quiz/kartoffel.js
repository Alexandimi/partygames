// =====================================================================
//  HEISSE KARTOFFEL – ONLINE
//  KI-Modus: Wer die Kartoffel hat, tippt oder spricht (🎤) die Antwort
//  auf seinem Gerät. Richtig → sie springt weiter. Falsch → nochmal!
//  Mündlich: laut antworten (Sprach-Chat), der Gastgeber drückt "Richtig".
//  Wann sie explodiert, weiß niemand.
// =====================================================================
import { getQA, shuffle, randInt, clamp, esc, chip, findUnit, AI_FIELDS, ANSWER_FIELD, answerBox, readAnswer } from '../../quiz/helpers.js';
import { aiJudge } from '../../ai.js';
import { micToInput } from '../../speech.js';

const alive = (g) => g.order.filter((id) => (g.lives[id] || 0) > 0);
function nextAlive(g, from) {
  const i = g.order.indexOf(from);
  for (let k = 1; k <= g.order.length; k++) { const c = g.order[(i + k) % g.order.length]; if (g.lives[c] > 0) return c; }
  return from;
}
const Q = (g) => g.questions[g.qi % g.questions.length];
const fuse = (g, room) => room.now() + randInt(g.fuseMin, g.fuseMax) * 1000;
const passPatch = (g, extra = {}) => ({ holder: nextAlive(g, g.holder), qi: g.qi + 1, passes: g.passes + 1, showA: false, judging: null, lastJoker: false, ...extra });

export default {
  id: 'kartoffel', name: 'Heiße Kartoffel', icon: '🥔', minUnits: 2,
  short: 'Richtig antworten und weitergeben, bevor sie explodiert!',
  settings: [
    { key: 'lives', label: 'Start-Leben', type: 'number', default: 3, min: 1, max: 9 },
    { key: 'jokers', label: 'Joker (ohne Antwort weiterwerfen)', type: 'number', default: 1, min: 0, max: 5 },
    { key: 'fuseMin', label: 'Zünder min. (Sek.)', type: 'number', default: 20, min: 5, max: 120 },
    { key: 'fuseMax', label: 'Zünder max. (Sek.)', type: 'number', default: 60, min: 5, max: 180 },
    ANSWER_FIELD,
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea', placeholder: 'Frage | Antwort', help: 'Alte Listen mit " - " gehen auch.' }
  ],

  async setup(room, s, units) {
    const order = shuffle(units.map((u) => u.id));
    const g = {
      phase: 'running', order, holder: order[0], qi: 0, round: 1, passes: 0, showA: false, outOrder: [],
      lives: Object.fromEntries(order.map((id) => [id, clamp(s.lives, 1, 9)])),
      jokers: Object.fromEntries(order.map((id) => [id, clamp(s.jokers, 0, 5)])),
      mode: s.answerMode === 'oral' ? 'oral' : 'ki',
      questions: await getQA(s, 40), fuseMin: clamp(s.fuseMin, 5, 120)
    };
    g.fuseMax = Math.max(g.fuseMin, clamp(s.fuseMax, 5, 180));
    g.explodeAt = fuse(g, room);
    return g;
  },

  tick(room) {
    const g = room.quiz;
    if (g.phase !== 'running' || room.now() < g.explodeAt || !room.once(`boom-${g.run}-${g.round}`)) return;
    const h = g.holder; const left = Math.max(0, g.lives[h] - 1);
    room.updateQuiz({ phase: 'boom', judging: null, ['lives/' + h]: left, outOrder: left === 0 ? [...(g.outOrder || []), h] : (g.outOrder || []), boom: h });
  },

  commands: {
    correct(room, cmd) {
      const g = room.quiz;
      if (cmd.isHost && g.phase === 'running' && +cmd.data.p === g.passes) room.updateQuiz(passPatch(g, { last: g.mode === 'ki' ? { unit: g.holder, text: '', ok: true, reason: 'vom Gastgeber überstimmt', by: 'mensch' } : null }));
    },
    newq(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'running' && +cmd.data.q === g.qi) room.updateQuiz({ qi: g.qi + 1, showA: false, last: null, judging: null }); },
    show(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'running') room.updateQuiz({ showA: true }); },
    joker(room, cmd) {
      const g = room.quiz; const u = cmd.unit;
      if (g.phase === 'running' && u === g.holder && g.jokers[u] > 0 && !g.judging && +cmd.data.p === g.passes) {
        room.updateQuiz({ ...passPatch(g, { lastJoker: true, last: null }), ['jokers/' + u]: g.jokers[u] - 1 });
      }
    },
    // getippte/gesprochene Antwort → KI prüft (im Browser des Gastgebers)
    answerText(room, cmd) {
      const g = room.quiz;
      const text = String(cmd.data.text || '').slice(0, 100).trim();
      if (g.mode !== 'ki' || g.phase !== 'running' || g.judging || cmd.unit !== g.holder || !text) return;
      const passes = g.passes; const q = Q(g); const holder = g.holder;
      room.updateQuiz({ judging: { text, by: cmd.from } });
      aiJudge({ question: q.q, correct: q.a, answer: text, alt: q.alt || [] }).then((res) => {
        const now = room.quiz;
        if (!now || now.phase !== 'running' || now.passes !== passes) return;
        const last = { unit: holder, text, ok: res.correct, reason: res.reason, by: res.by };
        room.updateQuiz(res.correct ? passPatch(now, { last }) : { judging: null, last });
      });
    },
    life(room, cmd) { const g = room.quiz; const u = cmd.data.unit; if (cmd.isHost && u in g.lives) room.updateQuiz({ ['lives/' + u]: Math.max(0, g.lives[u] + (+cmd.data.d || 0)) }); },
    nextRound(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'boom' || !room.once(`nr-${g.run}-${g.round}`)) return;
      if (alive(g).length <= 1) {
        const out = g.outOrder || [];
        room.finishQuiz(g.order.map((id) => ({ unit: room.quizUnit(id), value: g.lives[id] > 0 ? 1000 + g.lives[id] : out.indexOf(id), label: g.lives[id] > 0 ? '❤️ ' + g.lives[id] + ' übrig' : 'ausgeschieden' })));
        return;
      }
      const holder = g.lives[g.boom] > 0 ? g.boom : nextAlive(g, g.boom);
      room.updateQuiz({ phase: 'running', holder, round: g.round + 1, qi: g.qi + 1, boom: null, last: null, judging: null, showA: false, explodeAt: fuse({ ...g }, room) });
    }
  },

  actions: {
    submitAnswer(ctx) { const t = readAnswer(); if (t) ctx.room.command('quiz', 'answerText', { text: t, run: ctx.g.run }); },
    mic(ctx, d, el) { micToInput(el, document.getElementById('ans-input'), (t) => ctx.room.command('quiz', 'answerText', { text: t, run: ctx.g.run })); }
  },

  view(ctx) {
    const { g, units } = ctx;
    const U = (id) => findUnit(units, id);
    const row = g.order.map((id) => `<span class="${g.lives[id] > 0 ? '' : 'faded'}">${chip(U(id), ' ' + (g.lives[id] > 0 ? '❤️'.repeat(Math.min(g.lives[id], 9)) : '💀') + (g.jokers[id] ? ' 🃏' + g.jokers[id] : ''))}</span>`).join('');
    if (g.phase === 'boom') {
      const hit = g.boom === ctx.unit;
      return `<div class="stage-center boom"><div class="huge">💥</div><h1>BOOM!</h1>
        <p class="lead">${chip(U(g.boom))} hatte die Kartoffel und verliert ein Leben!${hit ? ' (Das bist du!)' : ''}</p>
        <p>Die Frage war: ${esc(Q(g).q)} → <b>${esc(Q(g).a)}</b></p>
        <div class="row wrap gap center-row">${row}</div>
        ${ctx.isHost ? `<button class="btn btn-primary big-btn mt" data-cmd="nextRound" data-key="Enter">${alive(g).length <= 1 ? '🏁 Ergebnis' : 'Nächste Runde ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
    }
    const mine = g.holder === ctx.unit;
    const l = g.last;
    const banner = l ? `<div class="banner ${l.ok ? 'banner-ok' : 'banner-bad'}">${l.by === 'ki' ? '🤖' : '✔️'} ${esc(U(l.unit)?.name)}${l.text ? `: „${esc(l.text)}“` : ''} → <b>${l.ok ? 'richtig – weiter!' : 'falsch, nochmal!'}</b> ${l.reason ? `<small>(${esc(l.reason)})</small>` : ''}</div>` : '';
    let answer = '';
    if (g.mode === 'ki') {
      if (g.judging) answer = `<div class="banner">🤖 „${esc(g.judging.text)}“ wird geprüft …</div>`;
      else if (mine) answer = answerBox('data-qa', { placeholder: 'Schnell! Antwort tippen oder 🎤 …' });
    }
    const seeAnswer = g.mode === 'oral' && (g.showA || (ctx.isHost && !ctx.hostPlays));
    let host = '';
    if (ctx.isHost) {
      host = `<div class="host-bar">👑 <button class="btn ${g.mode === 'ki' ? 'btn-ghost' : 'btn-ok big-btn'}" data-cmd="correct" data-p="${g.passes}" ${g.mode === 'oral' ? 'data-key="Enter"' : ''}>${g.mode === 'ki' ? '👍 Überstimmen: doch richtig → weiter' : '✅ Richtig → weiter'}</button>
        <button class="btn btn-ghost" data-cmd="newq" data-q="${g.qi}">🔄 Neue Frage</button>
        ${g.mode === 'oral' && !g.showA && ctx.hostPlays ? '<button class="btn btn-small" data-cmd="show">👁 Antwort für alle aufdecken</button>' : ''}
        <details><summary>Leben</summary>${g.order.map((id) => `<span class="row gap-s">${esc(U(id).name)} <button class="btn btn-small" data-cmd="life" data-unit="${esc(id)}" data-d="-1">−</button><button class="btn btn-small" data-cmd="life" data-unit="${esc(id)}" data-d="1">+</button></span>`).join('')}</details></div>`;
    }
    return `<div class="stage-center ${mine ? 'hot' : ''}">
      <span class="pill">Runde ${g.round}${g.lastJoker ? ' · 🃏 Joker!' : ''}</span>
      <div class="potato">🥔</div>
      <p class="lead">${mine ? `🔥 <b>DU</b> hast die Kartoffel – ${g.mode === 'ki' ? 'antworte schnell!' : 'antworte laut!'}` : 'Die Kartoffel hat: ' + chip(U(g.holder))}</p>
      <div class="big-q">${esc(Q(g).q)}</div>
      ${banner}${answer}
      ${seeAnswer ? `<div class="solution">Antwort: <b>${esc(Q(g).a)}</b></div>` : ''}
      ${mine && g.jokers[ctx.unit] > 0 && !g.judging ? `<button class="btn btn-primary" data-cmd="joker" data-p="${g.passes}" ${g.mode === 'oral' ? 'data-key=" "' : ''}>🃏 Weiterwerfen (${g.jokers[ctx.unit]} übrig)</button>` : ''}
      <div class="row wrap gap center-row mt">${row}</div>${host}</div>`;
  }
};
