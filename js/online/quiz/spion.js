// =====================================================================
//  SPION – ONLINE
//  Alle sehen auf ihrem Gerät denselben geheimen Begriff – nur der
//  Spion nicht (er kennt höchstens die Kategorie). Reihum sagt jeder
//  EIN Wort dazu (Sprach-Chat). Dann wird geheim abgestimmt.
//  Wird der Spion enttarnt, darf er den Begriff raten – trifft er, gewinnt er trotzdem!
// =====================================================================
import { getBegriffe, shuffle, clamp, esc, chip, findUnit, AI_FIELDS } from '../../quiz/helpers.js';
import { closeEnough } from '../../ai.js';
import { timerPill } from '../../ui.js';

const R = (g) => g.rounds[g.idx];
export function spyVotes(g, voterIds) {
  const votes = g.votes || {}; const count = {};
  voterIds.forEach((p) => { const t = votes[p]; if (t) count[t] = (count[t] || 0) + 1; });
  const max = Math.max(0, ...Object.values(count));
  const top = Object.keys(count).filter((t) => count[t] === max && max > 0);
  return { count, top, caught: top.length === 1 && top[0] === R(g).spy };
}

export default {
  id: 'spion', cat: 'party', name: 'Spion', icon: '🕵️', minUnits: 3,
  short: 'Einer kennt den Begriff nicht. Findet den Spion – ohne zu viel zu verraten!',
  settings: [
    { key: 'rounds', label: 'Runden', type: 'number', default: 4, min: 1, max: 15 },
    { key: 'talk', label: 'Zeit zum Reden (Sek.)', type: 'number', default: 150, min: 30, max: 600 },
    { key: 'cat', label: 'Spion sieht die Kategorie', type: 'checkbox', default: true },
    ...AI_FIELDS.map((f) => (f.key === 'topic' ? { ...f, default: 'Alltag', placeholder: 'z. B. Urlaub, Tiere, Küche' } : f)),
    { key: 'custom', label: 'Eigene Begriffe (optional)', type: 'textarea', placeholder: 'Leuchtturm | Orte', help: 'Begriff | Kategorie' }
  ],

  async setup(room, s, units) {
    const n = clamp(s.rounds, 1, 15);
    const words = shuffle(await getBegriffe(s, n));
    let spies = shuffle(units.map((u) => u.id));
    const rounds = [];
    for (let i = 0; i < n; i++) {
      if (!spies.length) spies = shuffle(units.map((u) => u.id));
      const w = words[i % words.length];
      rounds.push({ w: w.w, c: w.c, spy: spies.pop(), order: shuffle(units.map((u) => u.id)) });
    }
    return { phase: 'roles', idx: 0, rounds, talk: clamp(s.talk, 30, 600), showCat: !!s.cat, points: Object.fromEntries(units.map((u) => [u.id, 0])) };
  },

  tick(room) {
    const g = room.quiz;
    const online = g.units.filter((u) => u.members.some((p) => room.player(p)?.online !== false));
    if (g.phase === 'roles' && online.every((u) => (g.ready || {})[u.id]) && room.once(`talk-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'talk', deadline: room.now() + g.talk * 1000 });
    if (g.phase === 'talk' && room.now() >= g.deadline && room.once(`vote-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'vote' });
    const voters = g.units.flatMap((u) => u.members).filter((p) => room.player(p)?.online !== false);
    if (g.phase === 'vote' && voters.every((p) => (g.votes || {})[p])) evalVotes(room);
  },

  commands: {
    ready(room, cmd) { const g = room.quiz; if (g.phase === 'roles' && cmd.unit) room.updateQuiz({ ['ready/' + cmd.unit]: true }); },
    toTalk(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'roles' && room.once(`talk-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'talk', deadline: room.now() + g.talk * 1000 }); },
    toVote(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'talk' && room.once(`vote-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'vote' }); },
    vote(room, cmd) {
      const g = room.quiz; const t = cmd.data.target;
      if (g.phase !== 'vote' || !cmd.unit || t === cmd.unit || !g.units.some((u) => u.id === t)) return;
      room.updateQuiz({ ['votes/' + cmd.from]: t });
    },
    evalNow(room, cmd) { if (cmd.isHost && room.quiz.phase === 'vote') evalVotes(room); },
    spyGuess(room, cmd) {
      const g = room.quiz; const r = R(g);
      if (g.phase !== 'guess' || cmd.unit !== r.spy || g.guess) return;
      const text = String(cmd.data.text || '').slice(0, 60);
      finishRound(room, closeEnough(r.w, text), text);
    },
    judgeGuess(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'guess') finishRound(room, cmd.data.ok === '1', '(Gastgeber)'); },
    next(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'result' || !room.once(`next-${g.run}-${g.idx}`)) return;
      if (g.idx >= g.rounds.length - 1) {
        room.finishQuiz(g.units.map((u) => ({ unit: u, value: g.points[u.id] || 0, label: (g.points[u.id] || 0) + ' Pkt' })));
        return;
      }
      room.updateQuiz({ phase: 'roles', idx: g.idx + 1, ready: null, votes: null, guess: null, outcome: null });
    }
  },

  actions: {
    flip(ctx) { ctx.local.show = ctx.local.showIdx === ctx.g.idx ? !ctx.local.show : true; ctx.local.showIdx = ctx.g.idx; },
    guess(ctx) {
      const el = document.getElementById('ans-input'); const t = el ? el.value.trim() : '';
      if (t) ctx.room.command('quiz', 'spyGuess', { text: t, run: ctx.g.run });
    }
  },

  view(ctx) {
    const { g, units } = ctx; const r = R(g);
    const U = (id) => findUnit(units, id);
    const isSpy = ctx.unit === r.spy;
    const seeAll = ctx.isHost && !ctx.hostPlays;
    const head = `<div class="row between w100"><span class="pill">Runde ${g.idx + 1} / ${g.rounds.length}</span>${g.phase === 'talk' ? timerPill(g.deadline) : ''}</div>`;
    const card = () => {
      if (!ctx.unit) return seeAll ? `<div class="spy-card"><small>Moderator-Ansicht</small><b>${esc(r.w)}</b><small>Spion: ${esc(U(r.spy)?.name)}</small></div>` : '<p class="muted">👀 Du schaust zu.</p>';
      if (!(ctx.local.show && ctx.local.showIdx === g.idx)) return `<button class="spy-card hidden-card" data-qa="flip">🂠<b>Karte antippen</b><small>Niemand darf mitgucken!</small></button>`;
      return isSpy
        ? `<button class="spy-card spy" data-qa="flip">🕵️<b>Du bist der SPION!</b><small>${g.showCat ? 'Kategorie: ' + esc(r.c) : 'Finde den Begriff heraus!'}</small><small>(antippen = verstecken)</small></button>`
        : `<button class="spy-card" data-qa="flip"><small>${esc(r.c)}</small><b>${esc(r.w)}</b><small>(antippen = verstecken)</small></button>`;
    };
    const order = `<div class="spy-order">${r.order.map((id, i) => `<span>${i + 1}. ${chip(U(id))}</span>`).join('')}</div>`;
    const score = `<div class="row wrap gap center-row mt">${units.map((u) => chip(u, ' ⭐ ' + (g.points?.[u.id] || 0))).join('')}</div>`;

    if (g.phase === 'roles') {
      const rd = g.ready || {};
      return `<div class="stage-center">${head}<p class="lead">Schau dir deine Karte an – heimlich!</p>${card()}
        ${ctx.unit ? (rd[ctx.unit] ? '<p class="banner banner-ok">✅ Bereit – warte auf die anderen</p>' : '<button class="btn btn-ok big-btn" data-cmd="ready" data-key="Enter">Ich hab’s gesehen ✅</button>') : ''}
        <div class="row wrap gap center-row mt">${units.map((u) => chip(u, rd[u.id] ? ' ✅' : ' ⏳')).join('')}</div>
        ${ctx.isHost ? '<div class="host-bar">👑 <button class="btn btn-small" data-cmd="toTalk">⏩ Weiter zum Reden</button></div>' : ''}</div>`;
    }
    if (g.phase === 'talk') {
      return `<div class="stage-center">${head}<h2>🗣️ Reihum sagt jeder EIN Wort zum Begriff</h2>
        <p class="muted">Nicht zu deutlich (sonst errät der Spion den Begriff) – aber auch nicht zu vage (sonst haltet ihr dich für den Spion)! Danach gern noch eine zweite Runde.</p>
        ${order}${card()}
        ${ctx.isHost ? '<div class="host-bar">👑 <button class="btn btn-primary" data-cmd="toVote" data-key="Enter">🗳️ Zur Abstimmung</button></div>' : ''}</div>`;
    }
    const voters = units.flatMap((u) => u.members);
    if (g.phase === 'vote') {
      const votes = g.votes || {}; const n = voters.filter((p) => votes[p]).length;
      return `<div class="stage-center">${head}<h2>🗳️ Wer ist der Spion?</h2>
        ${ctx.unit ? `<div class="vote-list">${units.filter((u) => u.id !== ctx.unit).map((u) => `<button class="vote-btn ${votes[ctx.pid] === u.id ? 'sel' : ''}" data-cmd="vote" data-target="${esc(u.id)}"><span>${votes[ctx.pid] === u.id ? '✅ ' : '🎯 '}${esc(u.avatar)} ${esc(u.name)}</span></button>`).join('')}</div>` : ''}
        <p class="mt">Abgestimmt: <b>${n} / ${voters.length}</b></p>
        ${ctx.isHost ? '<div class="host-bar">👑 <button class="btn btn-small" data-cmd="evalNow">🧮 Jetzt auswerten</button></div>' : ''}</div>`;
    }
    const { count } = spyVotes(g, voters);
    const tally = `<div class="row wrap gap center-row">${units.map((u) => chip(u, ` 🎯 ${count[u.id] || 0}`)).join('')}</div>`;
    if (g.phase === 'guess') {
      return `<div class="stage-center">${head}<h2>🎯 Erwischt! ${chip(U(r.spy))} ist der Spion!</h2>${tally}
        <p class="lead">Letzte Chance: Errät der Spion den Begriff, gewinnt er trotzdem!</p>
        ${isSpy ? `<div class="answer-box"><input id="ans-input" data-keep="spy" placeholder="Welcher Begriff war es?" data-enter-qa="guess"><button class="btn btn-ok" data-qa="guess">Raten ✅</button></div>` : '<p class="muted">⏳ Der Spion überlegt …</p>'}
        ${ctx.isHost ? `<div class="host-bar">👑 Hat er es (mündlich) erraten? <button class="btn btn-ok btn-small" data-cmd="judgeGuess" data-ok="1">Ja</button><button class="btn btn-bad btn-small" data-cmd="judgeGuess" data-ok="0">Nein</button></div>` : ''}</div>`;
    }
    const o = g.outcome || {};
    return `<div class="stage-center">${head}
      <div class="banner ${o.spyWins ? 'banner-bad' : 'banner-ok'} big-banner">${o.spyWins ? `🕵️ Der Spion ${chip(U(r.spy))} gewinnt!` : `🎉 Spion ${chip(U(r.spy))} enttarnt – die anderen gewinnen!`}</div>
      <p class="lead">Der Begriff war: <b>${esc(r.w)}</b>${o.guess ? ` · Spion riet: „${esc(o.guess)}“` : ''}</p>${tally}${score}
      ${ctx.isHost ? `<button class="btn btn-primary big-btn mt" data-cmd="next" data-key="Enter">${g.idx >= g.rounds.length - 1 ? '🏁 Ergebnis' : 'Nächste Runde ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
  }
};

function evalVotes(room) {
  const g = room.quiz;
  if (g.phase !== 'vote' || !room.once(`eval-${g.run}-${g.idx}`)) return;
  const { caught } = spyVotes(g, g.units.flatMap((u) => u.members));
  if (caught) room.updateQuiz({ phase: 'guess' });
  else finishRound(room, true, '', true);
}
function finishRound(room, spyWins, guess, notCaught = false) {
  const g = room.quiz; const r = R(g);
  if (!room.once(`fin-${g.run}-${g.idx}`)) return;
  const points = { ...g.points };
  if (spyWins) points[r.spy] = (points[r.spy] || 0) + 3;
  else g.units.forEach((u) => { if (u.id !== r.spy) points[u.id] = (points[u.id] || 0) + 2; });
  room.updateQuiz({ phase: 'result', points, outcome: { spyWins, guess: guess || '', notCaught } });
}
