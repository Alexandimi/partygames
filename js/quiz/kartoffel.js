// =====================================================================
//  HEISSE KARTOFFEL – auf einem Gerät.
//  Wer die Kartoffel hat, beantwortet die Frage laut. Richtig → weitergeben.
//  Wann sie explodiert, weiß niemand. Wer sie dann hält, verliert ein Leben.
//  KI-Modus: Der Halter tippt oder spricht (🎤) die Antwort, die KI prüft.
//  Richtig → Kartoffel springt weiter. Falsch → nochmal versuchen.
//  Mündlich: laut antworten; Aktionstaste des Halters = "Richtig → weiter".
// =====================================================================
import { getQA, shuffle, randInt, clamp, esc, chip, findUnit, unitCtl, AI_FIELDS, ANSWER_FIELD, answerBox, readAnswer } from './helpers.js';
import { aiJudge } from '../ai.js';
import { micToInput } from '../speech.js';

export default {
  id: 'kartoffel', name: 'Heiße Kartoffel', icon: '🥔', minUnits: 2,
  short: 'Richtig antworten und weitergeben, bevor sie explodiert!',
  settings: [
    { key: 'lives', label: 'Start-Leben', type: 'number', default: 3, min: 1, max: 9 },
    { key: 'jokers', label: 'Joker (ohne Antwort weiterwerfen)', type: 'number', default: 1, min: 0, max: 5 },
    { key: 'fuseMin', label: 'Zünder min. (Sek.)', type: 'number', default: 15, min: 5, max: 120 },
    { key: 'fuseMax', label: 'Zünder max. (Sek.)', type: 'number', default: 45, min: 5, max: 180 },
    ANSWER_FIELD,
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea',
      placeholder: 'Frage | Antwort\nWelches Tier hat drei Herzen? | Der Oktopus', help: 'Eine Frage pro Zeile. Alte Listen mit " - " gehen auch.' }
  ],

  async create({ units, players, settings: s, finish, sfx }) {
    const questions = await getQA(s, 40);
    const fMin = clamp(s.fuseMin, 5, 120);
    const fMax = Math.max(fMin, clamp(s.fuseMax, 5, 180));
    const order = shuffle(units.map((u) => u.id));
    const lives = Object.fromEntries(order.map((id) => [id, clamp(s.lives, 1, 9)]));
    const jokers = Object.fromEntries(order.map((id) => [id, clamp(s.jokers, 0, 5)]));
    const ctlOf = Object.fromEntries(units.map((u) => [u.id, unitCtl(u, players)]));
    const g = { holder: order[0], qi: 0, round: 1, phase: 'running', showA: false, explodeAt: 0, boomUnit: null, outOrder: [], lastSec: 0,
      mode: s.answerMode === 'oral' ? 'oral' : 'ki', judging: false, last: null, dirty: false };
    const fuse = () => { g.explodeAt = Date.now() + randInt(fMin, fMax) * 1000; };
    fuse();
    const U = (id) => findUnit(units, id);
    const alive = () => order.filter((id) => lives[id] > 0);
    const nextAlive = (from) => {
      const i = order.indexOf(from);
      for (let k = 1; k <= order.length; k++) { const c = order[(i + k) % order.length]; if (lives[c] > 0) return c; }
      return from;
    };
    const Q = () => questions[g.qi % questions.length];
    const pass = () => { g.holder = nextAlive(g.holder); g.qi++; g.showA = false; sfx.step(); };
    async function submit(text) {
      if (g.phase !== 'running' || g.judging || !text) return;
      g.judging = true;
      const q = Q(); const qi = g.qi; const holder = g.holder;
      const res = await aiJudge({ question: q.q, correct: q.a, answer: text, alt: q.alt || [] });
      g.judging = false;
      g.dirty = true;
      if (g.phase !== 'running' || g.qi !== qi) return; // inzwischen explodiert oder weiter
      g.last = { unit: holder, text, ok: res.correct, reason: res.reason, by: res.by };
      if (res.correct) { sfx.coin(); pass(); } else sfx.bad();
    }

    return {
      key(ctl, btn) {
        if (g.mode === 'oral' && btn === 'action' && g.phase === 'running' && ctlOf[g.holder] === ctl) { pass(); return true; }
        return false;
      },
      tick() {
        if (g.dirty) { g.dirty = false; return true; }
        if (g.phase !== 'running') return false;
        const sec = Math.floor(Date.now() / 1000);
        if (sec !== g.lastSec) { g.lastSec = sec; sfx.tick(); }
        if (Date.now() >= g.explodeAt) {
          g.boomUnit = g.holder;
          lives[g.holder] = Math.max(0, lives[g.holder] - 1);
          if (lives[g.holder] === 0) g.outOrder.push(g.holder);
          g.phase = 'boom';
          sfx.boom();
          return true;
        }
        return false;
      },
      on(act, d, el) {
        if (g.phase === 'running') {
          if (act === 'correct') { if (g.last && !g.last.ok) g.last = null; pass(); }
          if (act === 'submitAnswer') submit(readAnswer());
          if (act === 'mic' && el) micToInput(el, document.getElementById('ans-input'), (t) => submit(t));
          if (act === 'newq') { g.qi++; g.showA = false; g.last = null; }
          if (act === 'answer') g.showA = !g.showA;
          if (act === 'joker' && jokers[g.holder] > 0) { jokers[g.holder]--; pass(); }
        }
        if (act === 'life') lives[d.unit] = Math.max(0, lives[d.unit] + (+d.d));
        if (g.phase === 'boom' && act === 'next') {
          if (alive().length <= 1) {
            finish(order.map((id) => ({ unit: U(id), value: lives[id] > 0 ? 1000 + lives[id] : g.outOrder.indexOf(id), label: lives[id] > 0 ? '❤️ ' + lives[id] + ' übrig' : 'ausgeschieden' })));
            return;
          }
          g.holder = lives[g.boomUnit] > 0 ? g.boomUnit : nextAlive(g.boomUnit);
          g.last = null;
          g.round++; g.qi++; g.showA = false; g.phase = 'running'; fuse();
        }
      },
      render() {
        const row = order.map((id) => `<span class="${lives[id] > 0 ? '' : 'faded'}">${chip(U(id), ' ' + (lives[id] > 0 ? '❤️'.repeat(Math.min(lives[id], 9)) : '💀') + (jokers[id] ? ' 🃏' + jokers[id] : ''))}</span>`).join('');
        const lifeEdit = `<details class="mt"><summary>Leben anpassen</summary>${order.map((id) => `<div class="row between list-row">${chip(U(id))}
          <span class="row gap-s"><button class="btn btn-small" data-act="life" data-unit="${esc(id)}" data-d="-1">−</button><b>${lives[id]}</b>
          <button class="btn btn-small" data-act="life" data-unit="${esc(id)}" data-d="1">+</button></span></div>`).join('')}</details>`;
        if (g.phase === 'boom') {
          return `<div class="stage-center boom"><div class="huge">💥</div><h1>BOOM!</h1>
            <p class="lead">${chip(U(g.boomUnit))} hatte die Kartoffel und verliert ein Leben!</p>
            ${lives[g.boomUnit] === 0 ? '<p class="lead">💀 Ausgeschieden!</p>' : ''}
            <div class="row wrap gap center-row">${row}</div>
            <button class="btn btn-primary big-btn mt" data-act="next">${alive().length <= 1 ? '🏁 Ergebnis' : 'Nächste Runde ➔'}</button>${lifeEdit}</div>`;
        }
        const h = g.holder;
        return `<div class="stage-center">
          <span class="pill">Runde ${g.round}</span>
          <div class="potato">🥔</div>
          <p class="lead">Die Kartoffel hat: ${chip(U(h))}</p>
          <div class="big-q">${esc(Q().q)}</div>
          ${g.last ? `<div class="banner ${g.last.ok ? 'banner-ok' : 'banner-bad'}">${g.last.by === 'ki' ? '🤖' : '✔️'} ${esc(U(g.last.unit)?.name)}: „${esc(g.last.text)}“ → <b>${g.last.ok ? 'richtig – weiter!' : 'falsch, nochmal!'}</b> ${g.last.reason ? `<small>(${esc(g.last.reason)})</small>` : ''}</div>` : ''}
          ${g.mode === 'ki' ? answerBox('data-act', { busy: g.judging, placeholder: U(h).name + ', deine Antwort …' }) : ''}
          ${g.mode === 'oral' ? `<button class="btn btn-small" data-act="answer">${g.showA ? '🙈 ' + esc(Q().a) : '👁 Antwort zeigen'}</button>` : ''}
          <div class="row wrap gap center-row mt">
            <button class="btn ${g.mode === 'ki' ? 'btn-ghost' : 'btn-ok big-btn'}" data-act="correct">${g.mode === 'ki' ? '👍 Überstimmen: doch richtig → weiter' : '✅ Richtig → weiter'}${g.mode === 'oral' && ctlOf[h] >= 0 ? ' <small>(Aktionstaste)</small>' : ''}</button>
            <button class="btn btn-ghost" data-act="newq">🔄 Neue Frage</button>
            ${jokers[h] > 0 ? `<button class="btn btn-ghost" data-act="joker">🃏 Joker (${jokers[h]})</button>` : ''}
          </div>
          <div class="row wrap gap center-row mt">${row}</div>${lifeEdit}</div>`;
      }
    };
  }
};
