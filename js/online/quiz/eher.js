// =====================================================================
//  WER WÜRDE EHER …? – ONLINE
//  Jeder stimmt geheim ab, wer aus der Runde am ehesten passt.
//  Wer mit der Mehrheit gestimmt hat, bekommt einen Punkt.
//  Wer die meisten Stimmen hat, bekommt den Titel 👑.
// =====================================================================
import { getEher, clamp, esc, chip, findUnit, AI_FIELDS } from '../../quiz/helpers.js';

export function eherResult(g, voterIds) {
  const votes = g.votes || {}; const count = {};
  voterIds.forEach((p) => { const t = votes[p]; if (t) count[t] = (count[t] || 0) + 1; });
  const max = Math.max(0, ...Object.values(count));
  const top = Object.keys(count).filter((t) => count[t] === max && max > 0);
  return { count, max, top };
}

export default {
  id: 'eher', cat: 'party', name: 'Wer würde eher …?', icon: '🤔', minUnits: 3,
  short: 'Geheim abstimmen: Wer aus eurer Runde passt am besten?',
  settings: [
    { key: 'rounds', label: 'Fragen', type: 'number', default: 10, min: 3, max: 40 },
    { key: 'source', label: 'Fragen', type: 'select', default: 'ai', options: [['ai', '🤖 KI erzeugt neue Fragen'], ['pool', '📚 Fragenpool (ohne KI)']] },
    { key: 'topic', label: 'Thema (für die KI)', type: 'text', default: 'Alltag & Freizeit', placeholder: 'z. B. Urlaub, Schule, Essen' },
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea', placeholder: 'Wer würde eher im Kino einschlafen?', help: 'Eine Frage pro Zeile.' }
  ],

  async setup(room, s, units) {
    const n = clamp(s.rounds, 3, 40);
    const qs = (await getEher(s, n)).slice(0, n).map((x) => x.q);
    return { phase: 'vote', idx: 0, qs, points: Object.fromEntries(units.map((u) => [u.id, 0])), titles: null };
  },

  tick(room) {
    const g = room.quiz;
    const voters = g.units.flatMap((u) => u.members).filter((p) => room.player(p)?.online !== false);
    if (g.phase === 'vote' && voters.length && voters.every((p) => (g.votes || {})[p]) && room.once(`rev-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'reveal' });
  },

  commands: {
    vote(room, cmd) {
      const g = room.quiz; const t = cmd.data.target;
      if (g.phase !== 'vote' || !cmd.unit || !g.units.some((u) => u.id === t)) return;
      room.updateQuiz({ ['votes/' + cmd.from]: t });
    },
    forceReveal(room, cmd) { const g = room.quiz; if (cmd.isHost && g.phase === 'vote' && room.once(`rev-${g.run}-${g.idx}`)) room.updateQuiz({ phase: 'reveal' }); },
    next(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'reveal' || !room.once(`next-${g.run}-${g.idx}`)) return;
      const voters = g.units.flatMap((u) => u.members);
      const { top } = eherResult(g, voters);
      const points = { ...g.points }; const titles = { ...(g.titles || {}) };
      voters.forEach((p) => { const t = (g.votes || {})[p]; const u = room.unitOf(p); if (t && top.includes(t) && u) points[u] = (points[u] || 0) + 1; });
      top.forEach((t) => { titles[t] = (titles[t] || 0) + 1; });
      if (g.idx >= g.qs.length - 1) {
        room.finishQuiz(g.units.map((u) => ({ unit: u, value: points[u.id] || 0, label: `${points[u.id] || 0} Pkt · 👑 ${titles[u.id] || 0}` })));
        return;
      }
      room.updateQuiz({ points, titles, phase: 'vote', idx: g.idx + 1, votes: null });
    }
  },

  view(ctx) {
    const { g, units } = ctx; const q = g.qs[g.idx]; const votes = g.votes || {};
    const U = (id) => findUnit(units, id);
    const voters = units.flatMap((u) => u.members);
    const head = `<span class="pill">Frage ${g.idx + 1} / ${g.qs.length}</span>`;
    if (g.phase === 'reveal') {
      const { count, max, top } = eherResult(g, voters);
      const myVote = votes[ctx.pid];
      return `<div class="stage-center">${head}<div class="big-q">${esc(q)}</div>
        <div class="w100 vote-bars">${[...units].sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0)).map((u) => `<div class="vbar-row">
          <span class="vbar-name">${top.includes(u.id) ? '👑 ' : ''}${chip(u)}</span>
          <div class="vbar"><i style="width:${max ? ((count[u.id] || 0) / max) * 100 : 0}%;background:${esc(u.color)}"></i></div><b>${count[u.id] || 0}</b></div>`).join('')}</div>
        ${myVote ? `<p class="lead">${top.includes(myVote) ? '🎉 Du hast mit der Mehrheit gestimmt: +1' : '🙃 Du lagst daneben.'}</p>` : ''}
        <div class="row wrap gap center-row">${units.map((u) => chip(u, ` ⭐ ${g.points?.[u.id] || 0} · 👑 ${g.titles?.[u.id] || 0}`)).join('')}</div>
        ${ctx.isHost ? `<button class="btn btn-primary big-btn mt" data-cmd="next" data-key="Enter">${g.idx >= g.qs.length - 1 ? '🏁 Ergebnis' : 'Nächste Frage ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div>`;
    }
    const n = voters.filter((p) => votes[p]).length;
    return `<div class="stage-center">${head}<div class="big-q">${esc(q)}</div>
      ${ctx.unit ? `<div class="vote-list">${units.map((u) => `<button class="vote-btn ${votes[ctx.pid] === u.id ? 'sel' : ''}" data-cmd="vote" data-target="${esc(u.id)}">
        <span>${votes[ctx.pid] === u.id ? '✅ ' : ''}${esc(u.avatar)} ${esc(u.name)}${u.id === ctx.unit ? ' (du)' : ''}</span></button>`).join('')}</div>
        <p class="muted small">Geheim – ändern geht, bis alle abgestimmt haben.</p>` : '<p class="muted">👀 Du schaust zu.</p>'}
      <p class="mt">Abgestimmt: <b>${n} / ${voters.length}</b></p>
      ${ctx.isHost ? '<div class="host-bar">👑 <button class="btn btn-small" data-cmd="forceReveal">⏩ Jetzt auflösen</button></div>' : ''}</div>`;
  }
};
