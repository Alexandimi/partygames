// =====================================================================
//  SCHÄTZ MAL! – ONLINE
//  Jeder tippt geheim eine Zahl auf seinem Gerät. Wer am nächsten dran
//  ist, bekommt 3 Punkte, Zweiter 2, Dritter 1. Volltreffer: +2 extra.
// =====================================================================
import { getEst, clamp, esc, chip, findUnit, AI_FIELDS, parseNum, fmtNum, rankPoints } from '../../quiz/helpers.js';
import { timerPill } from '../../ui.js';

const Q = (g) => g.qs[g.idx];
export function estRanking(g) {
  const q = Q(g); const sub = g.sub || {};
  const list = Object.entries(sub).map(([id, v]) => ({ id, val: v, v: Math.abs(v - q.a) })).sort((a, b) => a.v - b.v);
  const pts = rankPoints(list);
  list.forEach((x) => { x.pts = (pts[x.id] || 0) + (x.v === 0 ? 2 : 0); });
  return list;
}
export const pctOff = (v, a) => (a === 0 ? '' : Math.round((Math.abs(v - a) / Math.abs(a)) * 100) + ' % daneben');

export default {
  id: 'schaetzen', cat: 'quiz', name: 'Schätz mal!', icon: '📏', minUnits: 1,
  short: 'Wie hoch, wie alt, wie viele? Wer am nächsten dran ist, gewinnt.',
  settings: [
    { key: 'rounds', label: 'Fragen', type: 'number', default: 8, min: 1, max: 30 },
    { key: 'timer', label: 'Zeit pro Frage (Sek.)', type: 'number', default: 30, min: 10, max: 120 },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea', placeholder: 'Wie hoch ist der Eiffelturm? | 330 | m', help: 'Frage | Zahl | Einheit' }
  ],

  async setup(room, s, units) {
    const n = clamp(s.rounds, 1, 30);
    const qs = (await getEst(s, n)).slice(0, n);
    const timer = clamp(s.timer, 10, 120);
    return { phase: 'answer', idx: 0, qs, timer, points: Object.fromEntries(units.map((u) => [u.id, 0])), deadline: room.now() + timer * 1000 };
  },

  tick(room) {
    const g = room.quiz;
    const all = g.units.every((u) => (g.sub || {})[u.id] !== undefined);
    if (g.phase === 'answer' && (all || room.now() >= g.deadline) && room.once(`rev-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'reveal' });
  },

  commands: {
    guess(room, cmd) {
      const g = room.quiz; const v = Number(cmd.data.v);
      if (g.phase !== 'answer' || !cmd.unit || !Number.isFinite(v)) return;
      room.updateQuiz({ ['sub/' + cmd.unit]: v });
    },
    forceReveal(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'answer' && room.once(`rev-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'reveal' }); },
    next(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'reveal' || !room.once(`next-${g.run}-${g.idx}`)) return;
      const points = { ...g.points };
      estRanking(g).forEach((x) => { points[x.id] = (points[x.id] || 0) + x.pts; });
      if (g.idx >= g.qs.length - 1) {
        room.finishQuiz(g.units.map((u) => ({ unit: u, value: points[u.id] || 0, label: (points[u.id] || 0) + ' Pkt' })));
        return;
      }
      room.updateQuiz({ points, phase: 'answer', idx: g.idx + 1, sub: null, deadline: room.now() + g.timer * 1000 });
    }
  },

  actions: {
    send(ctx) {
      const el = document.getElementById('est-input');
      const v = parseNum(el && el.value);
      if (!Number.isFinite(v)) { el?.classList.add('shake-x'); return; }
      ctx.room.command('quiz', 'guess', { v, run: ctx.g.run });
    }
  },

  view(ctx) {
    const { g, units } = ctx; const q = Q(g); const sub = g.sub || {};
    const U = (id) => findUnit(units, id);
    const head = `<div class="row between w100"><span class="pill">Frage ${g.idx + 1} / ${g.qs.length}</span>${g.phase === 'answer' ? timerPill(g.deadline) : ''}</div>`;
    if (g.phase === 'reveal') {
      const list = estRanking(g);
      return `<div class="stage-center">${head}<div class="big-q">${esc(q.q)}</div>
        <div class="est-answer">${fmtNum(q.a)} <small>${esc(q.u || '')}</small></div>
        <div class="w100 est-list">${list.map((x, i) => `<div class="row between list-row result-row"><span>${['🥇', '🥈', '🥉'][i] || '▫️'} ${chip(U(x.id))}</span>
          <span class="est-val">${fmtNum(x.val)} ${esc(q.u || '')} <small class="muted">${x.v === 0 ? '🎯 Volltreffer!' : pctOff(x.val, q.a)}</small></span><b class="plus">+${x.pts}</b></div>`).join('') || '<p class="muted">Niemand hat getippt.</p>'}</div>
        <div class="row wrap gap center-row">${units.map((u) => chip(u, ' ⭐ ' + ((g.points?.[u.id] || 0) + (list.find((x) => x.id === u.id)?.pts || 0)))).join('')}</div>
        ${ctx.isHost ? `<button class="btn btn-primary big-btn mt" data-cmd="next" data-key="Enter">${g.idx >= g.qs.length - 1 ? '🏁 Ergebnis' : 'Nächste Frage ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
    }
    const mine = ctx.unit ? sub[ctx.unit] : undefined;
    const status = units.map((u) => chip(u, sub[u.id] !== undefined ? ' ✅' : ' ⏳')).join('');
    return `<div class="stage-center">${head}<div class="big-q">${esc(q.q)}</div>
      ${ctx.unit ? `<div class="answer-box"><input id="est-input" data-keep="est-${g.idx}" inputmode="decimal" autocomplete="off" placeholder="Deine Schätzung${q.u ? ' in ' + esc(q.u) : ''} …" data-enter-qa="send">
        <button class="btn btn-ok" data-qa="send">${mine !== undefined ? 'Ändern' : 'Tippen'} ✅</button></div>
        ${mine !== undefined ? `<p class="banner banner-ok">Dein Tipp: <b>${fmtNum(mine)} ${esc(q.u || '')}</b> – du kannst ihn bis zur Auflösung noch ändern.</p>` : ''}` : '<p class="muted">👀 Du schaust zu.</p>'}
      <div class="row wrap gap center-row mt">${status}</div>
      ${ctx.isHost ? '<div class="host-bar">👑 <button class="btn btn-small" data-cmd="forceReveal">⏩ Jetzt auflösen</button></div>' : ''}</div>`;
  }
};
