// =====================================================================
//  SPION – ein Gerät. Jeder schaut sich nacheinander heimlich seine Karte an.
//  Dann sagt reihum jeder EIN Wort zum Begriff. Auf 3 zeigen alle auf den Spion.
// =====================================================================
import { getBegriffe, shuffle, clamp, esc, chip, findUnit, passScreen } from './helpers.js';
import { timerPill } from '../ui.js';
import online from '../online/quiz/spion.js';

export default {
  id: 'spion', cat: 'party', name: online.name, icon: online.icon, minUnits: 3,
  short: online.short,
  settings: online.settings,

  async create({ units, settings: s, finish, sfx }) {
    const n = clamp(s.rounds, 1, 15); const talk = clamp(s.talk, 30, 600);
    const words = shuffle(await getBegriffe(s, n));
    let spies = [];
    const rounds = Array.from({ length: n }, (_, i) => {
      if (!spies.length) spies = shuffle(units.map((u) => u.id));
      return { w: words[i % words.length].w, c: words[i % words.length].c, spy: spies.pop(), order: shuffle(units.map((u) => u.id)) };
    });
    const g = { idx: 0, turn: 0, phase: 'pass', shown: false, deadline: 0, accused: null, outcome: null, points: Object.fromEntries(units.map((u) => [u.id, 0])) };
    const R = () => rounds[g.idx];
    const U = (id) => findUnit(units, id);
    const end = (spyWins) => {
      if (spyWins) g.points[R().spy] += 3; else units.forEach((u) => { if (u.id !== R().spy) g.points[u.id] += 2; });
      g.outcome = { spyWins }; g.phase = 'result'; sfx.win();
    };
    return {
      tick() { if (g.phase === 'talk' && Date.now() > g.deadline) { g.phase = 'accuse'; sfx.buzz(); return true; } return false; },
      on(act, d) {
        if (act === 'ready') { g.phase = 'card'; g.shown = false; }
        if (act === 'flip') g.shown = true;
        if (act === 'hide') {
          if (g.turn < units.length - 1) { g.turn++; g.phase = 'pass'; } else { g.phase = 'talk'; g.deadline = Date.now() + talk * 1000; }
        }
        if (act === 'toAccuse') g.phase = 'accuse';
        if (act === 'accuse') {
          g.accused = d.target || null;
          if (g.accused && g.accused === R().spy) g.phase = 'guess'; else end(true);
        }
        if (act === 'guess') end(d.ok === '1');
        if (act === 'next') {
          if (g.idx >= rounds.length - 1) { finish(units.map((u) => ({ unit: u, value: g.points[u.id], label: g.points[u.id] + ' Pkt' }))); return; }
          Object.assign(g, { idx: g.idx + 1, turn: 0, phase: 'pass', accused: null, outcome: null });
        }
      },
      render() {
        const r = R(); const head = `<span class="pill">Runde ${g.idx + 1} / ${rounds.length}</span>`;
        if (g.phase === 'pass') return passScreen(units[g.turn], 'gleich siehst du deine geheime Karte.');
        if (g.phase === 'card') {
          const me = units[g.turn]; const isSpy = me.id === r.spy;
          const card = !g.shown ? '<button class="spy-card hidden-card" data-act="flip">🂠<b>Karte antippen</b><small>Niemand darf mitgucken!</small></button>'
            : isSpy ? `<div class="spy-card spy">🕵️<b>Du bist der SPION!</b><small>${s.cat ? 'Kategorie: ' + esc(r.c) : 'Finde den Begriff heraus!'}</small></div>`
              : `<div class="spy-card"><small>${esc(r.c)}</small><b>${esc(r.w)}</b></div>`;
          return `<div class="stage-center">${head}<p class="lead">${chip(me)}, deine Karte:</p>${card}
            ${g.shown ? '<button class="btn btn-primary big-btn" data-act="hide">🙈 Verstecken & weitergeben</button>' : ''}</div>`;
        }
        if (g.phase === 'talk') {
          return `<div class="stage-center"><div class="row between w100">${head}${timerPill(g.deadline)}</div>
            <h2>🗣️ Reihum sagt jeder EIN Wort zum Begriff</h2>
            <p class="muted">Nicht zu deutlich (sonst errät der Spion den Begriff) – nicht zu vage (sonst haltet ihr dich für den Spion)!</p>
            <div class="spy-order">${r.order.map((id, i) => `<span>${i + 1}. ${chip(U(id))}</span>`).join('')}</div>
            <button class="btn btn-primary big-btn" data-act="toAccuse">🗳️ Zur Abstimmung</button></div>`;
        }
        if (g.phase === 'accuse') {
          return `<div class="stage-center">${head}<h2>👉 Auf 3 zeigen alle auf den Spion!</h2><p class="lead">Wer hat die meisten Stimmen?</p>
            <div class="vote-list">${units.map((u) => `<button class="vote-btn" data-act="accuse" data-target="${esc(u.id)}"><span>${esc(u.avatar)} ${esc(u.name)}</span></button>`).join('')}
            <button class="vote-btn" data-act="accuse" data-target=""><span>🤷 Gleichstand / keine Einigung</span></button></div></div>`;
        }
        if (g.phase === 'guess') {
          return `<div class="stage-center">${head}<h2>🎯 Erwischt! ${chip(U(r.spy))} ist der Spion!</h2>
            <p class="lead">Letzte Chance: Spion, welcher Begriff war es? (laut sagen)</p>
            <p class="muted">Lösung für alle anderen: <b class="accent">${esc(r.w)}</b></p>
            <div class="row gap center-row"><button class="btn btn-ok big-btn" data-act="guess" data-ok="1">✅ Richtig erraten</button><button class="btn btn-bad big-btn" data-act="guess" data-ok="0">❌ Falsch</button></div></div>`;
        }
        const o = g.outcome;
        return `<div class="stage-center">${head}<div class="banner ${o.spyWins ? 'banner-bad' : 'banner-ok'} big-banner">${o.spyWins ? `🕵️ Der Spion ${chip(U(r.spy))} gewinnt!` : `🎉 Spion ${chip(U(r.spy))} enttarnt – die anderen gewinnen!`}</div>
          <p class="lead">Der Begriff war: <b>${esc(r.w)}</b></p>
          <div class="row wrap gap center-row">${units.map((u) => chip(u, ' ⭐ ' + g.points[u.id])).join('')}</div>
          <button class="btn btn-primary big-btn mt" data-act="next">${g.idx >= rounds.length - 1 ? '🏁 Ergebnis' : 'Nächste Runde ➔'}</button></div>`;
      }
    };
  }
};
