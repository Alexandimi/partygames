// =====================================================================
//  SCHÄTZ MAL! – ein Gerät. Reihum tippt jeder geheim seine Zahl ein
//  (Gerät weitergeben), dann wird aufgelöst. Nächster dran = 3/2/1 Pkt.
// =====================================================================
import { getEst, clamp, esc, chip, findUnit, AI_FIELDS, parseNum, fmtNum, passScreen } from './helpers.js';
import { estRanking, pctOff } from '../online/quiz/schaetzen.js';
import online from '../online/quiz/schaetzen.js';

export default {
  id: 'schaetzen', cat: 'quiz', name: 'Schätz mal!', icon: '📏', minUnits: 1,
  short: online.short,
  settings: online.settings.filter((f) => f.key !== 'timer'),

  async create({ units, settings: s, finish, sfx }) {
    const n = clamp(s.rounds, 1, 30);
    const g = { idx: 0, qs: (await getEst(s, n)).slice(0, n), sub: {}, turn: 0, phase: units.length > 1 ? 'pass' : 'input', points: Object.fromEntries(units.map((u) => [u.id, 0])), err: '' };
    const q = () => g.qs[g.idx];
    const cur = () => units[g.turn];
    return {
      on(act) {
        if (act === 'ready') g.phase = 'input';
        if (act === 'send') {
          const v = parseNum(document.getElementById('ans-input')?.value);
          if (!Number.isFinite(v)) { g.err = 'Bitte eine Zahl eingeben.'; return; }
          g.err = ''; g.sub[cur().id] = v; sfx.hit();
          if (g.turn < units.length - 1) { g.turn++; g.phase = 'pass'; } else { g.phase = 'reveal'; sfx.win(); }
        }
        if (act === 'next') {
          estRanking(g).forEach((x) => { g.points[x.id] += x.pts; });
          if (g.idx >= g.qs.length - 1) { finish(units.map((u) => ({ unit: u, value: g.points[u.id], label: g.points[u.id] + ' Pkt' }))); return; }
          Object.assign(g, { idx: g.idx + 1, sub: {}, turn: 0, phase: units.length > 1 ? 'pass' : 'input' });
        }
      },
      render() {
        const head = `<span class="pill">Frage ${g.idx + 1} / ${g.qs.length}</span>`;
        if (g.phase === 'pass') return passScreen(cur(), 'gleich kommt die Schätzfrage.');
        if (g.phase === 'input') {
          return `<div class="stage-center">${head}<p class="lead">${chip(cur())} schätzt:</p><div class="big-q">${esc(q().q)}</div>
            <div class="answer-box"><input id="ans-input" inputmode="decimal" autocomplete="off" placeholder="Deine Schätzung${q().u ? ' in ' + esc(q().u) : ''} …" data-enter="send">
            <button class="btn btn-ok" data-act="send">Fertig ✅</button></div>${g.err ? `<p class="bad-text">${g.err}</p>` : ''}</div>`;
        }
        const list = estRanking(g);
        return `<div class="stage-center">${head}<div class="big-q">${esc(q().q)}</div>
          <div class="est-answer">${fmtNum(q().a)} <small>${esc(q().u || '')}</small></div>
          <div class="w100 est-list">${list.map((x, i) => `<div class="row between list-row result-row"><span>${['🥇', '🥈', '🥉'][i] || '▫️'} ${chip(findUnit(units, x.id))}</span>
            <span class="est-val">${fmtNum(x.val)} ${esc(q().u || '')} <small class="muted">${x.v === 0 ? '🎯 Volltreffer!' : pctOff(x.val, q().a)}</small></span><b class="plus">+${x.pts}</b></div>`).join('')}</div>
          <div class="row wrap gap center-row">${units.map((u) => chip(u, ' ⭐ ' + (g.points[u.id] + (list.find((x) => x.id === u.id)?.pts || 0)))).join('')}</div>
          <button class="btn btn-primary big-btn mt" data-act="next">${g.idx >= g.qs.length - 1 ? '🏁 Ergebnis' : 'Nächste Frage ➔'}</button></div>`;
      }
    };
  }
};
