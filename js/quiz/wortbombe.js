// =====================================================================
//  WORTBOMBE – auf einem Gerät (alle sitzen vor einem Bildschirm).
//  Wer dran ist, tippt ein Wort mit der Silbe und drückt Enter.
//  Regeln und Wörterbuch: siehe wortbombe-core.js
// =====================================================================
import { shuffle, randInt, clamp, findUnit } from './helpers.js';
import { loadWords, pickSyllable, checkWord, addLetters, circleView, WB_SETTINGS, WB_HELP } from './wortbombe-core.js';

export default {
  id: 'wortbombe', cat: 'party', name: 'Wortbombe', icon: '💣', minUnits: 2,
  short: 'Tippe schnell ein Wort mit der Silbe – bevor die Bombe hochgeht!',
  help: WB_HELP,
  settings: WB_SETTINGS,

  async create({ units, settings: s, finish, sfx }) {
    await loadWords();
    const order = shuffle(units.map((u) => u.id));
    const maxLives = clamp(s.maxLives, 1, 6);
    const lives = Object.fromEntries(order.map((id) => [id, Math.min(maxLives, clamp(s.lives, 1, 5))]));
    const letters = Object.fromEntries(order.map((id) => [id, []]));
    const fMin = clamp(s.fuseMin, 4, 60); const fMax = Math.max(fMin, clamp(s.fuseMax, 5, 90));
    const g = { holder: order[0], turn: 0, syl: '', used: [], phase: 'run', explodeAt: 0, boom: null, outOrder: [], flash: null, flashT: 0, lastSec: 0, dirty: false };
    const fuse = () => { g.explodeAt = Date.now() + randInt(fMin * 10, fMax * 10) * 100; };
    const newSyl = () => { g.syl = pickSyllable(s.diff || 'steigend', g.turn, g.syl); };
    const alive = () => order.filter((id) => lives[id] > 0);
    const nextAlive = (from) => { const i = order.indexOf(from); for (let k = 1; k <= order.length; k++) { const c = order[(i + k) % order.length]; if (lives[c] > 0) return c; } return from; };
    newSyl(); fuse();
    const U = (id) => findUnit(units, id);

    function submit(text) {
      if (g.phase !== 'run') return;
      const r = checkWord(text, g.syl, g.used);
      if (!r.ok) { g.flash = { ok: false, text: r.w ? `„${r.w}“: ${r.why}` : r.why }; g.flashT = Date.now(); sfx.bad(); return; }
      g.used.push(r.w);
      const L = addLetters(letters[g.holder], r.w); letters[g.holder] = L.list;
      if (L.full && lives[g.holder] < maxLives) { lives[g.holder]++; g.flash = { ok: true, text: `🔤 Alle Buchstaben! ${U(g.holder).name} bekommt ein Leben ❤️` }; sfx.star(); }
      else { g.flash = { ok: true, text: `✔️ ${r.w}` }; sfx.coin(); }
      g.flashT = Date.now();
      g.holder = nextAlive(g.holder); g.turn++; newSyl();
    }

    return {
      tick() {
        if (g.dirty) { g.dirty = false; return true; }
        if (g.flash && Date.now() - g.flashT > 1800) { g.flash = null; return true; }
        if (g.phase !== 'run') return false;
        const left = g.explodeAt - Date.now();
        const sec = Math.floor(Date.now() / (left < 3000 ? 250 : 1000));     // tickt kurz vor Schluss schneller (aber das sieht man erst, wenn es zu spät ist 😉)
        if (sec !== g.lastSec) { g.lastSec = sec; sfx.tick(); }
        if (left <= 0) {
          g.boom = g.holder; lives[g.holder] = Math.max(0, lives[g.holder] - 1);
          if (!lives[g.holder]) g.outOrder.push(g.holder);
          g.phase = 'boom'; g.flash = null; sfx.boom();
          return true;
        }
        return false;
      },
      on(act, d) {
        if (act === 'submitAnswer') {
          const el = document.getElementById('ans-input'); const t = el ? el.value : '';
          if (el) el.value = '';
          submit(t);
        }
        if (act === 'next' && g.phase === 'boom') {
          if (alive().length <= 1) {
            finish(order.map((id) => ({ unit: U(id), value: lives[id] > 0 ? 1000 + lives[id] : g.outOrder.indexOf(id), label: lives[id] > 0 ? '🏆 überlebt' : 'ausgeschieden' })));
            return;
          }
          g.holder = lives[g.boom] > 0 ? g.boom : nextAlive(g.boom);
          g.boom = null; g.phase = 'run'; g.turn++; newSyl(); fuse();
        }
      },
      // Getipptes Wort auch über dem Spieler anzeigen (wie online)
      after(body) {
        const inp = document.getElementById('ans-input');
        if (inp && !inp.__wb) { inp.__wb = true; inp.addEventListener('input', () => { const t = document.getElementById('wb-typed'); if (t) t.textContent = inp.value; }); }
      },
      render() {
        const ring = circleView({ order, lives, holder: g.holder, syl: g.syl, units, letters, typed: '', flash: g.flash, boom: g.boom, maxLives });
        if (g.phase === 'boom') {
          const out = lives[g.boom] === 0;
          return `<div class="wb-wrap">${ring}<div class="stage-center"><h1>💥 BOOM!</h1>
            <p class="lead">${esc0(U(g.boom).name)} verliert ein Leben${out ? ' – 💀 ausgeschieden!' : '!'}</p>
            <button class="btn btn-primary big-btn" data-act="next">${alive().length <= 1 ? '🏁 Ergebnis' : 'Weiter ➔'}</button></div></div>`;
        }
        return `<div class="wb-wrap">${ring}
          <div class="wb-input"><b>${esc0(U(g.holder).avatar)} ${esc0(U(g.holder).name)}</b>, ein Wort mit <b class="wb-sylt">${esc0(g.syl.toUpperCase())}</b>:
          <input id="ans-input" data-keep="ans" type="text" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Wort tippen + Enter" data-enter="submitAnswer">
          <button class="btn btn-ok" data-act="submitAnswer">OK</button></div>
          <p class="muted small center">${g.used.length} Wörter gelegt · Jedes Wort nur einmal · Alle Buchstaben sammeln = +1 ❤️</p></div>`;
      }
    };
  }
};
const esc0 = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
