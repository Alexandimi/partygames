// =====================================================================
//  WAHR ODER FALSCH? – ONLINE (Blitzrunde)
//  Alle antworten gleichzeitig: ← / 1 = WAHR, → / 2 = FALSCH.
//  Richtig = 1 Punkt, wer als Schnellster richtig liegt: +1 extra.
// =====================================================================
import { getTF, clamp, esc, chip, findUnit, AI_FIELDS } from '../../quiz/helpers.js';
import { timerPill } from '../../ui.js';

const Q = (g) => g.qs[g.idx];
export function tfPoints(g) {
  const q = Q(g); const sub = g.sub || {}; const pts = {};
  const right = Object.entries(sub).filter(([, x]) => x.v === q.t).sort((a, b) => a[1].at - b[1].at);
  right.forEach(([id], i) => { pts[id] = i === 0 ? 2 : 1; });
  return pts;
}

export default {
  id: 'wahrfalsch', cat: 'quiz', name: 'Wahr oder Falsch?', icon: '⚖️', minUnits: 1,
  short: 'Blitzrunde: Stimmt die Aussage? Schnell sein lohnt sich!',
  settings: [
    { key: 'rounds', label: 'Aussagen', type: 'number', default: 12, min: 3, max: 40 },
    { key: 'timer', label: 'Zeit pro Aussage (Sek.)', type: 'number', default: 12, min: 4, max: 60 },
    { key: 'auto', label: 'Automatisch weiter', type: 'checkbox', default: true },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Aussagen (optional)', type: 'textarea', placeholder: 'Wale sind Säugetiere. | wahr | Sie säugen ihre Jungen.', help: 'Aussage | wahr/falsch | Erklärung' }
  ],

  async setup(room, s, units) {
    const n = clamp(s.rounds, 3, 40);
    const qs = (await getTF(s, n)).slice(0, n);
    const timer = clamp(s.timer, 4, 60);
    return { phase: 'answer', idx: 0, qs, timer, auto: !!s.auto, points: Object.fromEntries(units.map((u) => [u.id, 0])), deadline: room.now() + timer * 1000 };
  },

  tick(room) {
    const g = room.quiz;
    const all = g.units.every((u) => (g.sub || {})[u.id]);
    if (g.phase === 'answer' && (all || room.now() >= g.deadline) && room.once(`rev-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'reveal', revealAt: room.now() });
    if (g.phase === 'reveal' && g.auto && room.now() > (g.revealAt || 0) + 5500) nextQ(room);
  },

  commands: {
    pick(room, cmd) {
      const g = room.quiz;
      if (g.phase !== 'answer' || !cmd.unit || (g.sub || {})[cmd.unit]) return;
      room.updateQuiz({ ['sub/' + cmd.unit]: { v: cmd.data.v === '1', at: cmd.at } });
    },
    next(room, cmd) { if (cmd.isHost) nextQ(room); }
  },

  view(ctx) {
    const { g, units } = ctx; const q = Q(g); const sub = g.sub || {};
    const U = (id) => findUnit(units, id);
    const head = `<div class="row between w100"><span class="pill">Aussage ${g.idx + 1} / ${g.qs.length}</span>${g.phase === 'answer' ? timerPill(g.deadline) : ''}</div>`;
    const score = (extra = {}) => `<div class="row wrap gap center-row mt">${units.map((u) => chip(u, ' ⭐ ' + ((g.points?.[u.id] || 0) + (extra[u.id] || 0)))).join('')}</div>`;
    if (g.phase === 'reveal') {
      const pts = tfPoints(g);
      return `<div class="stage-center">${head}<div class="big-q tf-stmt">„${esc(q.s)}“</div>
        <div class="tf-verdict ${q.t ? 'yes' : 'no'}">${q.t ? '✅ WAHR' : '❌ FALSCH'}</div>
        ${q.x ? `<p class="lead">${esc(q.x)}</p>` : ''}
        <div class="row wrap gap center-row">${units.map((u) => { const x = sub[u.id]; return chip(u, !x ? ' 💤' : x.v === q.t ? ` ✅ +${pts[u.id]}` : ' ❌'); }).join('')}</div>
        ${score(pts)}
        ${ctx.isHost ? `<button class="btn btn-primary big-btn mt" data-cmd="next" data-key="Enter">${g.idx >= g.qs.length - 1 ? '🏁 Ergebnis' : 'Weiter ➔'}</button>${g.auto ? '<p class="muted small">geht automatisch weiter …</p>' : ''}` : ''}</div>`;
    }
    const mine = ctx.unit ? sub[ctx.unit] : null;
    return `<div class="stage-center">${head}<div class="big-q tf-stmt">„${esc(q.s)}“</div>
      ${ctx.unit ? (mine ? `<div class="banner">Eingeloggt: <b>${mine.v ? 'WAHR' : 'FALSCH'}</b> 🔒</div>`
        : `<div class="tf-buttons"><button class="tf-btn yes" data-cmd="pick" data-v="1" data-key="ArrowLeft|1|a">✅ WAHR<small>← / 1 / A</small></button>
          <button class="tf-btn no" data-cmd="pick" data-v="0" data-key="ArrowRight|2|d">❌ FALSCH<small>→ / 2 / D</small></button></div>`) : '<p class="muted">👀 Du schaust zu.</p>'}
      <div class="row wrap gap center-row mt">${units.map((u) => chip(u, sub[u.id] ? ' 🔒' : ' ⏳')).join('')}</div></div>`;
  }
};

function nextQ(room) {
  const g = room.quiz;
  if (g.phase !== 'reveal' || !room.once(`next-${g.run}-${g.idx}`)) return;
  const points = { ...g.points }; const pts = tfPoints(g);
  Object.keys(pts).forEach((id) => { points[id] = (points[id] || 0) + pts[id]; });
  if (g.idx >= g.qs.length - 1) {
    room.finishQuiz(g.units.map((u) => ({ unit: u, value: points[u.id] || 0, label: (points[u.id] || 0) + ' Pkt' })));
    return;
  }
  room.updateQuiz({ points, phase: 'answer', idx: g.idx + 1, sub: null, deadline: room.now() + g.timer * 1000 });
}
