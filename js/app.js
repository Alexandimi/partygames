// =====================================================================
//  APP – Menü, Spielerverwaltung und Start der drei Modi:
//   🎲 Party-Brett   🧠 Quiz-Spiele   🕹️ Arcade-Minispiele
//  Alles läuft auf EINEM Gerät (PC oder Handy).
// =====================================================================
import { SITE_NAME, CONTROLS, MAX_PLAYERS, PLACE_POINTS } from './config.js';
import { S, load, save, addPlayer, removePlayer, movePlayer, cycleTeam, shuffleTeams, autoTeams, units, award, playersCtl, TEAM_DEFS } from './state.js';
import { esc, show, chip, toast, modal, startTicker, AVATARS, confetti, podium, spinWheel, installClickRescue } from './ui.js';
import { startHero } from './gfx/hero3d.js';
import { mapPicker } from './board/mappick.js';
import { onPress } from './input.js';
import { formHtml, readForm } from './forms.js';
import { setBusyHandler } from './quiz/helpers.js';
import { aiStatus, aiStatusText } from './ai.js';
import { sfx, isMuted, toggleMute } from './sound.js';
import { QUIZ, NEW_QUIZ } from './quiz/index.js';
import { installMusicButton, musicOn, musicIcon } from './music.js';
import { ARCADE, NEW_GAMES, cardColor, ARCADE_CATS, arcadeFilter } from './arcade/index.js';
import { runArcade } from './arcade/engine.js';
import { startBoard, resumeBoard, hasSave, clearSave } from './board/local.js';
import { BOARD_SETTINGS } from './board/board.js';

load();
const app = document.getElementById('app');
document.title = SITE_NAME;

const view = {
  avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
  quiz: QUIZ[0].id,
  arcade: ARCADE[0].id,
  arcadePlayers: null,   // ausgewählte Spieler-IDs
  boardPlayers: null,
  lastStart: null        // für "Nochmal spielen"
};
let current = null;      // aktueller Bildschirm: { on(act, data) }

// ---------------- Allgemeine Klick-/Tasten-Steuerung ----------------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  el.blur();
  if (el.dataset.confirm && !confirm(el.dataset.confirm)) return;
  current?.on(el.dataset.act, { ...el.dataset }, el);
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const el = e.target.closest('[data-enter]');
  if (el) { e.preventDefault(); current?.on(el.dataset.enter, { ...el.dataset }, el); }
});
startTicker();

const header = (title = '', back = true) => `
  <header class="topbar">
    <div class="row gap">${back ? '<button class="btn btn-small" data-act="home">← Menü</button>' : ''}
      <span class="logo">${esc(SITE_NAME)}</span>${title ? `<span class="top-title">${title}</span>` : ''}</div>
    <div class="row gap-s">
      <button class="btn btn-small" data-act="help">🎮 <span class="hide-s">Steuerung</span></button>
      <button class="btn btn-small icon-btn${musicOn() ? ' on' : ''}" data-music title="Musik">${musicIcon()}</button>
      <button class="btn btn-small icon-btn" data-act="mute" title="Ton">${isMuted() ? '🔇' : '🔊'}</button>
    </div>
  </header>`;

const common = {
  home: () => goHome(),
  mute: () => { toggleMute(); current.render?.(); },
  help: () => modal(`<h2>🎮 Steuerung</h2>
    <p>Alle spielen an <b>einem</b> Gerät. Spieler 1–4 haben je einen Tastenblock:</p>
    ${CONTROLS.map((c, i) => `<div class="list-row"><b>Spieler ${i + 1}:</b> ${esc(c.label)}</div>`).join('')}
    <p class="mt">Am <b>Handy/Tablet</b> erscheinen in Action-Spielen Touch-Steuerkreuze in den Ecken (Gerät quer halten, flach auf den Tisch legen).
    Spieler ab Nr. 5 spielen nur Quiz-Spiele mit.</p>
    <p>Die Reihenfolge der Spieler (▲▼) bestimmt, wer welche Tasten hat.</p>`)
};

// ======================================================================
//  HAUPTMENÜ
// ======================================================================
function goHome() {
  current = {
    ...common,
    render: renderHome,
    on(act, d) {
      if (common[act]) return common[act](d);
      if (act === 'avatar') { keepName(); view.avatar = d.a; renderHome(); }
      if (act === 'wheel') localWheel();
      if (act === 'add') {
        const inp = document.getElementById('np-name');
        const err = addPlayer(inp?.value, view.avatar);
        if (err) return toast(err);
        view.avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
        view.typed = '';
        renderHome();
        document.getElementById('np-name')?.focus();
      }
      if (act === 'remove') { removePlayer(d.id); renderHome(); }
      if (act === 'up') { movePlayer(d.id, -1); renderHome(); }
      if (act === 'down') { movePlayer(d.id, 1); renderHome(); }
      if (act === 'teamMode') { S.teamMode = d.mode; autoTeams(); save(); renderHome(); }
      if (act === 'teamCount') { S.teamCount = +d.n; S.players.forEach((p) => { p.team = null; }); autoTeams(); save(); renderHome(); }
      if (act === 'shuffle') { shuffleTeams(); renderHome(); }
      if (act === 'cycle') { cycleTeam(d.id); renderHome(); }
      if (act === 'resetScores') { S.scores = {}; save(); renderHome(); }
      if (act === 'mode') {
        if (d.m === 'online') return goOnline();
        if (S.players.length < 1) return toast('Füge zuerst Spieler hinzu!');
        if (d.m === 'quiz') goQuiz('quiz');
        if (d.m === 'party') goQuiz('party');
        if (d.m === 'arcade') goArcade();
        if (d.m === 'board') goBoard();
      }
    }
  };
  renderHome();
}
const keepName = () => { view.typed = document.getElementById('np-name')?.value || ''; };

function renderHome() {
  const teams = S.teamMode === 'teams';
  const list = S.players.map((p, i) => `
    <div class="prow" style="--c:${esc(p.color)}">
      <span class="prow-av">${esc(p.avatar)}</span>
      <span class="prow-name"><b>${esc(p.name)}</b><small>${i < CONTROLS.length ? '⌨️ ' + esc(CONTROLS[i].short) : 'nur Quiz/Touch'}</small></span>
      ${teams ? `<button class="chip chip-btn" style="--c:${TEAM_DEFS.find((t) => t.id === p.team)?.color}" data-act="cycle" data-id="${p.id}">${esc(TEAM_DEFS.find((t) => t.id === p.team)?.name || '?')}</button>` : ''}
      <span class="row gap-s">
        <button class="btn btn-small" data-act="up" data-id="${p.id}" ${i === 0 ? 'disabled' : ''}>▲</button>
        <button class="btn btn-small" data-act="down" data-id="${p.id}" ${i === S.players.length - 1 ? 'disabled' : ''}>▼</button>
        <button class="btn btn-small btn-bad" data-act="remove" data-id="${p.id}" data-confirm="${esc(p.name)} entfernen?">✕</button>
      </span>
    </div>`).join('');
  const scores = [...S.players].sort((a, b) => (S.scores[b.id] || 0) - (S.scores[a.id] || 0));
  app.innerHTML = `${header('', false)}
  <main class="home">
    <section class="card">
      <h2>👥 Spieler (${S.players.length}/${MAX_PLAYERS})</h2>
      <div class="add-row">
        <input id="np-name" maxlength="14" placeholder="Name eingeben …" autocomplete="off" value="${esc(view.typed || '')}" data-enter="add">
        <button class="btn btn-primary" data-act="add">＋</button>
      </div>
      <div class="avatars">${AVATARS.map((a) => `<button class="av ${a === view.avatar ? 'sel' : ''}" data-act="avatar" data-a="${a}">${a}</button>`).join('')}</div>
      <div class="plist">${list || '<p class="muted">Noch keine Spieler – oben Namen eingeben.</p>'}</div>
      <div class="seg mt">
        <button class="${teams ? '' : 'on'}" data-act="teamMode" data-mode="solo">Jeder gegen jeden</button>
        <button class="${teams ? 'on' : ''}" data-act="teamMode" data-mode="teams">Teams (z. B. 2 gegen 2)</button>
      </div>
      ${teams ? `<div class="row gap-s wrap">Anzahl Teams: ${[2, 3, 4].map((n) => `<button class="btn btn-small ${n === S.teamCount ? 'on' : ''}" data-act="teamCount" data-n="${n}">${n}</button>`).join('')}
        <button class="btn btn-small" data-act="shuffle">🔀 Mischen</button></div>
        <p class="muted small">Teams gelten für Quiz-Spiele. Auf Team-Namen tippen = wechseln.</p>` : ''}
    </section>

    <section class="modes">
      <div class="hero3d"><canvas id="hero"></canvas>
        <div class="hero-cap"><span class="hero-kick">Willkommen bei</span><b>${esc(SITE_NAME)}</b><small>${QUIZ.length + ARCADE.length + 1} Spiele · lokal &amp; online · mit KI</small>
          <button class="wheel-cta" data-act="wheel">🎡 Was spielen wir?</button></div></div>
      <button class="mode-card mode-online" data-act="mode" data-m="online">
        <span class="mode-icon">🌐</span><b>Online spielen</b>
        <small>Mit Freunden übers Internet: Lobby-Code teilen, jeder spielt auf seinem Gerät (WASD/Pfeile oder Touch).</small></button>
      <button class="mode-card mode-board" data-act="mode" data-m="board">
        <span class="mode-icon">🎲</span><b>Party-Brett</b>
        <small>Würfeln, Münzen & Sterne sammeln – nach jeder Runde ein Minispiel.</small></button>
      <button class="mode-card mode-quiz" data-act="mode" data-m="quiz">
        <span class="mode-icon">🧠</span><b>Quiz</b>
        <small>Millionär, Wer ist schlauer, Kartoffel, Schätzen, Wahr oder Falsch …</small></button>
      <button class="mode-card mode-party" data-act="mode" data-m="party">
        <span class="mode-icon">🎉</span><b>Party-Spiele</b>
        <small>Montagsmaler, Spion, Stadt-Land-Fluss, Wer würde eher …?</small></button>
      <button class="mode-card mode-arcade" data-act="mode" data-m="arcade">
        <span class="mode-icon">🕹️</span><b>Arcade</b>
        <small>${ARCADE.length} Action-Spiele mit Tastatur oder Touch.</small></button>
    </section>

    <section class="card">
      <h2>🏆 Gesamtwertung</h2>
      ${scores.length ? scores.map((p, i) => `<div class="row between list-row"><span>${i + 1}. ${chip(p)}</span><b>${S.scores[p.id] || 0}</b></div>`).join('') : '<p class="muted">Noch keine Punkte.</p>'}
      ${scores.length ? '<button class="btn btn-small mt" data-act="resetScores" data-confirm="Gesamtwertung auf 0 setzen?">Zurücksetzen</button>' : ''}
    </section>
  </main>`;
  startHero(document.getElementById('hero'), S.players);
}

// ======================================================================
//  QUIZ
// ======================================================================
const catOf = (m) => m.cat || 'quiz';
function goQuiz(cat) {
  if (cat) view.qcat = cat;
  view.qcat = view.qcat || 'quiz';
  const list = QUIZ.filter((m) => catOf(m) === view.qcat);
  if (!list.some((m) => m.id === view.quiz)) view.quiz = list[0].id;
  current = {
    ...common,
    render: renderQuiz,
    on(act, d) {
      if (common[act]) return common[act](d);
      if (act === 'select') { view.quiz = d.id; renderQuiz(); }
      if (act === 'start') {
        const mod = QUIZ.find((q) => q.id === view.quiz);
        startQuiz(mod, readForm(mod.id, mod.settings));
      }
    }
  };
  renderQuiz();
}
function renderQuiz() {
  const mod = QUIZ.find((q) => q.id === view.quiz);
  const us = units();
  const party = view.qcat === 'party';
  const list = QUIZ.filter((m) => catOf(m) === view.qcat);
  app.innerHTML = `${header(party ? '🎉 Party-Spiele' : '🧠 Quiz')}
  <main class="pad-main">
    <div class="game-grid">${list.map((g) => `<button class="game-card ${g.id === mod.id ? 'sel' : ''}" style="--gc:${cardColor(g.id)}" data-act="select" data-id="${g.id}">
      ${NEW_QUIZ.has(g.id) ? '<span class="badge-new">NEU</span>' : ''}<span class="game-icon">${g.icon}</span><b>${esc(g.name)}</b><small>${esc(g.short)}</small>
      <small class="tag">ab ${g.minUnits || 1} ${S.teamMode === 'teams' ? 'Teams' : 'Spieler'}</small></button>`).join('')}</div>
    <div class="card mt">
      <h2>${mod.icon} ${esc(mod.name)}</h2>
      <p>Es spielen: ${us.map((u) => chip(u)).join(' ') || '<span class="muted">niemand</span>'} ${S.teamMode === 'teams' ? '<span class="muted small">(Teams)</span>' : ''}</p>
      ${us.length < (mod.minUnits || 1) ? `<p class="bad-text">⚠️ Dafür braucht ihr mindestens ${mod.minUnits} ${S.teamMode === 'teams' ? 'Teams' : 'Spieler'} – links im Menü hinzufügen.</p>` : ''}
      <p id="ai-status" class="small muted">🤖 KI-Status wird geprüft …</p>
      ${formHtml(mod.id, mod.settings)}
      <button class="btn btn-ok w100 mt big-btn" data-act="start">▶ Spiel starten</button>
    </div>
  </main>`;
  showAiStatus();
}
async function showAiStatus() {
  const st = await aiStatus();
  const el = document.getElementById('ai-status');
  if (el) el.innerHTML = aiStatusText(st);
}

async function startQuiz(mod, settings) {
  const us = units();
  if (us.length < (mod.minUnits || 1)) return toast(`${mod.name} braucht mindestens ${mod.minUnits} ${S.teamMode === 'teams' ? 'Teams' : 'Spieler'}.`);
  view.lastStart = () => startQuiz(mod, settings);
  app.innerHTML = `${header(`${mod.icon} ${esc(mod.name)}`, false)}
    <main class="pad-main"><div class="row between mb"><span></span>
      <button class="btn btn-small btn-bad" data-act="abort" data-confirm="Spiel abbrechen? Es gibt keine Punkte.">✕ Abbrechen</button></div>
      <div id="game" class="card stage"><p class="muted center">Lade …</p></div></main>`;
  let done = false;
  let cleanup = () => {};
  const finish = (entries) => {
    if (done) return;
    done = true;
    cleanup();
    showResults(mod.name, award(mod.name, entries));
  };
  let inst;
  const loading = document.getElementById('game');
  setBusyHandler((msg) => { if (msg) show(loading, `<div class="stage-center"><div class="huge pulse">🤖</div><p class="lead">${esc(msg)}</p><p class="muted">Das dauert meist 5–20 Sekunden.</p></div>`); });
  try {
    inst = await mod.create({ units: us, players: playersCtl(), settings, finish, sfx });
  } catch (e) {
    console.error(e);
    toast('Fehler beim Laden: ' + e.message);
    return goQuiz();
  }
  const body = document.getElementById('game');
  const rer = () => { if (!done) { show(body, inst.render()); try { inst.after?.(body); } catch (e) { console.error(e); } focusAnswer(); } };
  const offKey = onPress((ctl, btn) => { if (!done && inst.key?.(ctl, btn)) rer(); });
  const iv = setInterval(() => { if (!done && inst.tick?.()) rer(); }, 200);
  cleanup = () => { clearInterval(iv); offKey(); };
  current = {
    ...common,
    render: rer,
    on(act, d, el) {
      if (act === 'help' || act === 'mute') return common[act](d);
      if (act === 'abort') { done = true; cleanup(); return goQuiz(); }
      inst.on(act, d, el);
      rer();
    }
  };
  rer();
}

// Antwortfeld automatisch anklicken, sobald es neu erscheint
function focusAnswer() {
  const inp = document.getElementById('ans-input');
  if (inp && !inp.__f) { inp.__f = true; inp.focus(); }
}

// ======================================================================
//  ARCADE (freies Spielen)
// ======================================================================
function goArcade() {
  if (!view.arcadePlayers) view.arcadePlayers = S.players.slice(0, 2).map((p) => p.id);
  current = {
    ...common,
    render: renderArcade,
    on(act, d) {
      if (common[act]) return common[act](d);
      if (act === 'select') { view.arcade = d.id; renderArcade(); }
      if (act === 'acat') { view.acat = d.c; renderArcade(); }
      if (act === 'toggleP') {
        const set = new Set(view.arcadePlayers);
        set.has(d.id) ? set.delete(d.id) : set.add(d.id);
        view.arcadePlayers = S.players.filter((p) => set.has(p.id)).map((p) => p.id);
        renderArcade();
      }
      if (act === 'start') startArcade(ARCADE.find((g) => g.id === view.arcade));
      if (act === 'marathon') startMarathon();
      if (act === 'random') {
        const n = chosen().length;
        const ok = ARCADE.filter((g) => g.min <= n && n <= g.max);
        if (!ok.length) return toast('Wähle 2–4 Spieler aus.');
        startArcade(ok[Math.floor(Math.random() * ok.length)]);
      }
    }
  };
  renderArcade();
}
const chosen = () => playersCtl().filter((p) => view.arcadePlayers.includes(p.id));
function renderArcade() {
  const g = ARCADE.find((x) => x.id === view.arcade);
  const n = chosen().length;
  const fits = g.min <= n && n <= g.max;
  app.innerHTML = `${header('🕹️ Arcade')}
  <main class="pad-main">
    <div class="chips">${ARCADE_CATS.map(([k, l]) => `<button class="chip-btn ${(view.acat || 'all') === k ? 'on' : ''}" data-act="acat" data-c="${k}">${l}</button>`).join('')}</div>
    <div class="game-grid">${arcadeFilter(view.acat || 'all').map((x) => `<button class="game-card ${x.id === g.id ? 'sel' : ''}" style="--gc:${cardColor(x.id)}" data-act="select" data-id="${x.id}">
      ${NEW_GAMES.has(x.id) ? '<span class="badge-new">NEU</span>' : ''}${x.is3d ? '<span class="badge-3d">3D</span>' : ''}<span class="game-icon">${x.icon}</span><b>${esc(x.name)}</b><small>${esc(x.short)}</small>
      <small class="tag">${x.min === x.max ? x.min : x.min + '–' + x.max} Spieler</small></button>`).join('')}</div>
    <div class="card mt">
      <h2>Wer spielt mit?</h2>
      <div class="row wrap gap">${playersCtl().map((p) => `<button class="pick ${view.arcadePlayers.includes(p.id) ? 'on' : ''}" style="--c:${esc(p.color)}" data-act="toggleP" data-id="${p.id}">
        ${esc(p.avatar)} ${esc(p.name)} <small>${p.ctl >= 0 ? CONTROLS[p.ctl].short : 'Touch'}</small></button>`).join('')}</div>
      <p class="muted small mt">${esc(g.help)}</p>
      <div class="row gap mt start-row">
        <button class="btn btn-ok grow big-btn" data-act="start" ${fits ? '' : 'disabled'}>▶ ${esc(g.name)} starten</button>
        <button class="btn btn-ghost" data-act="random">🎲 Zufall</button>
        <button class="btn btn-ghost" data-act="marathon" title="5 zufällige Minispiele am Stück">🏃 Marathon</button>
      </div>
      ${fits ? '' : `<p class="bad-text">${esc(g.name)} ist für ${g.min === g.max ? g.min : g.min + '–' + g.max} Spieler – du hast ${n} ausgewählt.</p>`}
    </div>
  </main>`;
}
// ---------- Glücksrad: Was spielen wir? ----------
function localWheel() {
  const n = S.players.length; const nCtl = playersCtl().filter((p) => p.ctl >= 0).length;
  const pool = [
    ...QUIZ.filter((g) => (g.minUnits || 1) <= Math.max(1, units().length)).map((g) => ({ icon: g.icon, name: g.name, t: g.cat || 'quiz', id: g.id })),
    ...ARCADE.filter((g) => g.min <= Math.max(2, nCtl) && Math.max(2, nCtl) <= g.max).map((g) => ({ icon: g.icon, name: g.name, t: 'arcade', id: g.id }))
  ];
  if (n < 1) return toast('Leg zuerst Spieler an.');
  const items = pool.sort(() => Math.random() - 0.5).slice(0, 8);
  spinWheel(items, Math.floor(Math.random() * items.length), (it) => {
    if (it.t === 'arcade') { view.arcade = it.id; view.acat = 'all'; goArcade(); } else { view.quiz = it.id; goQuiz(it.t); }
    toast(`🎡 Das Rad hat entschieden: ${it.icon} ${it.name}!`, 3500);
  }, { tick: () => sfx.tick(), win: () => sfx.win() });
}

// ---------- Minispiel-Marathon: 5 Zufalls-Minispiele am Stück ----------
async function startMarathon() {
  const list = chosen();
  const fits = ARCADE.filter((g) => g.min <= list.length && list.length <= g.max);
  if (list.length < 2 || fits.length < 2) return toast('Wähle mindestens 2 Spieler aus.');
  const games = fits.sort(() => Math.random() - 0.5).slice(0, 5);
  const pts = Object.fromEntries(list.map((p) => [p.id, 0]));
  view.lastStart = () => startMarathon();
  for (let i = 0; i < games.length; i++) {
    current = { ...common };
    app.innerHTML = `${header('🏃 Minispiel-Marathon', false)}<main class="pad-main"><div class="card narrow center"><h1>🏃 Marathon</h1>
      <p class="lead">Spiel ${i + 1} von ${games.length}: <b>${esc(games[i].icon)} ${esc(games[i].name)}</b></p></div></main>`;
    const res = await runArcade(games[i], list, { title: `Marathon ${i + 1}/${games.length}` });
    if (res.every((r) => r.label === 'abgebrochen')) return goArcade();
    res.forEach((r) => { pts[r.player.id] += PLACE_POINTS[r.place - 1] ?? PLACE_POINTS[PLACE_POINTS.length - 1]; });
    if (i < games.length - 1 && (await marathonBreak(i + 1, games.length, games[i + 1], list, pts)) === 'stop') break;
  }
  const entries = list.map((p) => ({ unit: { ...p, members: [p.id] }, value: pts[p.id], label: pts[p.id] + ' Marathon-Punkte' }));
  showResults('🏃 Minispiel-Marathon', award('Minispiel-Marathon', entries));
}
function marathonBreak(done, total, next, list, pts) {
  return new Promise((resolve) => {
    const st = [...list].sort((a, b) => pts[b.id] - pts[a.id]);
    let place = 0; let lp = null;
    const ranked = st.map((p, i) => { if (pts[p.id] !== lp) { place = i + 1; lp = pts[p.id]; } return { ...p, place }; });
    current = { ...common, on(act, d) { if (common[act]) return common[act](d); if (act === 'mgo') resolve('go'); if (act === 'mstop') resolve('stop'); } };
    app.innerHTML = `${header('🏃 Minispiel-Marathon', false)}
    <main class="pad-main"><div class="card narrow center">
      <h1>🏃 Zwischenstand</h1><p class="lead">Spiel <b>${done}</b> von ${total} geschafft</p>
      ${podium(ranked)}
      ${ranked.map((p) => `<div class="row between list-row"><span>${p.place}. ${chip(p)}</span><b>${pts[p.id]} Pkt</b></div>`).join('')}
      <div class="banner mt">Als Nächstes: <b>${esc(next.icon)} ${esc(next.name)}</b></div>
      <div class="row gap mt center-row"><button class="btn btn-primary big-btn" data-act="mgo">▶ Weiter</button>
      <button class="btn btn-ghost" data-act="mstop" data-confirm="Marathon beenden? Es zählt der aktuelle Stand.">🏁 Beenden</button></div>
    </div></main>`;
  });
}

async function startArcade(game) {
  const list = chosen();
  view.lastStart = () => startArcade(game);
  const res = await runArcade(game, list);
  if (res.every((r) => r.label === 'abgebrochen')) return goArcade();
  const entries = res.map((r) => ({ unit: { ...r.player, members: [r.player.id] }, value: 100 - r.place, label: r.label }));
  showResults(game.name, award(game.name, entries));
}

// ======================================================================
//  PARTY-BRETT
// ======================================================================
function goBoard() {
  if (!view.boardPlayers) view.boardPlayers = S.players.slice(0, 4).map((p) => p.id);
  current = {
    ...common,
    render: renderBoardSetup,
    on(act, d) {
      if (common[act]) return common[act](d);
      if (act === 'toggleP') {
        const set = new Set(view.boardPlayers);
        if (set.has(d.id)) set.delete(d.id); else if (set.size < 4) set.add(d.id); else toast('Maximal 4 Spieler auf dem Brett.');
        view.boardPlayers = S.players.filter((p) => set.has(p.id)).map((p) => p.id);
        renderBoardSetup();
      }
      if (act === 'resume') { resumeBoard(boardExit); }
      if (act === 'discard') { clearSave(); renderBoardSetup(); }
      if (act === 'start') {
        const pl = playersCtl().filter((p) => view.boardPlayers.includes(p.id));
        if (pl.length < 2) return toast('Mindestens 2 Spieler!');
        const s = readForm('board', BOARD_SETTINGS);
        clearSave();
        view.lastStart = () => { clearSave(); startBoard(pl, s, boardExit); };
        startBoard(pl, s, boardExit);
      }
    }
  };
  renderBoardSetup();
}
function boardExit(entries) {
  if (!entries) return // ======================================================================
//  ONLINE (wird erst geladen, wenn man es braucht – lokal geht alles ohne Internet-Datenbank)
// ======================================================================
function goOnline(code = '') {
  current = { on() {} };
  app.innerHTML = '<p class="pad center muted">⏳ Verbinde …</p>';
  import('./online/online.js')
    .then((m) => m.openOnline(() => goHome(), code))
    .catch((e) => { console.error(e); toast('Online-Modus konnte nicht laden: ' + e.message); goHome(); });
}

const urlCode = new URLSearchParams(location.search).get('code');
if (urlCode) goOnline(urlCode); else goHome();
  showResults('Party-Brett', award('Party-Brett', entries));
}
function renderBoardSetup() {
  const pl = playersCtl();
  app.innerHTML = `${header('🎲 Party-Brett')}
  <main class="pad-main">
    ${hasSave() ? `<div class="card banner-ok mb"><h2>💾 Gespeichertes Spiel gefunden</h2>
      <div class="row gap"><button class="btn btn-primary big-btn" data-act="resume">▶ Fortsetzen</button>
      <button class="btn btn-small" data-act="discard" data-confirm="Gespeichertes Spiel löschen?">Löschen</button></div></div>` : ''}
    <div class="card">
      <h2>So geht's</h2>
      <ul class="rules">
        <li>Reihum würfeln (1–10 oder mit dem Würfel deines Charakters) und ziehen. 🔵 +3 Münzen, 🔴 −3 Münzen.</li>
        <li>🪧 An Weggabelungen entscheidest du: Hauptweg oder Abkürzung (manchmal mit Gefahren oder Eintritt).</li>
        <li>⭐ Wer am Stern vorbeikommt, kann ihn kaufen. Danach wandert der Stern weiter.</li>
        <li>❓ Ereignis · ⚔️ Duell um Münzen · 🛒 Laden (Würfel-Items, Klau-Handschuh) · 👹 Graf Raffzahn · 🎰 Glücksrad</li>
        <li>🎮 Nach jeder Runde ein Action-Minispiel: Sieger +10 Münzen.</li>
        <li>🏆 Am Ende gewinnt, wer die meisten Sterne hat (bei Gleichstand: Münzen).</li>
      </ul>
    </div>
    <div class="card mt">
      <h2>Wer spielt mit? (2–4)</h2>
      <div class="row wrap gap">${pl.map((p) => `<button class="pick ${view.boardPlayers.includes(p.id) ? 'on' : ''}" style="--c:${esc(p.color)}" data-act="toggleP" data-id="${p.id}">
        ${esc(p.avatar)} ${esc(p.name)} <small>${p.ctl >= 0 ? CONTROLS[p.ctl].short : 'Touch'}</small></button>`).join('')}</div>
      <h3 class="mt">Karte</h3>${mapPicker((S.settings.board || {}).map || 'insel')}
      ${formHtml('board', BOARD_SETTINGS)}
      <button class="btn btn-ok w100 mt big-btn" data-act="start">🎲 Party starten</button>
    </div>
  </main>`;
}

// ======================================================================
//  ERGEBNIS
// ======================================================================
function showResults(gameName, ranking) {
  const medal = (p) => ['🥇', '🥈', '🥉'][p - 1] || p + '.';
  const scores = [...S.players].sort((a, b) => (S.scores[b.id] || 0) - (S.scores[a.id] || 0));
  sfx.win(); setTimeout(() => confetti(), 150);
  current = {
    ...common,
    on(act, d) {
      if (common[act]) return common[act](d);
      if (act === 'again' && view.lastStart) view.lastStart();
    }
  };
  app.innerHTML = `${header('🏁 Ergebnis')}
  <main class="pad-main"><div class="card narrow">
    <h1>🏁 ${esc(gameName)}</h1>
    ${podium(ranking)}
    ${ranking.map((r) => `<div class="row between list-row result-row"><span class="lead">${medal(r.place)} ${chip(r)}</span><span>${esc(r.label)}</span><b class="plus">+${r.points}</b></div>`).join('')}
    <h2 class="mt">🏆 Gesamtwertung</h2>
    ${scores.map((p, i) => `<div class="row between list-row"><span>${i + 1}. ${chip(p)}</span><b>${S.scores[p.id] || 0}</b></div>`).join('')}
    <div class="row gap mt">
      <button class="btn btn-primary grow big-btn" data-act="home">Zum Menü</button>
      ${view.lastStart ? '<button class="btn btn-ghost" data-act="again">🔁 Nochmal</button>' : ''}
    </div>
  </div></main>`;
}

// ======================================================================
//  ONLINE (wird erst geladen, wenn man es braucht – lokal geht alles ohne Internet-Datenbank)
// ======================================================================
function goOnline(code = '') {
  current = { on() {} };
  app.innerHTML = '<p class="pad center muted">⏳ Verbinde …</p>';
  import('./online/online.js')
    .then((m) => m.openOnline(() => goHome(), code))
    .catch((e) => { console.error(e); toast('Online-Modus konnte nicht laden: ' + e.message); goHome(); });
}

const urlCode = new URLSearchParams(location.search).get('code');
if (urlCode) goOnline(urlCode); else goHome();

installMusicButton();
installClickRescue();   // verlorene Klicks retten (siehe ui.js)
