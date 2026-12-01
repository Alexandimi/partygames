// =====================================================================
//  WER KNACKT DIE MILLION?  – abwechselnd auf einem Gerät.
//  Jeder Kandidat (Spieler oder Team, z. B. 2 gegen 2) hat seine eigene
//  Geldleiter. Falsch = raus (mit Sicherheitsstufe). Wer am meisten hat, gewinnt.
// =====================================================================
import { shuffle, money, clamp, esc, chip, findUnit, getMC, takeLadder, AI_FIELDS } from './helpers.js';
import { timerPill } from '../ui.js';

const LADDER15 = [50, 100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 500000, 1000000];
const L = ['A', 'B', 'C', 'D'];
const ladderFor = (n) => (n === 1 ? [1000000] : Array.from({ length: n }, (_, i) => LADDER15[Math.round((i * 14) / (n - 1))]));
const safeFor = (n) => [...new Set([Math.floor(n / 3) - 1, Math.floor((2 * n) / 3) - 1])].filter((i) => i >= 0 && i < n - 1);
const prep = (x) => { const options = shuffle([x.a, ...x.w]); return { q: x.q, options, correct: options.indexOf(x.a) }; };

export default {
  id: 'millionaer', name: 'Wer knackt die Million?', icon: '💰', minUnits: 1,
  short: 'Quiz-Leiter mit Jokern – abwechselnd, auch 2 gegen 2.',
  settings: [
    { key: 'count', label: 'Fragen pro Kandidat', type: 'number', default: 8, min: 3, max: 15 },
    { key: 'timer', label: 'Zeit pro Frage (Sek., 0 = ohne)', type: 'number', default: 60, min: 0, max: 300 },
    { key: 'jokers', label: 'Joker (50:50 & Frage tauschen)', type: 'checkbox', default: true },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea',
      placeholder: 'Frage | Richtig | Falsch | Falsch | Falsch\nWie heißt die Hauptstadt von Kanada? | Ottawa | Toronto | Vancouver | Montreal',
      help: 'Eine Frage pro Zeile, richtige Antwort zuerst. Leer = Fragenpool.' }
  ],

  async create({ units, settings: s, finish, sfx }) {
    const n = clamp(s.count, 3, 15);
    const timer = clamp(s.timer, 0, 300);
    // Fragen holen: eigene → KI → Fragenpool. Jeder Kandidat bekommt eigene Fragen (leicht → schwer).
    const all = await getMC(s, n * units.length + 4);
    let list = [...all];
    const cands = {};
    units.forEach((u) => {
      if (list.length < n) list = [...list, ...shuffle(all)];
      const raw = takeLadder(list, n);
      cands[u.id] = { status: 'in', level: -1, final: 0, fifty: !!s.jokers, swap: !!s.jokers, qs: raw.map(prep), raws: raw };
    });
    const spare = list; // übrige Fragen für den Joker "Frage tauschen"
    const ladder = ladderFor(n);
    const safe = safeFor(n);
    const secured = (lvl) => { let b = 0; for (const x of safe) if (x <= lvl) b = ladder[x]; return b; };

    const g = { order: units.map((u) => u.id), turn: 0, phase: 'question', choice: -1, ok: false, removed: [], deadline: 0 };
    const cur = () => cands[g.order[g.turn]];
    const q = () => cur().qs[cur().level + 1];
    const startQ = () => { g.phase = 'question'; g.choice = -1; g.removed = []; g.deadline = timer ? Date.now() + timer * 1000 : 0; };
    startQ();

    function nextTurn() {
      for (let k = 1; k <= g.order.length; k++) {
        const i = (g.turn + k) % g.order.length;
        if (cands[g.order[i]].status === 'in') { g.turn = i; startQ(); return; }
      }
      finish(units.map((u) => {
        const c = cands[u.id];
        return { unit: u, value: c.final, label: (c.status === 'won' ? '🏆 ' : c.status === 'cashed' ? '💼 ' : '') + money(c.final) };
      }));
    }

    return {
      tick() {
        if (g.phase === 'question' && g.deadline && Date.now() > g.deadline) {
          g.choice = -1; g.ok = false; g.phase = 'reveal'; sfx.bad();
          return true;
        }
        return false;
      },
      on(act, d) {
        const c = cur();
        if (act === 'pick' && g.phase === 'question' && !g.removed.includes(+d.i)) { g.choice = +d.i; g.phase = 'locked'; sfx.hit(); }
        if (act === 'change' && g.phase === 'locked') g.phase = 'question';
        if (act === 'reveal' && g.phase === 'locked') { g.ok = g.choice === q().correct; g.phase = 'reveal'; g.ok ? sfx.win() : sfx.bad(); }
        if (act === 'override' && g.phase === 'reveal') g.ok = !g.ok;
        if (act === 'fifty' && g.phase === 'question' && c.fifty) {
          c.fifty = false;
          g.removed = shuffle([0, 1, 2, 3].filter((i) => i !== q().correct)).slice(0, 2);
        }
        if (act === 'swap' && g.phase === 'question' && c.swap) {
          c.swap = false;
          const lvl = c.raws[c.level + 1]?.level || 2;
          const used = new Set(Object.values(cands).flatMap((x) => x.raws.map((r) => r.q)));
          let i = spare.findIndex((x) => (x.level || 2) === lvl && !used.has(x.q));
          if (i < 0) i = spare.findIndex((x) => !used.has(x.q));
          if (i >= 0) { const alt = spare.splice(i, 1)[0]; c.raws[c.level + 1] = alt; c.qs[c.level + 1] = prep(alt); g.removed = []; }
        }
        if (act === 'cashout' && g.phase === 'question') {
          c.status = 'cashed'; c.final = c.level >= 0 ? ladder[c.level] : 0; nextTurn();
        }
        if (act === 'next' && g.phase === 'reveal') {
          if (g.ok) {
            c.level++;
            if (c.level >= n - 1) { c.status = 'won'; c.final = ladder[n - 1]; }
          } else {
            c.status = 'out'; c.final = secured(c.level);
          }
          nextTurn();
        }
      },
      render() {
        const id = g.order[g.turn]; const c = cands[id]; const u = findUnit(units, id); const Q = q();
        const bar = g.order.map((x) => {
          const cc = cands[x];
          const tag = cc.status === 'in' ? money(cc.level >= 0 ? ladder[cc.level] : 0) : cc.status === 'won' ? '🏆' : (cc.status === 'cashed' ? '💼 ' : '💀 ') + money(cc.final);
          return `<span class="${x === id ? 'cand-active' : cc.status !== 'in' ? 'faded' : ''}">${chip(findUnit(units, x), ' · ' + tag)}</span>`;
        }).join('');
        const opts = Q.options.map((o, i) => {
          let cls = '';
          if (g.removed.includes(i)) cls = 'gone';
          if ((g.phase === 'locked') && g.choice === i) cls = 'locked';
          if (g.phase === 'reveal') cls = i === Q.correct ? 'ok' : i === g.choice ? 'bad' : 'dim';
          return `<button class="mil-opt ${cls}" data-act="pick" data-i="${i}" ${g.phase !== 'question' || g.removed.includes(i) ? 'disabled' : ''}><span class="mil-l">${L[i]}</span><span>${g.removed.includes(i) ? '' : esc(o)}</span></button>`;
        }).join('');
        let actions = '';
        if (g.phase === 'question') {
          actions = `<div class="row wrap gap center-row">
            ${c.fifty ? '<button class="btn btn-ghost" data-act="fifty">50:50</button>' : ''}
            ${c.swap ? '<button class="btn btn-ghost" data-act="swap">🔄 Frage tauschen</button>' : ''}
            <button class="btn btn-ghost" data-act="cashout" data-confirm="Wirklich aussteigen und ${money(c.level >= 0 ? ladder[c.level] : 0)} mitnehmen?">💼 Aussteigen (${money(c.level >= 0 ? ladder[c.level] : 0)})</button></div>`;
        } else if (g.phase === 'locked') {
          actions = `<div class="row gap center-row"><button class="btn btn-ghost" data-act="change">↩︎ Ändern</button>
            <button class="btn btn-primary big-btn" data-act="reveal">🔓 Antwort ${L[g.choice]} – auflösen!</button></div>`;
        } else {
          actions = `<div class="banner ${g.ok ? 'banner-ok' : 'banner-bad'}">${g.ok ? '✅ Richtig!' : g.choice < 0 ? '⏰ Zeit abgelaufen!' : '❌ Leider falsch!'}
            ${!g.ok ? ` Gesichert: ${money(secured(c.level))}` : ''}</div>
            <div class="row gap center-row"><button class="btn btn-small" data-act="override">${g.ok ? 'doch falsch' : 'doch richtig'}</button>
            <button class="btn btn-primary big-btn" data-act="next">Weiter ➔</button></div>`;
        }
        const lad = ladder.map((amt, i) => `<div class="mil-step ${safe.includes(i) ? 'safe' : ''} ${i === c.level + 1 ? 'cur' : ''} ${i <= c.level ? 'done' : ''}"><span>${i + 1}</span><b>${money(amt)}</b></div>`).reverse().join('');
        return `
          <div class="row wrap gap">${bar}</div>
          <div class="mil">
            <div class="mil-main">
              <div class="row between"><span class="pill">${chip(u)} Frage ${c.level + 2} / ${n} · um <b>${money(ladder[c.level + 1])}</b></span>${g.phase === 'question' && g.deadline ? timerPill(g.deadline) : ''}</div>
              <div class="big-q">${esc(Q.q)}</div>
              <div class="mil-opts">${opts}</div>
              <div class="mt">${actions}</div>
            </div>
            <div class="mil-ladder">${lad}</div>
          </div>`;
      }
    };
  }
};
