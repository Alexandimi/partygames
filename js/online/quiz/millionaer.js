// =====================================================================
//  WER KNACKT DIE MILLION? – ONLINE
//  Alle Kandidaten (Spieler oder Teams) beantworten dieselbe Frage
//  gleichzeitig auf ihrem eigenen Gerät (Klick oder Taste 1–4).
//  Falsch = raus (mit Sicherheitsstufe). Auflösung, wenn alle eingeloggt haben.
// =====================================================================
import { shuffle, money, clamp, esc, chip, findUnit, getMC, takeLadder, AI_FIELDS } from '../../quiz/helpers.js';
import { timerPill } from '../../ui.js';

const LADDER15 = [50, 100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 500000, 1000000];
const L = ['A', 'B', 'C', 'D'];
const ladderFor = (n) => (n === 1 ? [1000000] : Array.from({ length: n }, (_, i) => LADDER15[Math.round((i * 14) / (n - 1))]));
const safeFor = (n) => [...new Set([Math.floor(n / 3) - 1, Math.floor((2 * n) / 3) - 1])].filter((i) => i >= 0 && i < n - 1);
const secured = (g, lvl) => { let b = 0; for (const x of g.safe || []) if (x <= lvl) b = g.ladder[x]; return b; };
const active = (g) => Object.keys(g.cands).filter((id) => g.cands[id].status === 'in');
const Q = (g) => g.questions[g.idx];

function reveal(room) {
  const g = room.quiz; const q = Q(g); const inp = g.inputs || {};
  const res = {};
  active(g).forEach((id) => { const c = inp[id] ? inp[id].choice : -1; res[id] = { choice: c, ok: c === 'skip' || c === q.correct }; });
  room.updateQuiz({ phase: 'reveal', reveal: res });
}

export default {
  id: 'millionaer', name: 'Wer knackt die Million?', icon: '💰', minUnits: 1,
  short: 'Alle antworten gleichzeitig – Joker, Sicherheitsstufen, auch 2 gegen 2.',
  settings: [
    { key: 'count', label: 'Anzahl Fragen', type: 'number', default: 10, min: 3, max: 15 },
    { key: 'timer', label: 'Zeit pro Frage (Sek.)', type: 'number', default: 30, min: 5, max: 120 },
    { key: 'jokers', label: 'Joker (50:50 & Überspringen)', type: 'checkbox', default: true },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Fragen (optional)', type: 'textarea',
      placeholder: 'Frage | Richtig | Falsch | Falsch | Falsch', help: 'Eine Frage pro Zeile, richtige Antwort zuerst. Leer = Fragenpool.' }
  ],

  async setup(room, s, units) {
    let n = clamp(s.count, 3, 15);
    const all = await getMC(s, n);           // eigene → KI → Fragenpool
    const raw = takeLadder([...all], Math.min(n, all.length));
    n = raw.length;
    const questions = raw.map((x) => { const options = shuffle([x.a, ...x.w]); return { q: x.q, options, correct: options.indexOf(x.a) }; });
    const cands = {};
    units.forEach((u) => { cands[u.id] = { status: 'in', level: -1, final: 0, fifty: !!s.jokers, skip: !!s.jokers, fiftyIdx: -1 }; });
    const timer = clamp(s.timer, 5, 120);
    return { phase: 'question', idx: 0, questions, ladder: ladderFor(n), safe: safeFor(n), cands, timer, deadline: room.now() + timer * 1000 };
  },

  tick(room) {
    const g = room.quiz;
    if (g.phase !== 'question') return;
    const inp = g.inputs || {};
    if ((active(g).every((id) => inp[id]) || room.now() >= g.deadline) && room.once(`rev-${g.run}-${g.idx}`)) reveal(room);
  },

  commands: {
    answer(room, cmd) {
      const g = room.quiz; const u = cmd.unit; const c = g.cands?.[u];
      if (g.phase !== 'question' || !c || c.status !== 'in' || g.inputs?.[u]) return;
      const choice = parseInt(cmd.data.choice, 10);
      if (!(choice >= 0 && choice <= 3) || (c.fiftyIdx === g.idx && (c.fiftyRemoved || []).includes(choice))) return;
      room.updateQuiz({ ['inputs/' + u]: { choice, by: cmd.from } });
    },
    fifty(room, cmd) {
      const g = room.quiz; const u = cmd.unit; const c = g.cands?.[u];
      if (g.phase !== 'question' || !c || c.status !== 'in' || !c.fifty || g.inputs?.[u]) return;
      const wrong = shuffle([0, 1, 2, 3].filter((i) => i !== Q(g).correct)).slice(0, 2);
      room.updateQuiz({ [`cands/${u}/fifty`]: false, [`cands/${u}/fiftyIdx`]: g.idx, [`cands/${u}/fiftyRemoved`]: wrong });
    },
    skip(room, cmd) {
      const g = room.quiz; const u = cmd.unit; const c = g.cands?.[u];
      if (g.phase !== 'question' || !c || c.status !== 'in' || !c.skip || g.inputs?.[u]) return;
      room.updateQuiz({ [`cands/${u}/skip`]: false, ['inputs/' + u]: { choice: 'skip', by: cmd.from } });
    },
    cashout(room, cmd) {
      const g = room.quiz; const u = cmd.unit; const c = g.cands?.[u];
      if (g.phase !== 'question' || !c || c.status !== 'in' || g.inputs?.[u]) return;
      room.updateQuiz({ [`cands/${u}/status`]: 'cashed', [`cands/${u}/final`]: c.level >= 0 ? g.ladder[c.level] : 0 });
    },
    forceReveal(room, cmd) {
      const g = room.quiz;
      if (cmd.isHost && g.phase === 'question' && room.once(`rev-${g.run}-${g.idx}`)) reveal(room);
    },
    override(room, cmd) {
      const g = room.quiz; const u = cmd.data.unit;
      if (cmd.isHost && g.phase === 'reveal' && g.reveal?.[u]) room.updateQuiz({ [`reveal/${u}/ok`]: !g.reveal[u].ok });
    },
    next(room, cmd) {
      const g = room.quiz;
      if (!cmd.isHost || g.phase !== 'reveal' || !room.once(`next-${g.run}-${g.idx}`)) return;
      const cands = JSON.parse(JSON.stringify(g.cands));
      const last = g.idx >= g.questions.length - 1;
      Object.entries(g.reveal || {}).forEach(([id, r]) => {
        const c = cands[id];
        if (!c || c.status !== 'in') return;
        if (r.ok) { c.level = g.idx; if (last) { c.status = 'won'; c.final = g.ladder[g.idx]; } } else { c.status = 'out'; c.final = secured(g, c.level); }
      });
      if (last || !Object.values(cands).some((c) => c.status === 'in')) {
        room.finishQuiz(Object.keys(cands).map((id) => ({
          unit: room.quizUnit(id), value: cands[id].final + (cands[id].status === 'won' ? 1 : 0),
          label: (cands[id].status === 'won' ? '🏆 ' : cands[id].status === 'cashed' ? '💼 ' : '') + money(cands[id].final)
        })));
        return;
      }
      room.updateQuiz({ cands, phase: 'question', idx: g.idx + 1, inputs: null, reveal: null, deadline: room.now() + g.timer * 1000 });
    }
  },

  view(ctx) {
    const { g, units } = ctx; const q = Q(g); const inp = g.inputs || {}; const rev = g.phase === 'reveal' ? (g.reveal || {}) : null;
    const myC = ctx.unit ? g.cands[ctx.unit] : null;
    const mine = ctx.unit ? inp[ctx.unit] : null;
    const canAnswer = myC && myC.status === 'in' && g.phase === 'question' && !mine;
    const removed = myC && myC.fiftyIdx === g.idx ? (myC.fiftyRemoved || []) : [];
    const opts = q.options.map((o, i) => {
      let cls = '';
      if (rev) cls = i === q.correct ? 'ok' : Object.values(rev).some((r) => r.choice === i) ? 'bad' : 'dim';
      else if (mine && mine.choice === i) cls = 'locked';
      if (removed.includes(i)) cls += ' gone';
      const pickers = rev ? Object.entries(rev).filter(([, r]) => r.choice === i).map(([id]) => chip(findUnit(units, id))).join('') : '';
      return `<button class="mil-opt ${cls}" ${canAnswer && !removed.includes(i) ? `data-cmd="answer" data-choice="${i}" data-key="${i + 1}"` : 'disabled'}>
        <span class="mil-l">${L[i]}</span><span>${removed.includes(i) ? '' : esc(o)}</span><span class="mil-pick">${pickers}</span></button>`;
    }).join('');
    const status = Object.keys(g.cands).map((id) => {
      const c = g.cands[id];
      const tag = c.status === 'in' ? (rev ? (rev[id]?.ok ? ' ✅' : ' ❌') : inp[id] ? ' 🔒' : ' ⏳') + ' ' + money(c.level >= 0 ? g.ladder[c.level] : 0)
        : c.status === 'won' ? ' 🏆' : (c.status === 'cashed' ? ' 💼 ' : ' 💀 ') + money(c.final);
      return `<span class="${c.status === 'in' ? '' : 'faded'} ${id === ctx.unit ? 'cand-active' : ''}">${chip(findUnit(units, id), tag)}</span>`;
    }).join('');
    let mineBox = '';
    if (myC) {
      if (myC.status !== 'in') mineBox = `<div class="banner">${myC.status === 'won' ? '🏆 Million geknackt!' : myC.status === 'cashed' ? '💼 Ausgestiegen mit ' + money(myC.final) : '💀 Raus – gesichert: ' + money(myC.final)}</div>`;
      else if (rev) mineBox = `<div class="banner ${rev[ctx.unit]?.ok ? 'banner-ok' : 'banner-bad'}">${rev[ctx.unit]?.ok ? '✅ Richtig!' : '❌ Leider falsch'}</div>`;
      else if (mine) mineBox = `<div class="banner">🔒 Eingeloggt: ${mine.choice === 'skip' ? 'Joker' : L[mine.choice]}${mine.by !== ctx.pid ? ' (von ' + esc(ctx.room.player(mine.by)?.name || 'Team') + ')' : ''} – warte auf die anderen …</div>`;
      else {
        const cur = myC.level >= 0 ? g.ladder[myC.level] : 0;
        mineBox = `<div class="row wrap gap center-row">
          ${myC.fifty ? '<button class="btn btn-ghost" data-cmd="fifty">50:50</button>' : ''}
          ${myC.skip ? '<button class="btn btn-ghost" data-cmd="skip" data-confirm="Joker Überspringen einsetzen?">⏭️ Überspringen</button>' : ''}
          <button class="btn btn-ghost" data-cmd="cashout" data-confirm="Aussteigen und ${money(cur)} mitnehmen?">💼 Aussteigen (${money(cur)})</button></div>
          <p class="muted small">Tipp: Tasten 1–4 wählen A–D</p>`;
      }
    } else mineBox = '<p class="muted">👀 Du schaust zu.</p>';
    let host = '';
    if (ctx.isHost) {
      host = g.phase === 'question'
        ? `<div class="host-bar">👑 <button class="btn btn-small" data-cmd="forceReveal">⏩ Jetzt auflösen</button></div>`
        : `<div class="host-bar">👑 ${Object.entries(g.reveal || {}).map(([id, r]) => `<button class="btn btn-small" data-cmd="override" data-unit="${esc(id)}">${esc(findUnit(units, id)?.name)}: ${r.ok ? 'doch falsch' : 'doch richtig'}</button>`).join('')}
          <button class="btn btn-primary" data-cmd="next" data-key="Enter">Weiter ➔</button></div>`;
    } else if (rev) host = '<p class="muted">Warte auf den Gastgeber …</p>';
    const lvl = myC ? myC.level : -1;
    const ladder = g.ladder.map((amt, i) => `<div class="mil-step ${(g.safe || []).includes(i) ? 'safe' : ''} ${i === g.idx ? 'cur' : ''} ${i <= lvl ? 'done' : ''}"><span>${i + 1}</span><b>${money(amt)}</b></div>`).reverse().join('');
    return `<div class="row wrap gap">${status}</div>
      <div class="mil"><div class="mil-main">
        <div class="row between"><span class="pill">Frage ${g.idx + 1} / ${g.questions.length} · um <b>${money(g.ladder[g.idx])}</b></span>${g.phase === 'question' ? timerPill(g.deadline) : ''}</div>
        <div class="big-q">${esc(q.q)}</div><div class="mil-opts">${opts}</div>
        <div class="mt">${mineBox}</div>${host}
      </div><div class="mil-ladder">${ladder}</div></div>`;
  }
};
