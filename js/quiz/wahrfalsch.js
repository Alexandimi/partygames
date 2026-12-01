// =====================================================================
//  WAHR ODER FALSCH? – ein Gerät, alle gleichzeitig!
//  Jeder mit seinen Tasten: LINKS = WAHR, RECHTS = FALSCH
//  (oder die eigenen Knöpfe antippen). Schnellster Richtiger: +1 extra.
// =====================================================================
import { getTF, clamp, esc, chip, unitCtl, AI_FIELDS } from './helpers.js';
import { CONTROLS } from '../config.js';
import { timerPill } from '../ui.js';
import { tfPoints } from '../online/quiz/wahrfalsch.js';
import online from '../online/quiz/wahrfalsch.js';

export default {
  id: 'wahrfalsch', cat: 'quiz', name: 'Wahr oder Falsch?', icon: '⚖️', minUnits: 1,
  short: online.short,
  settings: online.settings,

  async create({ units, players, settings: s, finish, sfx }) {
    const n = clamp(s.rounds, 3, 40); const timer = clamp(s.timer, 4, 60);
    const g = { idx: 0, qs: (await getTF(s, n)).slice(0, n), sub: {}, phase: 'answer', deadline: Date.now() + timer * 1000, revealAt: 0, points: Object.fromEntries(units.map((u) => [u.id, 0])) };
    const ctl = Object.fromEntries(units.map((u) => [u.id, unitCtl(u, players)]));
    const pick = (id, v) => {
      if (g.phase !== 'answer' || g.sub[id]) return false;
      g.sub[id] = { v, at: Date.now() }; sfx.hit();
      if (units.every((u) => g.sub[u.id])) reveal();
      return true;
    };
    const reveal = () => { g.phase = 'reveal'; g.revealAt = Date.now(); sfx.tick(); };
    const next = () => {
      const pts = tfPoints(g); Object.keys(pts).forEach((id) => { g.points[id] += pts[id]; });
      if (g.idx >= g.qs.length - 1) { finish(units.map((u) => ({ unit: u, value: g.points[u.id], label: g.points[u.id] + ' Pkt' }))); return; }
      Object.assign(g, { idx: g.idx + 1, sub: {}, phase: 'answer', deadline: Date.now() + timer * 1000 });
    };
    return {
      key(c, btn) {
        const id = Object.keys(ctl).find((k) => ctl[k] === c);
        if (!id) return false;
        if (btn === 'left') return pick(id, true);
        if (btn === 'right') return pick(id, false);
        if (btn === 'action' && g.phase === 'reveal') { next(); return true; }
        return false;
      },
      tick() {
        if (g.phase === 'answer' && Date.now() > g.deadline) { reveal(); return true; }
        if (g.phase === 'reveal' && s.auto && Date.now() > g.revealAt + 5500) { next(); return true; }
        return false;
      },
      on(act, d) {
        if (act === 'pick') pick(d.unit, d.v === '1');
        if (act === 'next' && g.phase === 'reveal') next();
      },
      render() {
        const q = g.qs[g.idx];
        const head = `<div class="row between w100"><span class="pill">Aussage ${g.idx + 1} / ${g.qs.length}</span>${g.phase === 'answer' ? timerPill(g.deadline) : ''}</div>`;
        if (g.phase === 'reveal') {
          const pts = tfPoints(g);
          return `<div class="stage-center">${head}<div class="big-q tf-stmt">„${esc(q.s)}“</div>
            <div class="tf-verdict ${q.t ? 'yes' : 'no'}">${q.t ? '✅ WAHR' : '❌ FALSCH'}</div>${q.x ? `<p class="lead">${esc(q.x)}</p>` : ''}
            <div class="row wrap gap center-row">${units.map((u) => { const x = g.sub[u.id]; return chip(u, (!x ? ' 💤' : x.v === q.t ? ` ✅ +${pts[u.id]}` : ' ❌') + ' · ⭐ ' + (g.points[u.id] + (pts[u.id] || 0))); }).join('')}</div>
            <button class="btn btn-primary big-btn mt" data-act="next">${g.idx >= g.qs.length - 1 ? '🏁 Ergebnis' : 'Weiter ➔'}</button></div>`;
        }
        return `<div class="stage-center">${head}<div class="big-q tf-stmt">„${esc(q.s)}“</div>
          <div class="tf-players">${units.map((u) => {
            const x = g.sub[u.id]; const k = ctl[u.id] >= 0 ? CONTROLS[ctl[u.id]].short : '';
            return `<div class="tf-player" style="--c:${esc(u.color)}"><div>${chip(u)}${k ? ` <small class="muted">${esc(k)}: ← wahr · falsch →</small>` : ''}</div>
              ${x ? '<b>🔒 eingeloggt</b>' : `<div class="row gap-s"><button class="btn btn-ok" data-act="pick" data-unit="${esc(u.id)}" data-v="1">✅ Wahr</button><button class="btn btn-bad" data-act="pick" data-unit="${esc(u.id)}" data-v="0">❌ Falsch</button></div>`}</div>`;
          }).join('')}</div></div>`;
      }
    };
  }
};
