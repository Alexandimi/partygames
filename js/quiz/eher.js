// =====================================================================
//  WER WÜRDE EHER …? – ein Gerät. Jeder stimmt geheim ab (Gerät weitergeben).
//  Wer mit der Mehrheit stimmt: +1. Meiste Stimmen: 👑-Titel.
// =====================================================================
import { getEher, clamp, esc, chip, passScreen } from './helpers.js';
import online from '../online/quiz/eher.js';

export default {
  id: 'eher', cat: 'party', name: online.name, icon: online.icon, minUnits: 3,
  short: online.short,
  settings: online.settings,

  async create({ units, settings: s, finish, sfx }) {
    const n = clamp(s.rounds, 3, 40);
    const g = { idx: 0, qs: (await getEher(s, n)).slice(0, n).map((x) => x.q), votes: {}, turn: 0, phase: 'pass', points: {}, titles: {} };
    units.forEach((u) => { g.points[u.id] = 0; g.titles[u.id] = 0; });
    const result = () => {
      const count = {}; Object.values(g.votes).forEach((t) => { count[t] = (count[t] || 0) + 1; });
      const max = Math.max(0, ...Object.values(count));
      return { count, max, top: Object.keys(count).filter((t) => count[t] === max && max > 0) };
    };
    return {
      on(act, d) {
        if (act === 'ready') g.phase = 'vote';
        if (act === 'vote' && g.phase === 'vote') {
          g.votes[units[g.turn].id] = d.target; sfx.hit();
          if (g.turn < units.length - 1) { g.turn++; g.phase = 'pass'; } else { g.phase = 'reveal'; sfx.win(); }
        }
        if (act === 'next') {
          const { top } = result();
          Object.entries(g.votes).forEach(([v, t]) => { if (top.includes(t)) g.points[v]++; });
          top.forEach((t) => { g.titles[t]++; });
          if (g.idx >= g.qs.length - 1) { finish(units.map((u) => ({ unit: u, value: g.points[u.id], label: `${g.points[u.id]} Pkt · 👑 ${g.titles[u.id]}` }))); return; }
          Object.assign(g, { idx: g.idx + 1, votes: {}, turn: 0, phase: 'pass' });
        }
      },
      render() {
        const q = g.qs[g.idx]; const head = `<span class="pill">Frage ${g.idx + 1} / ${g.qs.length}</span>`;
        if (g.phase === 'pass') return passScreen(units[g.turn], 'du stimmst gleich geheim ab.');
        if (g.phase === 'vote') {
          return `<div class="stage-center">${head}<p class="lead">${chip(units[g.turn])} stimmt ab:</p><div class="big-q">${esc(q)}</div>
            <div class="vote-list">${units.map((u) => `<button class="vote-btn" data-act="vote" data-target="${esc(u.id)}"><span>${esc(u.avatar)} ${esc(u.name)}</span></button>`).join('')}</div></div>`;
        }
        const { count, max, top } = result();
        return `<div class="stage-center">${head}<div class="big-q">${esc(q)}</div>
          <div class="w100 vote-bars">${[...units].sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0)).map((u) => `<div class="vbar-row">
            <span class="vbar-name">${top.includes(u.id) ? '👑 ' : ''}${chip(u)}</span><div class="vbar"><i style="width:${max ? ((count[u.id] || 0) / max) * 100 : 0}%;background:${esc(u.color)}"></i></div><b>${count[u.id] || 0}</b></div>`).join('')}</div>
          <p class="muted">Mit der Mehrheit gestimmt (+1): ${units.filter((u) => top.includes(g.votes[u.id])).map((u) => chip(u)).join(' ') || 'niemand'}</p>
          <button class="btn btn-primary big-btn mt" data-act="next">${g.idx >= g.qs.length - 1 ? '🏁 Ergebnis' : 'Nächste Frage ➔'}</button></div>`;
      }
    };
  }
};
