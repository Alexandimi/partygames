// =====================================================================
//  WER IST SCHLAUER?  (dein Original mit Joker & Voting – auf einem Gerät)
//  Antworten:
//   • KI-Modus: Wer dran ist, tippt oder spricht (🎤) die Antwort → KI bewertet.
//     Liegt die KI daneben: "doch richtig/falsch" drücken.
//   • Mündlich: laut antworten, Lösung aufdecken, Richtig/Falsch tippen.
//  Am Rundenende: Abstimmung, wer am schlechtesten war.
//   • geheim: Gerät wird reihum weitergegeben  • offen: Stimmen eintippen
//  Wer alles richtig hat, ist geschützt. Bei 2 Übrigen zählen die Fehler.
// =====================================================================
import { getQA, clamp, esc, chip, dots, findUnit, AI_FIELDS, ANSWER_FIELD, answerBox, readAnswer } from './helpers.js';
import { modal, timerPill } from '../ui.js';
import { aiJudge } from '../ai.js';
import { micToInput } from '../speech.js';

export default {
  id: 'schlauer', name: 'Wer ist schlauer?', icon: '🧠', minUnits: 2,
  short: 'Reihum Wissensfragen, dann Voting: Wer war am dümmsten?',
  settings: [
    { key: 'lives', label: 'Start-Leben', type: 'number', default: 3, min: 1, max: 9 },
    { key: 'perRound', label: 'Fragen pro Spieler & Runde', type: 'number', default: 3, min: 1, max: 10 },
    { key: 'timer', label: 'Zeit pro Frage (Sek., 0 = ohne)', type: 'number', default: 30, min: 0, max: 180 },
    ANSWER_FIELD,
    { key: 'vote', label: 'Abstimmung', type: 'select', default: 'geheim', options: [['geheim', 'Geheim (Gerät weiterreichen)'], ['offen', 'Offen (Stimmen eintippen)']] },
    { key: 'joker', label: 'Joker (Frage zuschieben, 1x pro Spiel)', type: 'checkbox', default: true },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea',
      placeholder: 'Frage | Antwort\nWie viele Tage hat ein Schaltjahr? | 366', help: 'Eine Frage pro Zeile. Alte Listen mit " - " gehen auch.' }
  ],

  async create({ units, players, settings: s, finish, sfx }) {
    const timer = clamp(s.timer, 0, 180);
    const perRound = clamp(s.perRound, 1, 10);
    const questions = await getQA(s, Math.min(40, units.length * perRound * 3 + 6));
    const g = {
      order: units.map((u) => u.id), lives: {}, jokers: {}, answers: {}, outOrder: [],
      turn: units[0].id, owner: units[0].id, asked: 0, qi: 0, round: 1,
      phase: 'ask', showSol: false, deadline: 0, lastJoker: null,
      votes: {}, voterIdx: 0, tally: {}, summary: null, voteMode: s.vote === 'offen' ? 'offen' : 'geheim',
      mode: s.answerMode === 'oral' ? 'oral' : 'ki', judging: false, last: null, dirty: false
    };
    units.forEach((u) => { g.lives[u.id] = clamp(s.lives, 1, 9); g.jokers[u.id] = !!s.joker; });

    const U = (id) => findUnit(units, id);
    const pname = (pid) => players.find((p) => p.id === pid)?.name || '?';
    const alive = () => g.order.filter((id) => g.lives[id] > 0);
    const nextAlive = (from) => {
      const i = g.order.indexOf(from);
      for (let k = 1; k <= g.order.length; k++) { const c = g.order[(i + k) % g.order.length]; if (g.lives[c] > 0) return c; }
      return from;
    };
    const question = () => questions[g.qi % questions.length];
    const ans = (id) => g.answers[id] || [];
    const isProtected = (id) => ans(id).length > 0 && ans(id).every((a) => a.ok);
    const wrong = (id) => ans(id).filter((a) => !a.ok).length;
    const votable = () => alive().filter((id) => !isProtected(id));
    const voters = () => {
      const list = [];
      units.forEach((u) => {
        if (!(g.lives[u.id] > 0) || !votable().some((t) => t !== u.id)) return;
        u.members.forEach((pid) => list.push({ pid, unit: u.id }));
      });
      return list;
    };
    const newQ = () => { g.showSol = false; g.deadline = timer ? Date.now() + timer * 1000 : 0; };
    newQ();

    function loseLife(id) {
      g.lives[id] = Math.max(0, g.lives[id] - 1);
      if (g.lives[id] === 0) g.outOrder.push(id);
      sfx.bad();
    }
    function endRound() {
      const a = alive();
      if (a.length === 2) {
        const [x, y] = a;
        const loser = wrong(x) > wrong(y) ? x : wrong(y) > wrong(x) ? y : null;
        if (loser) loseLife(loser);
        g.summary = { loser, mode: 'duel' }; g.phase = 'summary';
      } else if (votable().length <= 1) {
        g.summary = { loser: null, mode: 'skip' }; g.phase = 'summary';
      } else {
        g.votes = {}; g.voterIdx = 0; g.tally = {};
        g.phase = g.voteMode === 'offen' ? 'tally' : 'pass';
      }
    }
    // Antwort eintragen und zum Nächsten weitergehen
    function record(ok, extra = {}) {
      const Q = question();
      const u = g.turn;
      g.answers[u] = [...ans(u), { q: Q.q, a: Q.a, ok, given: extra.text || '' }];
      if (extra.text !== undefined) g.last = { unit: u, i: g.answers[u].length - 1, text: extra.text, ok, reason: extra.reason || '', by: extra.by || 'ki', a: Q.a };
      ok ? sfx.coin() : sfx.bad();
      g.asked++; g.qi++; g.lastJoker = null;
      if (g.asked >= alive().length * perRound) endRound();
      else { g.owner = nextAlive(g.owner); g.turn = g.owner; newQ(); }
    }
    async function submit(text) {
      if (g.phase !== 'ask' || g.judging) return;
      g.judging = true;
      const Q = question(); const qi = g.qi;
      const res = await aiJudge({ question: Q.q, correct: Q.a, answer: text, alt: Q.alt || [] });
      g.judging = false;
      if (g.phase !== 'ask' || g.qi !== qi) return;
      record(res.correct, { text: text || '(keine Antwort)', reason: res.reason, by: res.by });
      g.dirty = true;
    }
    function evaluate() {
      const breakdown = {};
      if (g.phase === 'tally') {
        Object.entries(g.tally).forEach(([t, c]) => { if (c > 0) breakdown[t] = { count: c, voters: [] }; });
      } else {
        Object.entries(g.votes).forEach(([pid, t]) => {
          breakdown[t] = breakdown[t] || { count: 0, voters: [] };
          breakdown[t].count++; breakdown[t].voters.push(pname(pid));
        });
      }
      let max = 0; let top = [];
      Object.entries(breakdown).forEach(([t, b]) => { if (b.count > max) { max = b.count; top = [t]; } else if (b.count === max) top.push(t); });
      const loser = top.length === 1 ? top[0] : null;
      if (loser) loseLife(loser);
      g.summary = { loser, mode: 'vote', breakdown };
      g.phase = 'summary';
    }

    const board = () => g.order.map((id) => `<div class="row between list-row ${g.lives[id] > 0 ? '' : 'faded'}">
      ${chip(U(id), isProtected(id) ? ' 🛡️' : '')}${dots(ans(id), perRound, id)}<b>${g.lives[id] > 0 ? '❤️ ' + g.lives[id] : '💀'}${g.jokers[id] ? ' 🃏' : ''}</b></div>`).join('');
    // Ergebnis der letzten Antwort (mit Überstimmen-Knopf)
    const lastBanner = () => {
      const l = g.last;
      if (!l || g.phase === 'summary') return '';
      return `<div class="banner ${l.ok ? 'banner-ok' : 'banner-bad'} last-result">
        ${l.by === 'ki' ? '🤖' : l.by === 'offline' ? '⚠️' : '✔️'} ${esc(U(l.unit)?.name)}: „${esc(l.text)}“ → <b>${l.ok ? 'richtig' : 'falsch'}</b>
        ${l.reason ? `<small>(${esc(l.reason)})</small>` : ''} · Lösung: <b>${esc(l.a)}</b>
        <button class="btn btn-small" data-act="flipLast">${l.ok ? '👎 doch falsch' : '👍 doch richtig'}</button></div>`;
    };

    return {
      tick() {
        if (g.dirty) { g.dirty = false; return true; }
        if (g.mode === 'ki' && g.phase === 'ask' && g.deadline && Date.now() > g.deadline && !g.judging) {
          record(false, { text: '(Zeit abgelaufen)', reason: '', by: 'regel' });
          return true;
        }
        return false;
      },
      on(act, d, el) {
        if (act === 'detail') {
          const a = ans(d.unit)[+d.i];
          if (!a) return;
          modal(`<h3>${esc(U(d.unit)?.name)} – Frage ${+d.i + 1}</h3><p class="muted">${a.ok ? 'Richtig ✅' : 'Falsch ❌'}</p>
            <p><b>Frage:</b> ${esc(a.q)}</p><p><b>Lösung:</b> ${esc(a.a)}</p>${a.given ? `<p><b>Gegeben:</b> ${esc(a.given)}</p>` : ''}
            ${g.phase !== 'summary' ? `<div class="grid2 mt"><button class="btn btn-ok" data-act="toggle" data-unit="${esc(d.unit)}" data-i="${d.i}" data-ok="1" data-close>✅ Zu Richtig</button>
            <button class="btn btn-bad" data-act="toggle" data-unit="${esc(d.unit)}" data-i="${d.i}" data-ok="0" data-close>❌ Zu Falsch</button></div>` : ''}`);
          return;
        }
        if (act === 'toggle' && ans(d.unit)[+d.i]) ans(d.unit)[+d.i].ok = d.ok === '1';
        if (act === 'flipLast' && g.last && g.phase !== 'summary') {
          const a = ans(g.last.unit)[g.last.i];
          if (a) { a.ok = !a.ok; g.last.ok = a.ok; g.last.by = 'mensch'; g.last.reason = 'überstimmt'; }
        }
        if (act === 'life') { g.lives[d.unit] = Math.max(0, g.lives[d.unit] + (+d.d)); }
        if (g.phase === 'ask') {
          if (act === 'sol') g.showSol = true;
          if (act === 'skip') { g.qi++; newQ(); }
          if (act === 'joker' && g.jokers[g.turn] && !g.lastJoker) g.phase = 'joker';
          if (act === 'judge' && g.showSol) record(d.ok === '1', { text: d.ok === '1' ? '(mündlich richtig)' : '(mündlich falsch)', by: 'mensch' });
          if (act === 'submitAnswer') submit(readAnswer());
          if (act === 'mic' && el) micToInput(el, document.getElementById('ans-input'), (t) => submit(t));
        } else if (g.phase === 'joker') {
          if (act === 'jokerTo') { g.jokers[g.turn] = false; g.lastJoker = { from: g.turn, to: d.target }; g.turn = d.target; g.phase = 'ask'; newQ(); }
          if (act === 'cancel') g.phase = 'ask';
        } else if (g.phase === 'pass') {
          if (act === 'ready') g.phase = 'pick';
          if (act === 'openVote') { g.voteMode = 'offen'; g.phase = 'tally'; }
        } else if (g.phase === 'pick') {
          if (act === 'vote') {
            const v = voters()[g.voterIdx];
            g.votes[v.pid] = d.target;
            g.voterIdx++;
            if (g.voterIdx >= voters().length) evaluate(); else g.phase = 'pass';
          }
        } else if (g.phase === 'tally') {
          if (act === 'count') g.tally[d.unit] = Math.max(0, (g.tally[d.unit] || 0) + (+d.d));
          if (act === 'eval') evaluate();
        } else if (g.phase === 'summary' && act === 'next') {
          if (alive().length <= 1) {
            finish(g.order.map((id) => ({ unit: U(id), value: g.lives[id] > 0 ? 1000 + g.lives[id] : g.outOrder.indexOf(id), label: g.lives[id] > 0 ? '👑 Sieger' : 'ausgeschieden' })));
            return;
          }
          g.answers = {}; g.asked = 0; g.round++; g.summary = null; g.lastJoker = null; g.last = null;
          g.owner = nextAlive(g.owner); g.turn = g.owner; g.phase = 'ask'; newQ();
        }
      },

      render() {
        if (g.phase === 'ask' || g.phase === 'joker') {
          const Q = question();
          const j = g.lastJoker;
          let ctrl;
          if (g.phase === 'joker') {
            ctrl = `<p>Wem schiebst du die Frage zu?</p><div class="row wrap gap center-row">${alive().filter((id) => id !== g.turn).map((id) =>
              `<button class="btn btn-ghost" data-act="jokerTo" data-target="${esc(id)}">👉 ${esc(U(id).name)}</button>`).join('')}
              <button class="btn btn-small" data-act="cancel">Abbrechen</button></div>`;
          } else if (g.mode === 'ki') {
            ctrl = `${answerBox('data-act', { busy: g.judging, placeholder: U(g.turn).name + ', deine Antwort …' })}
              <div class="row wrap gap center-row">${g.jokers[g.turn] && !j ? '<button class="btn btn-ghost" data-act="joker">🃏 Joker: zuschieben</button>' : ''}
              <button class="btn btn-small" data-act="skip">⏭️ Andere Frage</button></div>`;
          } else if (!g.showSol) {
            ctrl = `<div class="row wrap gap center-row"><button class="btn btn-primary big-btn" data-act="sol">👁 Antwort aufdecken</button>
              ${g.jokers[g.turn] && !j ? '<button class="btn btn-ghost" data-act="joker">🃏 Joker: zuschieben</button>' : ''}
              <button class="btn btn-small" data-act="skip">⏭️ Andere Frage</button></div>`;
          } else {
            ctrl = `<div class="solution">Richtig ist: <b>${esc(Q.a)}</b></div>
              <div class="grid2 narrow-btns"><button class="btn btn-ok big-btn" data-act="judge" data-ok="1">✅ Richtig</button>
              <button class="btn btn-bad big-btn" data-act="judge" data-ok="0">❌ Falsch</button></div>`;
          }
          return `<div class="stage-center">
            <div class="row between w100"><span class="pill">Runde ${g.round} · Frage ${g.asked + 1} / ${alive().length * perRound}</span>${!g.showSol && g.deadline ? timerPill(g.deadline) : ''}</div>
            ${lastBanner()}
            ${j ? `<div class="banner">🃏 ${esc(U(j.from).name)} schiebt die Frage zu ${esc(U(j.to).name)}!</div>` : ''}
            <p class="lead">Am Zug: ${chip(U(g.turn))}${g.mode === 'oral' ? ' – antworte laut!' : ''}</p>
            <div class="big-q">${esc(Q.q)}</div>${ctrl}
            <div class="w100 mt">${board()}</div></div>`;
        }
        if (g.phase === 'pass') {
          const v = voters()[g.voterIdx];
          return `<div class="stage-center">${lastBanner()}<h1>🗳️ Geheime Abstimmung</h1><p class="lead">Wer hatte die schlechtesten Antworten?</p>
            <div class="pass-card"><div class="huge">📱</div><p>Gib das Gerät an</p><h2>${esc(pname(v.pid))}</h2>
            <p class="muted">(${g.voterIdx + 1} von ${voters().length}) – die anderen schauen weg!</p>
            <button class="btn btn-primary big-btn" data-act="ready">Ich bin ${esc(pname(v.pid))} – abstimmen</button></div>
            <button class="btn btn-small mt" data-act="openVote">Lieber offen abstimmen</button>
            <div class="w100 mt">${board()}</div></div>`;
        }
        if (g.phase === 'pick') {
          const v = voters()[g.voterIdx];
          return `<div class="stage-center"><h2>${esc(pname(v.pid))}, wer war am schlechtesten?</h2>
            <div class="vote-list">${votable().filter((id) => id !== v.unit).map((id) =>
              `<button class="vote-btn" data-act="vote" data-target="${esc(id)}"><span>🎯 ${esc(U(id).name)}</span>${dots(ans(id), perRound, id, false)}</button>`).join('')}</div></div>`;
        }
        if (g.phase === 'tally') {
          return `<div class="stage-center">${lastBanner()}<h1>🗳️ Offene Abstimmung</h1><p class="lead">Auf 3 zeigen alle gleichzeitig – dann Stimmen eintragen:</p>
            <div class="vote-list">${votable().map((id) => `<div class="row between list-row">${chip(U(id))}${dots(ans(id), perRound, id, false)}
              <span class="row gap-s"><button class="btn btn-small" data-act="count" data-unit="${esc(id)}" data-d="-1">−</button>
              <b class="count">${g.tally[id] || 0}</b><button class="btn btn-small" data-act="count" data-unit="${esc(id)}" data-d="1">+</button></span></div>`).join('')}</div>
            <button class="btn btn-bad big-btn mt" data-act="eval">🧮 Auswerten</button></div>`;
        }
        const sm = g.summary || {};
        const loser = U(sm.loser);
        const text = loser ? `${chip(loser)} verliert ein Leben! <b>−1 ❤️</b>`
          : sm.mode === 'skip' ? 'Fast alle waren fehlerfrei – niemand verliert ein Leben 🛡️' : 'Gleichstand – niemand verliert ein Leben 🛡️';
        const br = Object.entries(sm.breakdown || {}).map(([t, b]) => `<div class="row between list-row">${chip(U(t))}
          <span>🎯 ${b.count} Stimme(n)${b.voters.length ? ': ' + esc(b.voters.join(', ')) : ''}</span></div>`).join('');
        return `<div class="stage-center"><h1>📊 Zwischenstand</h1>
          <div class="banner ${loser ? 'banner-bad' : 'banner-ok'}">${text}</div>${br}
          <div class="w100 mt">${board()}</div>
          <button class="btn btn-primary big-btn mt" data-act="next">${alive().length <= 1 ? '🏁 Ergebnis' : 'Nächste Runde ➔'}</button></div>`;
      }
    };
  }
};
