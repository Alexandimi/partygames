// =====================================================================
//  WER IST SCHLAUER? – ONLINE (dein Original mit Joker & Voting)
//  KI-Modus: Wer dran ist, tippt oder spricht (🎤) auf SEINEM Gerät,
//  die KI bewertet, der Gastgeber kann mit einem Klick überstimmen.
//  Mündlich: laut antworten (Sprach-Chat), der Gastgeber bewertet.
//  Am Rundenende stimmt jeder GEHEIM auf seinem Gerät ab.
// =====================================================================
import { getQA, clamp, esc, chip, dots, findUnit, AI_FIELDS, ANSWER_FIELD, answerBox, readAnswer } from '../../quiz/helpers.js';
import { timerPill } from '../../ui.js';
import { aiJudge } from '../../ai.js';
import { micToInput } from '../../speech.js';

const alive = (g) => g.order.filter((id) => (g.lives[id] || 0) > 0);
function nextAlive(g, from) {
  const i = g.order.indexOf(from);
  for (let k = 1; k <= g.order.length; k++) { const c = g.order[(i + k) % g.order.length]; if (g.lives[c] > 0) return c; }
  return from;
}
const Q = (g) => g.questions[g.qi % g.questions.length];
const ans = (g, id) => (g.answers || {})[id] || [];
const prot = (g, id) => ans(g, id).length > 0 && ans(g, id).every((a) => a.ok);
const wrong = (g, id) => ans(g, id).filter((a) => !a.ok).length;
const votable = (g) => alive(g).filter((id) => !prot(g, id));
function voters(g) {
  const list = [];
  g.units.forEach((u) => {
    if (!(g.lives[u.id] > 0) || !votable(g).some((t) => t !== u.id)) return;
    u.members.forEach((pid) => list.push(pid));
  });
  return list;
}
function lose(g, id, patch) {
  const left = Math.max(0, g.lives[id] - 1);
  patch['lives/' + id] = left;
  if (left === 0) patch.outOrder = [...(g.outOrder || []), id];
}

// Antwort eintragen und weiter (Gastgeber)
function applyJudge(room, ok, extra = {}) {
  const g = room.quiz;
  if (!g || g.phase !== 'ask' || !room.once(`j-${g.run}-${g.qi}`)) return;
  const q = Q(g); const u = g.turn;
  const list = [...ans(g, u), { q: q.q, a: q.a, ok, given: extra.text || '' }];
  const asked = g.asked + 1;
  const patch = {
    ['answers/' + u]: list, asked, qi: g.qi + 1, lastJoker: null, showA: false, judging: null,
    last: { unit: u, i: list.length - 1, text: extra.text || '', ok, reason: extra.reason || '', by: extra.by || 'mensch', a: q.a }
  };
  const ng = { ...g, answers: { ...(g.answers || {}), [u]: list } };
  if (asked >= alive(g).length * g.perRound) {
    const a = alive(g);
    if (a.length === 2) {
      const [x, y] = a;
      const loser = wrong(ng, x) > wrong(ng, y) ? x : wrong(ng, y) > wrong(ng, x) ? y : null;
      if (loser) lose(g, loser, patch);
      Object.assign(patch, { phase: 'summary', summary: { loser, mode: 'duel' } });
    } else if (votable(ng).length <= 1) {
      Object.assign(patch, { phase: 'summary', summary: { loser: null, mode: 'skip' } });
    } else Object.assign(patch, { phase: 'vote', votes: null });
  } else {
    const owner = nextAlive(g, g.owner);
    Object.assign(patch, { turn: owner, owner, deadline: room.now() + g.timer * 1000 });
  }
  room.updateQuiz(patch);
}

export default {
  id: 'schlauer', name: 'Wer ist schlauer?', icon: '🧠', minUnits: 2,
  short: 'Reihum Wissensfragen, dann geheimes Voting: Wer war am dümmsten?',
  settings: [
    { key: 'lives', label: 'Start-Leben', type: 'number', default: 3, min: 1, max: 9 },
    { key: 'perRound', label: 'Fragen pro Spieler & Runde', type: 'number', default: 3, min: 1, max: 10 },
    { key: 'timer', label: 'Zeit pro Frage (Sek.)', type: 'number', default: 30, min: 5, max: 180 },
    ANSWER_FIELD,
    { key: 'joker', label: 'Joker (Frage zuschieben, 1x pro Spiel)', type: 'checkbox', default: true },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea', placeholder: 'Frage | Antwort', help: 'Alte Listen mit " - " gehen auch.' }
  ],

  async setup(room, s, units) {
    const order = units.map((u) => u.id);
    const timer = clamp(s.timer, 5, 180);
    const perRound = clamp(s.perRound, 1, 10);
    return {
      phase: 'ask', order, turn: order[0], owner: order[0], asked: 0, qi: 0, round: 1, showA: false, outOrder: [],
      lives: Object.fromEntries(order.map((id) => [id, clamp(s.lives, 1, 9)])),
      jokers: Object.fromEntries(order.map((id) => [id, !!s.joker])),
      perRound, timer, deadline: room.now() + timer * 1000,
      mode: s.answerMode === 'oral' ? 'oral' : 'ki',
      questions: await getQA(s, Math.min(40, units.length * perRound * 3 + 6))
    };
  },

  // Gastgeber: Zeit abgelaufen im KI-Modus = falsch
  tick(room) {
    const g = room.quiz;
    if (g.mode === 'ki' && g.phase === 'ask' && !g.judging && room.now() > g.deadline + 500) applyJudge(room, false, { text: '(Zeit abgelaufen)', by: 'regel' });
  },

  commands: {
    show(room, cmd) { if (cmd.isHost && room.quiz.phase === 'ask') room.updateQuiz({ showA: true }); },
    judge(room, cmd) { if (cmd.isHost) applyJudge(room, cmd.data.ok === '1', { text: cmd.data.ok === '1' ? '(mündlich richtig)' : '(mündlich falsch)', by: 'mensch' }); },
    // Antwort getippt/gesprochen → KI fragen (läuft im Browser des Gastgebers)
    answerText(room, cmd) {
      const g = room.quiz;
      const text = String(cmd.data.text || '').slice(0, 100).trim();
      if (g.mode !== 'ki' || g.phase !== 'ask' || g.judging || cmd.unit !== g.turn || !text) return;
      const qi = g.qi; const q = Q(g);
      room.updateQuiz({ judging: { text, by: cmd.from } });
      aiJudge({ question: q.q, correct: q.a, answer: text, alt: q.alt || [] }).then((res) => {
        const now = room.quiz;
        if (!now || now.phase !== 'ask' || now.qi !== qi) return;
        applyJudge(room, res.correct, { text, reason: res.reason, by: res.by });
      });
    },
    flipLast(room, cmd) {
      const g = room.quiz; const l = g.last;
      if (!cmd.isHost || !l || g.phase === 'summary' || !ans(g, l.unit)[l.i]) return;
      room.updateQuiz({ [`answers/${l.unit}/${l.i}/ok`]: !l.ok, 'last/ok': !l.ok, 'last/by': 'mensch', 'last/reason': 'vom Gastgeber überstimmt' });
    },
    skipQ(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'ask') room.updateQuiz({ qi: g.qi + 1, showA: false, judging: null, deadline: room.now() + g.timer * 1000 }); },
    passJoker(room, cmd) {
      const g = room.quiz; const u = cmd.unit; const t = cmd.data.target;
      if (g.phase !== 'ask' || u !== g.turn || !g.jokers[u] || g.lastJoker || g.judging || t === u || !(g.lives[t] > 0)) return;
      room.updateQuiz({ ['jokers/' + u]: false, turn: t, lastJoker: { from: u, to: t }, deadline: room.now() + g.timer * 1000 });
    },
    vote(room, cmd) {
      const g = room.quiz; const t = cmd.data.target;
      if (g.phase !== 'vote' || !voters(g).includes(cmd.from) || t === cmd.unit || !votable(g).includes(t)) return;
      room.updateQuiz({ ['votes/' + cmd.from]: t });
    },
    evalVotes(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'vote' || !room.once(`ev-${g.run}-${g.round}`)) return;
      const breakdown = {};
      Object.entries(g.votes || {}).forEach(([v, t]) => {
        breakdown[t] = breakdown[t] || { count: 0, voters: [] };
        breakdown[t].count++; breakdown[t].voters.push(room.player(v)?.name || '?');
      });
      let max = 0; let top = [];
      Object.entries(breakdown).forEach(([t, b]) => { if (b.count > max) { max = b.count; top = [t]; } else if (b.count === max) top.push(t); });
      const loser = top.length === 1 ? top[0] : null;
      const patch = { phase: 'summary', summary: { loser, mode: 'vote', breakdown } };
      if (loser) lose(g, loser, patch);
      room.updateQuiz(patch);
    },
    toggle(room, cmd) { const g = room.quiz; const u = cmd.data.unit; const i = +cmd.data.i; if (cmd.isHost && ans(g, u)[i] && g.phase !== 'summary') room.updateQuiz({ [`answers/${u}/${i}/ok`]: !ans(g, u)[i].ok }); },
    life(room, cmd) { const g = room.quiz; const u = cmd.data.unit; if (cmd.isHost && u in g.lives) room.updateQuiz({ ['lives/' + u]: Math.max(0, g.lives[u] + (+cmd.data.d || 0)) }); },
    nextRound(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'summary' || !room.once(`nr-${g.run}-${g.round}`)) return;
      if (alive(g).length <= 1) {
        const out = g.outOrder || [];
        room.finishQuiz(g.order.map((id) => ({ unit: room.quizUnit(id), value: g.lives[id] > 0 ? 1000 + g.lives[id] : out.indexOf(id), label: g.lives[id] > 0 ? '👑 Sieger' : 'ausgeschieden' })));
        return;
      }
      const owner = nextAlive(g, g.owner);
      room.updateQuiz({ phase: 'ask', answers: null, votes: null, summary: null, last: null, judging: null, asked: 0, round: g.round + 1, turn: owner, owner, lastJoker: null, showA: false, deadline: room.now() + g.timer * 1000 });
    }
  },

  actions: {
    jokerMenu(ctx) { ctx.local.jokerOpen = !ctx.local.jokerOpen; },
    submitAnswer(ctx) { const t = readAnswer(); if (t) ctx.room.command('quiz', 'answerText', { text: t, run: ctx.g.run }); },
    mic(ctx, d, el) { micToInput(el, document.getElementById('ans-input'), (t) => ctx.room.command('quiz', 'answerText', { text: t, run: ctx.g.run })); }
  },

  view(ctx) {
    const { g, units } = ctx;
    const U = (id) => findUnit(units, id);
    const dotRow = (id) => (ctx.isHost && g.phase !== 'summary'
      ? `<span class="dots">${ans(g, id).map((a, i) => `<button class="dot ${a.ok ? 'ok' : 'bad'}" data-cmd="toggle" data-unit="${esc(id)}" data-i="${i}" title="${esc(a.q)} → ${esc(a.a)} (antippen = umdrehen)"></button>`).join('')}${'<span class="dot"></span>'.repeat(Math.max(0, g.perRound - ans(g, id).length))}</span>`
      : dots(ans(g, id), g.perRound, id, false));
    const board = g.order.map((id) => `<div class="row between list-row ${g.lives[id] > 0 ? '' : 'faded'}">${chip(U(id), (prot(g, id) ? ' 🛡️' : '') + (id === ctx.unit ? ' (du)' : ''))}
      ${dotRow(id)}<b>${g.lives[id] > 0 ? '❤️ ' + g.lives[id] : '💀'}${g.jokers[id] ? ' 🃏' : ''}</b></div>`).join('');
    const l = g.last;
    const lastBanner = l && g.phase !== 'summary' ? `<div class="banner ${l.ok ? 'banner-ok' : 'banner-bad'} last-result">
      ${l.by === 'ki' ? '🤖' : l.by === 'offline' ? '⚠️' : '✔️'} ${esc(U(l.unit)?.name)}${l.text ? `: „${esc(l.text)}“` : ''} → <b>${l.ok ? 'richtig' : 'falsch'}</b>
      ${l.reason ? `<small>(${esc(l.reason)})</small>` : ''} · Lösung: <b>${esc(l.a)}</b>
      ${ctx.isHost ? `<button class="btn btn-small" data-cmd="flipLast">${l.ok ? '👎 doch falsch' : '👍 doch richtig'}</button>` : ''}</div>` : '';

    if (g.phase === 'ask') {
      const q = Q(g); const j = g.lastJoker;
      const myTurn = g.turn === ctx.unit;
      const see = g.mode === 'oral' && (g.showA || (ctx.isHost && !ctx.hostPlays));
      let mine = '';
      if (g.mode === 'ki') {
        if (g.judging) mine = `<div class="banner">🤖 „${esc(g.judging.text)}“ wird geprüft …</div>`;
        else if (myTurn) mine = answerBox('data-qa', { placeholder: 'Deine Antwort (tippen oder 🎤) …' });
        else mine = `<p class="muted">⏳ ${esc(U(g.turn).name)} antwortet …</p>`;
      }
      let joker = '';
      if (myTurn && g.jokers[ctx.unit] && !j && !g.judging) {
        joker = ctx.local.jokerOpen
          ? `<div class="row wrap gap center-row">${alive(g).filter((id) => id !== ctx.unit).map((id) => `<button class="btn btn-ghost" data-cmd="passJoker" data-target="${esc(id)}">👉 ${esc(U(id).name)}</button>`).join('')}
             <button class="btn btn-small" data-qa="jokerMenu">Abbrechen</button></div>`
          : '<button class="btn btn-ghost" data-qa="jokerMenu">🃏 Joker: Frage zuschieben</button>';
      }
      let host = '';
      if (ctx.isHost) {
        host = `<div class="host-bar">👑
          ${g.mode === 'oral' && !see ? '<button class="btn btn-primary" data-cmd="show" data-key="Enter">👁 Antwort für alle aufdecken</button>' : ''}
          ${g.mode === 'oral' && see ? `<button class="btn btn-ok big-btn" data-cmd="judge" data-ok="1" data-key="1">✅ Richtig (1)</button><button class="btn btn-bad big-btn" data-cmd="judge" data-ok="0" data-key="2">❌ Falsch (2)</button>` : ''}
          <button class="btn btn-small" data-cmd="skipQ">⏭️ Andere Frage</button>
          <details><summary>Leben</summary>${g.order.map((id) => `<span class="row gap-s">${esc(U(id).name)} <button class="btn btn-small" data-cmd="life" data-unit="${esc(id)}" data-d="-1">−</button><button class="btn btn-small" data-cmd="life" data-unit="${esc(id)}" data-d="1">+</button></span>`).join('')}</details></div>`;
      }
      return `<div class="stage-center">
        <div class="row between w100"><span class="pill">Runde ${g.round} · Frage ${g.asked + 1} / ${alive(g).length * g.perRound}</span>${!g.showA && !g.judging ? timerPill(g.deadline) : ''}</div>
        ${lastBanner}
        ${j ? `<div class="banner">🃏 ${esc(U(j.from).name)} schiebt die Frage zu ${esc(U(j.to).name)}!</div>` : ''}
        <p class="lead">${myTurn ? '🟢 <b>Du bist dran</b>' + (g.mode === 'oral' ? ' – antworte laut!' : '!') : 'Am Zug: ' + chip(U(g.turn))}</p>
        <div class="big-q">${esc(q.q)}</div>
        ${see ? `<div class="solution">Antwort: <b>${esc(q.a)}</b></div>` : ''}
        ${mine}${joker}${host}<div class="w100 mt">${board}</div></div>`;
    }

    if (g.phase === 'vote') {
      const v = voters(g); const votes = g.votes || {};
      const n = v.filter((p) => votes[p]).length;
      let mine;
      if (!v.includes(ctx.pid)) mine = '<p class="muted">🛡️ Du stimmst diesmal nicht ab.</p>';
      else {
        mine = `<div class="vote-list">${votable(g).filter((id) => id !== ctx.unit).map((id) =>
          `<button class="vote-btn ${votes[ctx.pid] === id ? 'sel' : ''}" data-cmd="vote" data-target="${esc(id)}"><span>${votes[ctx.pid] === id ? '✅ ' : '🎯 '}${esc(U(id).name)}</span>${dots(ans(g, id), g.perRound, id, false)}</button>`).join('')}</div>
          <p class="muted small">Geheim – nur du siehst deine Wahl. Ändern geht, bis ausgewertet wird.</p>`;
      }
      const all = n >= v.length && v.length > 0;
      return `<div class="stage-center">${lastBanner}<h1>🗳️ VOTING</h1><p class="lead">Wer hatte die schlechtesten Antworten?</p>
        ${mine}
        <p class="mt">Abgestimmt: <b>${n} / ${v.length}</b> ${v.map((p) => `<span class="pill ${votes[p] ? 'pill-ok' : ''}">${esc(ctx.room.player(p)?.name || '?')} ${votes[p] ? '✅' : '⏳'}</span>`).join(' ')}</p>
        ${ctx.isHost ? `<div class="host-bar">👑 <button class="btn ${all ? 'btn-bad' : 'btn-ghost'}" data-cmd="evalVotes" ${all ? 'data-key="Enter"' : 'data-confirm="Noch nicht alle haben abgestimmt. Trotzdem auswerten?"'}>🧮 Stimmen auswerten</button></div>` : ''}
        <div class="w100 mt">${board}</div></div>`;
    }

    const sm = g.summary || {};
    const loser = U(sm.loser);
    const text = loser ? `${chip(loser)} verliert ein Leben! <b>−1 ❤️</b>` : sm.mode === 'skip' ? 'Fast alle waren fehlerfrei – niemand verliert ein Leben 🛡️' : 'Gleichstand – niemand verliert ein Leben 🛡️';
    const br = Object.entries(sm.breakdown || {}).map(([t, b]) => `<div class="row between list-row">${chip(U(t))}<span>🎯 ${b.count} Stimme(n): ${esc((b.voters || []).join(', '))}</span></div>`).join('');
    return `<div class="stage-center"><h1>📊 Zwischenstand</h1><div class="banner ${loser ? 'banner-bad' : 'banner-ok'}">${text}</div>${br}
      <div class="w100 mt">${board}</div>
      ${ctx.isHost ? `<button class="btn btn-primary big-btn mt" data-cmd="nextRound" data-key="Enter">${alive(g).length <= 1 ? '🏁 Ergebnis' : 'Nächste Runde ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
  }
};
