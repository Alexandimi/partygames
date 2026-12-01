// =====================================================================
//  MONTAGSMALER – ein Gerät. Der Zeichner sucht sich heimlich einen
//  Begriff aus und zeichnet, alle anderen rufen ihre Tipps laut.
//  Wer es errät, wird angetippt: Rater +2, Zeichner +1.
// =====================================================================
import { getBegriffe, shuffle, clamp, esc, chip, findUnit, passScreen } from './helpers.js';
import { timerPill } from '../ui.js';
import { DrawPad, toolbar } from './draw.js';
import online from '../online/quiz/montagsmaler.js';

export default {
  id: 'montagsmaler', cat: 'party', name: online.name, icon: online.icon, minUnits: 2,
  short: 'Einer zeichnet, alle anderen raten laut.',
  settings: online.settings,

  async create({ units, settings: s, finish, sfx }) {
    const per = clamp(s.per, 1, 5); const time = clamp(s.time, 30, 240);
    const order = shuffle(units.map((u) => u.id));
    const drawers = []; for (let r = 0; r < per; r++) drawers.push(...order);
    const words = shuffle(await getBegriffe(s, Math.min(40, drawers.length * 3)));
    const turns = drawers.map((d, i) => ({ d, opts: [0, 1, 2].map((k) => words[(i * 3 + k) % words.length].w) }));
    const g = { turn: 0, phase: 'pass', word: '', peek: false, deadline: 0, winner: null, points: Object.fromEntries(units.map((u) => [u.id, 0])) };
    const pad = new DrawPad();
    const T = () => turns[g.turn]; const U = (id) => findUnit(units, id);
    const endTurn = (winner) => {
      g.winner = winner || null;
      if (winner) { g.points[winner] += 2; g.points[T().d] += 1; sfx.win(); } else sfx.bad();
      g.phase = 'reveal'; pad.enabled = false;
    };
    return {
      tick() { if (g.phase === 'draw' && Date.now() > g.deadline) { endTurn(null); return true; } return false; },
      on(act, d) {
        if (act === 'ready') g.phase = 'choose';
        if (act === 'choose') { g.word = T().opts[+d.i]; g.phase = 'draw'; g.peek = false; g.deadline = Date.now() + time * 1000; pad.reset(); }
        if (act === 'peek') g.peek = !g.peek;
        if (act === 'dcolor') pad.color = d.c;
        if (act === 'dsize') pad.size = +d.s;
        if (act === 'dundo') { pad.undoId(); pad.render(); }
        if (act === 'dclear') pad.reset();
        if (act === 'hit') endTurn(d.unit);
        if (act === 'nobody') endTurn(null);
        if (act === 'next') {
          if (g.turn >= turns.length - 1) { finish(units.map((u) => ({ unit: u, value: g.points[u.id], label: g.points[u.id] + ' Pkt' }))); return; }
          g.turn++; g.phase = 'pass'; g.word = ''; pad.reset();
        }
      },
      render() {
        const t = T(); const drawer = U(t.d);
        const head = `<div class="row between w100"><span class="pill">Runde ${g.turn + 1} / ${turns.length}</span>${g.phase === 'draw' ? timerPill(g.deadline) : ''}</div>`;
        const score = `<div class="row wrap gap center-row">${units.map((u) => chip(u, (u.id === t.d ? ' ✏️' : '') + ' · ⭐ ' + g.points[u.id])).join('')}</div>`;
        if (g.phase === 'pass') return passScreen(drawer, 'nur du siehst gleich den Begriff.');
        if (g.phase === 'choose') {
          return `<div class="stage-center">${head}<p class="lead">${chip(drawer)}, such dir heimlich einen Begriff aus:</p>
            <div class="row wrap gap center-row">${t.opts.map((w, i) => `<button class="btn btn-primary big-btn" data-act="choose" data-i="${i}">${esc(w)}</button>`).join('')}</div></div>`;
        }
        if (g.phase === 'draw') {
          return `<div class="stage-center draw-stage">${head}
            <div class="draw-info">✏️ ${chip(drawer)} zeichnet – alle anderen raten laut! <button class="btn btn-small btn-ghost" data-act="peek">${g.peek ? esc(g.word) + ' 🙈' : '👁 Begriff (nur Zeichner)'}</button></div>
            <div id="draw-host" class="draw-host" data-own></div>${toolbar('data-act', pad)}
            <p class="muted">Wer hat’s erraten?</p>
            <div class="row wrap gap center-row">${units.filter((u) => u.id !== t.d).map((u) => `<button class="btn btn-ok" data-act="hit" data-unit="${esc(u.id)}">${esc(u.avatar)} ${esc(u.name)} ✅</button>`).join('')}
              <button class="btn btn-ghost" data-act="nobody">🤷 Niemand</button></div>${score}</div>`;
        }
        return `<div class="stage-center">${head}<h2>Der Begriff war: <span class="accent">${esc(g.word)}</span></h2>
          <div id="draw-host" class="draw-host" data-own></div>
          <div class="banner ${g.winner ? 'banner-ok' : 'banner-bad'}">${g.winner ? `${chip(U(g.winner))} hat es erraten: +2 · ${chip(drawer)} +1` : 'Niemand hat es erraten 😅'}</div>
          ${score}<button class="btn btn-primary big-btn mt" data-act="next">${g.turn >= turns.length - 1 ? '🏁 Ergebnis' : 'Nächster Zeichner ➔'}</button></div>`;
      },
      after(el) {
        const host = el.querySelector('#draw-host');
        if (!host) return;
        pad.enabled = g.phase === 'draw';
        pad.mount(host); pad.render();
      }
    };
  }
};
