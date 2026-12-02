// =====================================================================
//  WORTBOMBE – ONLINE (jeder tippt auf seinem eigenen Gerät)
//  Alle sehen live, was der Spieler mit der Bombe gerade tippt.
//  Der Gastgeber prüft die Wörter (sein Gerät lädt das Wörterbuch).
//  Das Live-Tippen läuft über einen eigenen kleinen Datenbank-Bereich
//  ("…LV/ty"), damit es die Lobby nicht ständig neu laden muss.
// =====================================================================
import { shuffle, randInt, clamp, findUnit } from '../../quiz/helpers.js';
import { loadWords, pickSyllable, checkWord, addLetters, circleView, WB_SETTINGS, WB_HELP } from '../../quiz/wortbombe-core.js';
import { dbSet, dbListen } from '../db.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const alive = (g) => g.order.filter((id) => (g.lives[id] || 0) > 0);
function nextAlive(g, from) {
  const i = g.order.indexOf(from);
  for (let k = 1; k <= g.order.length; k++) { const c = g.order[(i + k) % g.order.length]; if (g.lives[c] > 0) return c; }
  return from;
}
const fuse = (g, room) => room.now() + randInt(g.fuseMin * 10, g.fuseMax * 10) * 100;

// ---------- Live-Tippen ----------
let ty = { path: '', off: null, data: null };
function typingPath(room) { return room.path + 'LV/ty'; }
function listenTyping(room) {
  const p = typingPath(room);
  if (ty.path === p) return;
  ty.off?.(); ty = { path: p, off: null, data: null };
  ty.off = dbListen(p, (v) => { ty.data = v; paintTyping(); });
}
let curHolder = ''; let curTurn = -1;
function paintTyping() {
  const el = document.getElementById('wb-typed'); if (!el) return;
  const v = ty.data;
  const t = v && v.u === curHolder && v.n === curTurn ? String(v.t || '') : '';
  if (el.dataset.mine === '1') return;       // eigenes Feld zeigt ohnehin, was man tippt
  if (el.textContent !== t) { el.textContent = t; el.classList.toggle('pop', !!t); }
}
let tyTimer = 0; let tyLast = '';
function sendTyping(room, unit, turn, text) {
  if (text === tyLast) return;
  tyLast = text;
  clearTimeout(tyTimer);
  tyTimer = setTimeout(() => dbSet(typingPath(room), { u: unit, n: turn, t: text.slice(0, 30) }), 90);
}

export default {
  id: 'wortbombe', cat: 'party', name: 'Wortbombe', icon: '💣', minUnits: 2,
  short: 'Tippe schnell ein Wort mit der Silbe – bevor die Bombe hochgeht!',
  help: WB_HELP,
  settings: WB_SETTINGS,

  async setup(room, s, units) {
    await loadWords();
    const order = shuffle(units.map((u) => u.id));
    const maxLives = clamp(s.maxLives, 1, 6);
    const g = {
      phase: 'run', order, holder: order[0], turn: 0, diff: s.diff || 'steigend', used: ['-'], boom: null, outOrder: ['-'], flash: null,
      lives: Object.fromEntries(order.map((id) => [id, Math.min(maxLives, clamp(s.lives, 1, 5))])),
      letters: {}, maxLives, fuseMin: clamp(s.fuseMin, 4, 60)
    };
    g.fuseMax = Math.max(g.fuseMin, clamp(s.fuseMax, 5, 90));
    g.syl = pickSyllable(g.diff, 0);
    g.explodeAt = fuse(g, room);
    return g;
  },

  tick(room) {
    const g = room.quiz;
    if (g.phase !== 'run' || room.now() < g.explodeAt || !room.once(`wb-boom-${g.run}-${g.turn}`)) return;
    const h = g.holder; const left = Math.max(0, g.lives[h] - 1);
    room.updateQuiz({ phase: 'boom', boom: h, ['lives/' + h]: left, flash: null, outOrder: left === 0 ? [...(g.outOrder || ['-']), h] : (g.outOrder || ['-']) });
  },

  commands: {
    // Wort vom Spieler mit der Bombe → Gastgeber prüft
    word(room, cmd) {
      const g = room.quiz;
      if (g.phase !== 'run' || cmd.unit !== g.holder || +cmd.data.n !== g.turn) return;
      const r = checkWord(String(cmd.data.w || '').slice(0, 40), g.syl, g.used || []);
      const n = (g.flash?.n || 0) + 1;
      if (!r.ok) { room.updateQuiz({ flash: { ok: false, text: r.w ? `„${r.w}“: ${r.why}` : r.why, n, u: cmd.unit } }); return; }
      const L = addLetters(g.letters?.[g.holder], r.w);
      const patch = { used: [...(g.used || ['-']), r.w], ['letters/' + g.holder]: L.list.length ? L.list : null, turn: g.turn + 1, holder: nextAlive(g, g.holder), syl: pickSyllable(g.diff, g.turn + 1, g.syl) };
      if (L.full && g.lives[g.holder] < g.maxLives) { patch['lives/' + g.holder] = g.lives[g.holder] + 1; patch.flash = { ok: true, text: `🔤 Alle Buchstaben → +1 ❤️ (${r.w})`, n, u: cmd.unit }; }
      else patch.flash = { ok: true, text: `✔️ ${r.w}`, n, u: cmd.unit };
      room.updateQuiz(patch);
    },
    nextRound(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'boom' || !room.once(`wb-nr-${g.run}-${g.turn}`)) return;
      if (alive(g).length <= 1) {
        const out = (g.outOrder || []).filter((x) => x !== '-');
        room.finishQuiz(g.order.map((id) => ({ unit: room.quizUnit(id), value: g.lives[id] > 0 ? 1000 + g.lives[id] : out.indexOf(id), label: g.lives[id] > 0 ? '🏆 überlebt' : 'ausgeschieden' })));
        return;
      }
      const holder = g.lives[g.boom] > 0 ? g.boom : nextAlive(g, g.boom);
      room.updateQuiz({ phase: 'run', holder, boom: null, flash: null, turn: g.turn + 1, syl: pickSyllable(g.diff, g.turn + 1, g.syl), explodeAt: fuse(g, room) });
    }
  },

  actions: {
    submit(ctx) {
      const el = document.getElementById('ans-input'); const w = el ? el.value.trim() : '';
      if (!w) return;
      el.value = '';
      sendTyping(ctx.room, ctx.unit, ctx.g.turn, '');
      ctx.room.command('quiz', 'word', { w, n: ctx.g.turn, run: ctx.g.run });
    }
  },

  view(ctx) {
    const { g, units } = ctx;
    const U = (id) => findUnit(units, id) || { name: '?', avatar: '❓' };
    curHolder = g.holder; curTurn = g.turn;
    const mine = g.holder === ctx.unit && g.phase === 'run';
    const fl = g.flash && (g.flash.ok || g.flash.u === g.holder) ? g.flash : null;
    const ring = circleView({ order: g.order, lives: g.lives, holder: g.holder, syl: g.syl, units, letters: g.letters || {}, me: ctx.unit, flash: fl, boom: g.phase === 'boom' ? g.boom : null, maxLives: g.maxLives });
    if (g.phase === 'boom') {
      const out = !g.lives[g.boom];
      return `<div class="wb-wrap">${ring}<div class="stage-center"><h1>💥 BOOM!</h1>
        <p class="lead">${esc(U(g.boom).name)}${g.boom === ctx.unit ? ' (du)' : ''} verliert ein Leben${out ? ' – 💀 ausgeschieden!' : '!'}</p>
        ${ctx.isHost ? `<button class="btn btn-primary big-btn" data-cmd="nextRound" data-key="Enter">${alive(g).length <= 1 ? '🏁 Ergebnis' : 'Weiter ➔'}</button>` : '<p class="muted">Warte auf den Gastgeber …</p>'}</div></div>`;
    }
    const input = mine
      ? `<div class="wb-input hot">🔥 <b>DU</b> hast die Bombe! Wort mit <b class="wb-sylt">${esc(g.syl.toUpperCase())}</b>:
          <input id="ans-input" data-keep="ans" type="text" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Wort tippen + Enter" data-enter-qa="submit">
          <button class="btn btn-ok" data-qa="submit">OK</button></div>`
      : `<p class="lead center">${esc(U(g.holder).avatar)} <b>${esc(U(g.holder).name)}</b> sucht ein Wort mit <b class="wb-sylt">${esc(g.syl.toUpperCase())}</b> …</p>`;
    return `<div class="wb-wrap">${ring}${input}
      <p class="muted small center">${Math.max(0, (g.used || []).length - 1)} Wörter gelegt · Jedes Wort nur einmal · Alle Buchstaben sammeln = +1 ❤️</p></div>`;
  },

  // nach dem Zeichnen: Live-Tippen verbinden
  after(ctx, el) {
    listenTyping(ctx.room);
    const t = document.getElementById('wb-typed');
    const mine = ctx.g.holder === ctx.unit && ctx.g.phase === 'run';
    if (t) t.dataset.mine = mine ? '1' : '';
    paintTyping();
    const inp = document.getElementById('ans-input');
    if (inp && !inp.__wb) {
      inp.__wb = true;
      inp.addEventListener('input', () => {
        const q = ctx.room.quiz; if (!q || q.holder !== ctx.unit) return;
        if (t && document.getElementById('wb-typed')) document.getElementById('wb-typed').textContent = inp.value;
        sendTyping(ctx.room, ctx.unit, q.turn, inp.value);
      });
    }
  }
};
