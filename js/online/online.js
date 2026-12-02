// =====================================================================
//  ONLINE-MODUS – Lobby mit Code, Spielauswahl, Anzeige auf jedem Gerät
//  Jeder spielt auf SEINEM Gerät (PC: WASD/Pfeiltasten, Handy: Touch).
// =====================================================================
import { ONLINE_ROOT, CONTROLS, PLACE_POINTS } from '../config.js';
import { dbGet, dbSet, dbUpdate, dbRemove, dbListen, dbOnDisconnectUpdate, dbCancelDisconnect, onConnected } from './db.js';
import { Room } from './room.js';
import { musicOn, musicIcon } from '../music.js';
import { TEAM_DEFS, S } from '../state.js';
import { esc, show, chip, toast, AVATARS, COLORS, confetti, podium, spinWheel, floatEmote } from '../ui.js';
import { formHtml, formView, readForm } from '../forms.js';
import { ONLINE_QUIZ, NEW_QUIZ } from './quiz/index.js';
import { ARCADE, NEW_GAMES, cardColor, ARCADE_CATS, arcadeFilter } from '../arcade/index.js';
import { BOARD_SETTINGS } from '../board/board.js';
import { mapPicker } from '../board/mappick.js';
import { hostArcade, syncArcadeView } from './net-arcade.js';
import { hostStartBoard, syncBoardView, resetBoardView, isBoardRunning, hostStopBoard } from './net-board.js';
import { sfx } from '../sound.js';
import { setBusyHandler } from '../quiz/helpers.js';
import { aiStatus, aiStatusText } from '../ai.js';

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* egal */ } }
};
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let app = null;
let exitFn = null;
let room = null;
let unlisten = null;
let connected = false;
let screenKey = '';
const view = {
  name: store.get('on_name', ''), avatar: store.get('on_avatar', AVATARS[Math.floor(Math.random() * AVATARS.length)]),
  code: '', error: '', tab: 'quiz', quiz: ONLINE_QUIZ[0].id, arcade: ARCADE[0].id, picks: null
};
const local = {}; // lokaler Zustand für Quiz-Ansichten (z. B. Joker-Menü)

// ---------------------------------------------------------------------
export function openOnline(exit, code = '') {
  app = document.getElementById('app');
  exitFn = exit;
  view.code = (code || store.get('on_code', '')).toUpperCase();
  const pid = view.code && sessionStorage.getItem('pid_' + view.code);
  screenKey = '';
  if (pid) {
    dbGet(`${ONLINE_ROOT}/${view.code}/players/${pid}`).then((p) => { if (p?.name) connect(view.code, pid); else renderEntry(); }).catch(() => renderEntry());
  } else renderEntry();
}

function header(extra = '') {
  return `<header class="topbar"><div class="row gap"><button class="btn btn-small" data-on="leave">← Menü</button>
    <span class="logo">ONLINE</span>${room ? `<span class="pill">Code: <b class="code-small">${esc(room.code)}</b></span>` : ''}</div>
    <div class="row gap-s">${extra}${room ? '<button class="btn btn-small icon-btn" data-emotes title="Reaktion senden">😀</button>' : ''}<button class="btn btn-small icon-btn${musicOn() ? ' on' : ''}" data-music title="Musik">${musicIcon()}</button></div></header>`;
}

// ---------------------------------------------------------------------
//  1) Lobby erstellen / beitreten
// ---------------------------------------------------------------------
function renderEntry() {
  screenKey = 'entry';
  app.innerHTML = `${header()}
  <main class="pad-main"><div class="card narrow">
    <h1>🌐 Online spielen</h1>
    <p class="muted">Jeder spielt auf seinem eigenen Gerät – PC mit WASD/Pfeiltasten oder Handy mit Touch. Teilt den Lobby-Code (z. B. im Discord).</p>
    <label class="field"><span>Dein Name</span><input id="on-name" maxlength="14" autocomplete="off" value="${esc(view.name)}" data-on-enter="join"></label>
    <p class="field-label">Deine Figur</p>
    <div class="avatars">${AVATARS.map((a) => `<button class="av ${a === view.avatar ? 'sel' : ''}" data-on="avatar" data-a="${a}">${a}</button>`).join('')}</div>
    <div class="grid2 mt">
      <div class="card"><h2>👑 Neue Lobby</h2><p class="muted small">Du bist Gastgeber und wählst die Spiele.</p>
        <button class="btn btn-primary w100" data-on="create">Lobby erstellen</button></div>
      <div class="card"><h2>🔑 Beitreten</h2>
        <input id="on-code" class="code-input" maxlength="6" placeholder="CODE" autocomplete="off" value="${esc(view.code)}" data-on-enter="join">
        <button class="btn btn-ok w100 mt" data-on="join">Beitreten</button></div>
    </div>
    ${view.error ? `<p class="bad-text mt">${esc(view.error)}</p>` : ''}
  </div></main>`;
}
const readEntry = () => {
  const n = document.getElementById('on-name'); const c = document.getElementById('on-code');
  if (n) view.name = n.value.trim().slice(0, 14);
  if (c) view.code = c.value.trim().toUpperCase();
};

async function createLobby() {
  readEntry();
  if (!view.name) { view.error = 'Bitte gib deinen Namen ein.'; return renderEntry(); }
  try {
    let code = '';
    for (let t = 0; t < 30 && !code; t++) {
      let c = '';
      for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!(await dbGet(`${ONLINE_ROOT}/${c}/meta`))) code = c;
    }
    const pid = 'p' + Math.random().toString(36).slice(2, 10);
    await dbSet(`${ONLINE_ROOT}/${code}`, {
      meta: { created: Date.now(), host: pid, status: 'lobby', hostOnline: true },
      settings: { teamMode: 'solo', teamCount: 2 },
      players: { [pid]: { name: view.name, avatar: view.avatar, color: COLORS[0], role: 'player', team: null, joined: Date.now(), online: true } }
    });
    await Promise.all([dbRemove(`${ONLINE_ROOT}/${code}EM`), dbRemove(`${ONLINE_ROOT}/${code}LV`)]);   // Reste einer früheren Lobby mit gleichem Code
    remember(code, pid);
    connect(code, pid);
  } catch (e) {
    console.error(e);
    view.error = 'Keine Verbindung zur Datenbank: ' + e.message + ' (Regeln in Firebase eingefügt? Siehe ANLEITUNG.md)';
    renderEntry();
  }
}

async function joinLobby() {
  readEntry();
  if (!view.name || !view.code) { view.error = 'Bitte Name und Code eingeben.'; return renderEntry(); }
  try {
    const code = view.code;
    const meta = await dbGet(`${ONLINE_ROOT}/${code}/meta`);
    if (!meta) { view.error = 'Diese Lobby gibt es nicht. Code richtig?'; return renderEntry(); }
    const players = (await dbGet(`${ONLINE_ROOT}/${code}/players`)) || {};
    let pid = sessionStorage.getItem('pid_' + code);
    const same = Object.entries(players).find(([, p]) => p?.name && p.name.toLowerCase() === view.name.toLowerCase());
    if (same) {
      if (same[1].online && same[0] !== pid) { view.error = 'Der Name ist in dieser Lobby schon vergeben.'; return renderEntry(); }
      pid = same[0];
    }
    if (!pid) pid = 'p' + Math.random().toString(36).slice(2, 10);
    const old = players[pid] || {};
    const used = Object.values(players).map((p) => p?.color);
    await dbSet(`${ONLINE_ROOT}/${code}/players/${pid}`, {
      name: view.name, avatar: view.avatar, color: old.color || COLORS.find((c) => !used.includes(c)) || COLORS[Object.keys(players).length % COLORS.length],
      role: old.role || 'player', team: old.team || null, joined: old.joined || Date.now(), online: true
    });
    remember(code, pid);
    connect(code, pid);
  } catch (e) {
    console.error(e);
    view.error = 'Verbindung fehlgeschlagen: ' + e.message;
    renderEntry();
  }
}
function remember(code, pid) {
  sessionStorage.setItem('pid_' + code, pid);
  store.set('on_name', view.name); store.set('on_avatar', view.avatar); store.set('on_code', code);
  history.replaceState(null, '', location.pathname + '?code=' + code);
}

// ---------------------------------------------------------------------
//  2) Verbinden & Datenbank beobachten
// ---------------------------------------------------------------------
let tickTimer = 0;
function connect(code, pid) {
  room = new Room(code, pid);
  emoteSeen = null; lastWheel = null;
  installEmoteTray();
  screenKey = '';
  unlisten = dbListen(room.path, onRoom);
  // Emoji-Reaktionen in einem eigenen kleinen Bereich (z. B. "ABCDEM"), damit sie nicht jedes Mal den ganzen Raum neu laden
  const offEm = dbListen(room.path + 'EM', (em) => { if (room) handleEmotes(em); });
  const off0 = unlisten; unlisten = () => { off0(); offEm(); };
  setupPresence();
  installHostHandlers();
  clearInterval(tickTimer);
  tickTimer = setInterval(() => {
    if (!room?.isHost || room.data?.meta?.status !== 'quiz') return;
    const q = room.quiz; const mod = q && ONLINE_QUIZ.find((m) => m.id === q.id);
    try { mod?.tick?.(room); } catch (e) { console.error(e); }
  }, 250);
}
onConnected((ok) => { connected = ok; setupPresence(); });
function setupPresence() {
  if (!room || !connected) return;
  dbOnDisconnectUpdate(`${room.path}/players/${room.pid}`, { online: false });
  dbUpdate(`${room.path}/players/${room.pid}`, { online: true });
  if (room?.isHost) { dbOnDisconnectUpdate(`${room.path}/meta`, { hostOnline: false }); dbUpdate(`${room.path}/meta`, { hostOnline: true }); }
}

function installHostHandlers() {
  room.handlers.quiz = (cmd) => {
    const q = room.quiz;
    if (!q || (cmd.data.run && +cmd.data.run !== q.run)) return;
    const mod = ONLINE_QUIZ.find((m) => m.id === q.id);
    cmd.unit = room.unitOf(cmd.from);
    cmd.isHost = cmd.from === room.data?.meta?.host;
    mod?.commands?.[cmd.type]?.(room, cmd);
  };
}

function leave(msg = '') {
  if (room) { dbCancelDisconnect(`${room.path}/players/${room.pid}`); sessionStorage.removeItem('pid_' + room.code); }
  unlisten?.(); unlisten = null;
  clearInterval(tickTimer);
  syncArcadeView({ data: null });
  resetBoardView();
  hostStopBoard();
  room = null;
  document.querySelector('.emote-tray')?.remove();
  view.error = msg;
  history.replaceState(null, '', location.pathname);
  if (msg) renderEntry(); else exitFn();
}

function onRoom(data) {
  if (!room) return;
  room.data = data;
  if (!data) return leave('Die Lobby wurde geschlossen.');
  if (!data.players?.[room.pid]?.name) return leave('Du wurdest aus der Lobby entfernt.');
  if (room.isHost) hostDuties();
  syncArcadeView(room);
  render();
  handleWheel(data.meta?.wheel);
}

// ---------- Emoji-Reaktionen ----------
const EMOTES = ['👏', '😂', '🔥', '😱', '🎉', '👀', '💀', '❤️'];
let emoteSeen = null; let emoteLast = 0;
function installEmoteTray() {
  document.querySelector('.emote-tray')?.remove();
  const tray = document.createElement('div');
  tray.className = 'emote-tray';
  tray.innerHTML = `<div class="emote-list">${EMOTES.map((e) => `<button data-emote="${e}" title="Reaktion senden">${e}</button>`).join('')}</div><button class="emote-toggle" title="Reaktionen">😀</button>`;
  let closeT = 0;
  const autoClose = () => { clearTimeout(closeT); closeT = setTimeout(() => tray.classList.remove('open'), 3500); };
  tray.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    b.blur(); autoClose();
    if (b.classList.contains('emote-toggle')) { tray.classList.toggle('open'); return; }
    if (!room || Date.now() - emoteLast < 600) return;
    emoteLast = Date.now();
    dbSet(room.path + 'EM/' + room.pid, { e: b.dataset.emote, at: Date.now() });
  });
  document.body.appendChild(tray);
  // Knopf "😀" in der Kopfzeile öffnet die Reaktionen (im Minispiel gibt es den runden Knopf unten rechts)
  if (!emoteHeaderBound) {
    emoteHeaderBound = true;
    document.addEventListener('click', (ev) => {
      if (!ev.target.closest?.('[data-emotes]')) return;
      const t = document.querySelector('.emote-tray'); if (!t) return;
      t.classList.toggle('open'); ev.target.closest('[data-emotes]').blur();
      clearTimeout(t.__closeT); t.__closeT = setTimeout(() => t.classList.remove('open'), 3500);
    });
  }
}
let emoteHeaderBound = false;
function handleEmotes(em) {
  em = em || {};
  if (!emoteSeen) { emoteSeen = Object.fromEntries(Object.entries(em).map(([k, v]) => [k, v?.at || 0])); return; }
  Object.entries(em).forEach(([pid, v]) => {
    if (!v || !v.at || v.at <= (emoteSeen[pid] || 0)) return;
    emoteSeen[pid] = v.at;
    if (Date.now() - v.at < 6000 && EMOTES.includes(v.e)) floatEmote(v.e, room.player(pid));
  });
}

// ---------- Glücksrad (alle sehen es drehen) ----------
let lastWheel = null;
function handleWheel(w) {
  if (!w || !w.at) return;
  if (lastWheel === null) { lastWheel = w.at; if (Date.now() - w.at > 5000) return; }
  else if (w.at === lastWheel) return;
  lastWheel = w.at;
  spinWheel(w.items || [], w.idx || 0, (it) => {
    if (!room?.isHost || !it) return;
    view.tab = it.t;
    if (it.t === 'arcade') view.arcade = it.id; else view.quiz = it.id;
    selInfo(); render();
  }, { tick: () => sfx.tick(), win: () => sfx.win() });
}
function wheelItems() {
  const n = room.playing().length;
  const pool = [
    ...ONLINE_QUIZ.filter((g) => (g.minUnits || 1) <= Math.max(1, n)).map((g) => ({ icon: g.icon, name: g.name, t: g.cat === 'party' ? 'party' : 'quiz', id: g.id })),
    ...ARCADE.filter((g) => g.min <= n && n <= g.max).map((g) => ({ icon: g.icon, name: g.name, t: 'arcade', id: g.id }))
  ];
  return pool.sort(() => Math.random() - 0.5).slice(0, 8);
}

// ---------- Minispiel-Marathon ----------
let marathonNext = null;
function renderMarathon(main) {
  const m = room.data.marathon || {};
  const st = (m.standings || []).slice().sort((a, b) => b.pts - a.pts);
  let place = 0; let lastPts = null;
  const ranked = st.map((x, i) => { if (x.pts !== lastPts) { place = i + 1; lastPts = x.pts; } return { ...x, place }; });
  show(main, `<div class="card narrow center"><h1>🏃 Minispiel-Marathon</h1>
    <p class="lead">Zwischenstand nach Spiel <b>${m.i || 0}</b> von ${m.n || 0}</p>
    ${podium(ranked)}
    ${ranked.map((x) => `<div class="row between list-row"><span>${x.place}. ${chip(x)}</span><b>${x.pts} Pkt</b></div>`).join('')}
    ${m.next ? `<div class="banner mt">Als Nächstes: <b>${esc(m.next.icon)} ${esc(m.next.name)}</b></div>` : ''}
    ${room.isHost ? `<div class="row gap mt center-row"><button class="btn btn-primary big-btn" data-on="marathonGo">▶ Weiter</button><button class="btn btn-ghost" data-on="marathonStop" data-confirm="Marathon beenden? Es zählt der aktuelle Stand.">🏁 Beenden</button></div>` : '<p class="muted mt">Warte auf den Gastgeber …</p>'}</div>`);
}

function hostDuties() {
  room.processCommands();
  const d = room.data;
  if (d?.meta?.status === 'lobby' && d.settings?.teamMode === 'teams') {
    const ids = TEAM_DEFS.slice(0, d.settings.teamCount || 2).map((t) => t.id);
    const ps = room.playing();
    const missing = ps.filter((p) => !ids.includes(p.team));
    if (missing.length) {
      const count = Object.fromEntries(ids.map((id) => [id, 0]));
      ps.forEach((p) => { if (ids.includes(p.team)) count[p.team]++; });
      const patch = {};
      missing.forEach((p) => { const t = ids.reduce((a, b) => (count[a] <= count[b] ? a : b)); count[t]++; patch[`players/${p.id}/team`] = t; });
      room.update(patch);
    }
  }
  // Arcade-Reste nach Neuladen des Gastgebers aufräumen
  if (d?.arcade && !room.handlers.arcade && room.once('cleanup-' + d.arcade.run)) room.remove('arcade');
}

// ---------------------------------------------------------------------
//  3) Anzeige je nach Spielphase
// ---------------------------------------------------------------------
function render() {
  const d = room.data;
  const status = d.meta?.status || 'lobby';
  if (screenKey !== status) {
    if (screenKey === 'board') resetBoardView();
    screenKey = status;
    app.innerHTML = status === 'board'
      ? `<div id="on-main"></div>`
      : `${header('<span id="on-head"></span>')}<div id="on-warn"></div><main class="pad-main" id="on-main"></main>`;
  }
  const warn = (d.meta?.hostOnline === false && !room.isHost ? '<div class="banner banner-bad">⚠️ Der Gastgeber ist gerade nicht verbunden …</div>' : '')
    + (d.meta?.busy ? `<div class="banner busy-banner">⏳ ${esc(d.meta.busy)}</div>` : '');
  show(document.getElementById('on-warn'), warn);
  show(document.getElementById('on-head'), `<span class="pill">👥 ${room.allPlayers().filter((p) => p.online).length}</span><span class="pill">⭐ ${d.scores?.[room.pid] || 0}</span>`);
  const main = document.getElementById('on-main');
  if (status === 'lobby') renderLobby(main);
  else if (status === 'quiz') renderQuiz(main);
  else if (status === 'board') syncBoardView(room, main, { onAbort: () => room.update({ 'meta/status': 'lobby', board: null, arcade: null }) });
  else if (status === 'results') renderResults(main);
  else if (status === 'marathon') renderMarathon(main);
  else if (status === 'arcade' && !d.arcade) show(main, '<p class="muted center">🕹️ Arcade wird gestartet …</p>');
}

// ---------- Lobby ----------
function renderLobby(main) {
  const d = room.data;
  if (!main.querySelector('#lb-top')) {
    main.innerHTML = `<div class="lobby">
      <section class="col-l"><div class="card" id="lb-top"></div><div class="card" id="lb-players"></div><div class="card" id="lb-scores"></div></section>
      <section class="col-r"><div class="card" id="lb-games"></div><div class="card" id="lb-settings"></div></section></div>`;
  }
  const invite = location.origin + location.pathname + '?code=' + room.code;
  show(main.querySelector('#lb-top'), `
    <div class="join"><div><p class="muted">Lobby-Code</p><div class="code-big">${esc(room.code)}</div></div>
    <div><button class="btn btn-ghost" data-on="copy" data-link="${esc(invite)}">🔗 Einladungslink kopieren</button></div></div>`);

  const teams = d.settings?.teamMode === 'teams';
  const hostId = d.meta?.host;
  const ps = room.allPlayers();
  const row = (p) => `<div class="prow ${p.online ? '' : 'faded'}" style="--c:${esc(p.color)}">
      <span class="prow-av">${esc(p.avatar)}</span>
      <span class="prow-name"><b>${esc(p.name)}${p.id === room.pid ? ' (du)' : ''}</b><small>${p.id === hostId ? '👑 Gastgeber' : ''}${p.role === 'mod' ? ' · 🎛️ moderiert nur' : ''}${p.online ? '' : ' · offline'}</small></span>
      ${teams && p.role !== 'mod' ? `<button class="chip chip-btn" style="--c:${TEAM_DEFS.find((t) => t.id === p.team)?.color || '#64748b'}" ${room.isHost ? `data-on="cycle" data-id="${p.id}"` : 'disabled'}>${esc(TEAM_DEFS.find((t) => t.id === p.team)?.name || '…')}</button>` : ''}
      ${room.isHost && p.id !== room.pid ? `<button class="btn btn-small btn-bad" data-on="kick" data-id="${p.id}" data-confirm="${esc(p.name)} entfernen?">✕</button>` : ''}
    </div>`;
  show(main.querySelector('#lb-players'), `<h2>👥 Spieler (${ps.length})</h2>${ps.map(row).join('')}
    ${room.isHost ? `<div class="seg mt">
      <button class="${teams ? '' : 'on'}" data-on="teamMode" data-mode="solo">Jeder gegen jeden</button>
      <button class="${teams ? 'on' : ''}" data-on="teamMode" data-mode="teams">Teams (z. B. 2 gegen 2)</button></div>
      ${teams ? `<div class="row gap-s wrap">Teams: ${[2, 3, 4].map((n) => `<button class="btn btn-small ${n === (d.settings.teamCount || 2) ? 'on' : ''}" data-on="teamCount" data-n="${n}">${n}</button>`).join('')}
        <button class="btn btn-small" data-on="shuffle">🔀 Mischen</button></div><p class="muted small">Teams gelten für Quiz-Spiele.</p>` : ''}
      <label class="field check mt"><input type="checkbox" data-on-change="hostRole" ${room.me?.role === 'mod' ? 'checked' : ''}> 🎛️ Ich moderiere nur (spiele nicht mit, sehe Lösungen)</label>`
    : `<p class="muted small mt">${teams ? 'Teams werden vom Gastgeber eingeteilt.' : ''}</p>`}`);

  const scores = room.allPlayers().filter((p) => p.role !== 'mod').sort((a, b) => (d.scores?.[b.id] || 0) - (d.scores?.[a.id] || 0));
  show(main.querySelector('#lb-scores'), `<h2>🏆 Gesamtwertung</h2>${scores.map((p, i) => `<div class="row between list-row"><span>${i + 1}. ${chip(p)}</span><b>${d.scores?.[p.id] || 0}</b></div>`).join('')}
    ${room.isHost && scores.length ? '<button class="btn btn-small mt" data-on="resetScores" data-confirm="Gesamtwertung auf 0 setzen?">Zurücksetzen</button>' : ''}`);

  // Spielauswahl: Der Gastgeber bedient sie, alle anderen sehen live dasselbe (nur ansehen)
  const ro = !room.isHost;
  const v = ro ? { ...DEFAULT_VIEW, ...(d.meta?.view || {}) } : view;
  const playing = room.playing();
  if (!ro) {
    if (!view.picks) view.picks = playing.map((p) => p.id);
    view.picks = view.picks.filter((id) => playing.some((p) => p.id === id));
    playing.forEach((p) => { if (!view.picks.includes(p.id) && view.knownIds && !view.knownIds.includes(p.id)) view.picks.push(p.id); });
    view.knownIds = playing.map((p) => p.id);
  }
  const picks = Array.isArray(v.picks) ? v.picks : playing.map((p) => p.id);
  const tabs = `<div class="seg">${[['quiz', '🧠 Quiz'], ['party', '🎉 Party'], ['arcade', '🕹️ Arcade'], ['board', '🎲 Brett']].map(([k, l]) => `<button class="${v.tab === k ? 'on' : ''}" data-on="tab" data-t="${k}">${l}</button>`).join('')}</div>`;
  let list = '';
  let quizId = v.quiz;
  if (v.tab === 'quiz' || v.tab === 'party') {
    const cat = v.tab; const mods = ONLINE_QUIZ.filter((g) => (g.cat || 'quiz') === cat);
    if (!mods.some((g) => g.id === quizId)) { quizId = mods[0].id; if (!ro) view.quiz = quizId; }
    list = `<div class="game-grid">${mods.map((g) => `<button class="game-card ${g.id === quizId ? 'sel' : ''}" style="--gc:${cardColor(g.id)}" data-on="selQuiz" data-id="${g.id}">${NEW_QUIZ.has(g.id) ? '<span class="badge-new">NEU</span>' : ''}<span class="game-icon">${g.icon}</span><b>${esc(g.name)}</b><small>${esc(g.short)}</small><small class="tag">ab ${g.minUnits || 1}</small></button>`).join('')}</div>`;
  }
  if (v.tab === 'arcade') list = `<div class="chips">${ARCADE_CATS.map(([k, l]) => `<button class="chip-btn ${(v.acat || 'all') === k ? 'on' : ''}" data-on="acat" data-c="${k}">${l}</button>`).join('')}</div><div class="game-grid">${arcadeFilter(v.acat || 'all').map((g) => `<button class="game-card ${g.id === v.arcade ? 'sel' : ''}" style="--gc:${cardColor(g.id)}" data-on="selArcade" data-id="${g.id}">${NEW_GAMES.has(g.id) ? '<span class="badge-new">NEU</span>' : ''}${g.is3d ? '<span class="badge-3d">3D</span>' : ''}<span class="game-icon">${g.icon}</span><b>${esc(g.name)}</b><small>${esc(g.short)}</small><small class="tag">${g.min === g.max ? g.min : g.min + '–' + g.max} Spieler</small></button>`).join('')}</div>`;
  if (v.tab === 'board') list = `<p>Würfeln, Münzen & Sterne sammeln, nach jeder Runde ein Action-Minispiel. Jeder würfelt auf seinem Gerät (Leertaste/Enter oder Knopf).</p>`;
  const roNote = ro ? '<div class="banner ro-banner">⏳ Warte auf den Gastgeber – 👀 du siehst live, was er auswählt. Starten kann nur er.</div>' : '';
  show(main.querySelector('#lb-games'), `${roNote}<div class="row between"><h2>🎮 ${ro ? 'Der Gastgeber wählt …' : 'Spiel wählen'}</h2>${ro ? '' : '<button class="btn btn-small btn-primary" data-on="wheel">🎡 Glücksrad</button>'}</div>
    <fieldset class="lobby-pick ${ro ? 'ro' : ''}" ${ro ? 'disabled' : ''}>${tabs}${list}</fieldset>
    ${ro ? '<p class="muted small mt">Steuerung in Action-Spielen: WASD oder Pfeiltasten + Leertaste/Enter. Am Handy erscheinen Touch-Knöpfe.</p>' : ''}`);

  // Einstellungen (nur neu zeichnen, wenn sich die Auswahl ändert → Eingaben bleiben erhalten)
  const picker = (max) => `<p class="field-label mt">Wer spielt mit? <span class="muted small">(${max ? 'max. ' + max : ''})</span></p>
    <div class="row wrap gap">${playing.map((p) => `<button class="pick ${picks.includes(p.id) ? 'on' : ''}" style="--c:${esc(p.color)}" data-on="pick" data-id="${p.id}">${esc(p.avatar)} ${esc(p.name)}</button>`).join('')}</div>`;
  const startBtn = (attr, label) => (ro ? `<button class="btn btn-ok w100 mt big-btn ro-start" disabled>⏳ Nur der Gastgeber kann starten</button>` : `<button class="btn btn-ok w100 mt big-btn" data-on="${attr}">${label}</button>`);
  const form = (key, fields) => (ro ? formView(fields, v.set || {}) : formHtml(key, fields));
  let html = '';
  if (v.tab === 'quiz' || v.tab === 'party') {
    const mod = ONLINE_QUIZ.find((g) => g.id === quizId);
    html = `<h2>${mod.icon} ${esc(mod.name)}</h2><p class="muted small">${esc(mod.short || '')}</p>${ro ? '' : `<p class="small muted" id="ai-status">${aiText()}</p>`}${form('on_' + mod.id, mod.settings)}${startBtn('startQuiz', '▶ Spiel starten')}`;
  } else if (v.tab === 'arcade') {
    const g = ARCADE.find((x) => x.id === v.arcade) || ARCADE[0];
    html = `<h2>${g.icon} ${esc(g.name)}</h2><p class="muted">${esc(g.help)}</p>${picker(g.max)}
      ${startBtn('startArcade', '▶ ' + esc(g.name) + ' starten')}
      ${ro ? '' : '<button class="btn btn-ghost w100 mt" data-on="startMarathon">🏃 Marathon: 5 Zufalls-Minispiele am Stück</button>'}`;
  } else {
    html = `<h2>🎲 Party-Brett</h2>${mapPicker(ro ? (v.set?.map || 'insel') : ((S.settings.on_board || {}).map || 'insel'))}${form('on_board', BOARD_SETTINGS)}${picker(4)}${startBtn('startBoard', '🎲 Party starten')}`;
  }
  show(main.querySelector('#lb-settings'), ro ? `<fieldset class="ro" disabled>${html}</fieldset>` : html);
  if (!ro) publishView();
}

// ---------- Quiz ----------
function renderQuiz(main) {
  const q = room.quiz;
  const mod = q && ONLINE_QUIZ.find((m) => m.id === q.id);
  if (!mod) return show(main, '<p class="muted">Lade …</p>');
  if (local.run !== q.run) { Object.keys(local).forEach((k) => delete local[k]); local.run = q.run; }
  const ctx = {
    room, g: q, units: q.units || [], pid: room.pid, unit: room.unitOf(room.pid),
    isHost: room.isHost, hostPlays: room.hostPlays, local
  };
  let body;
  try { body = mod.view(ctx); } catch (e) { console.error(e); body = `<p class="bad-text">Fehler: ${esc(e.message)}</p>`; }
  show(main, `<div class="row between mb"><h2>${mod.icon} ${esc(mod.name)}</h2>
    ${room.isHost ? '<button class="btn btn-small btn-bad" data-on="abortQuiz" data-confirm="Spiel abbrechen? Es gibt keine Punkte.">✕ Abbrechen</button>' : ''}</div>
    <div id="game" class="card stage">${body}</div>`);
  try { mod.after?.(ctx, document.getElementById('game')); } catch (e) { console.error(e); }
  const inp = document.getElementById('ans-input');
  if (inp && !inp.__f) { inp.__f = true; inp.focus(); }
}

// ---------- Ergebnis ----------
let confettiFor = '';
function renderResults(main) {
  const d = room.data; const r = d.results || { ranking: [] };
  const ck = (r.gameName || '') + JSON.stringify((r.ranking || []).map((x) => x.points));
  if (ck !== confettiFor) { confettiFor = ck; setTimeout(() => confetti(), 150); }
  const medal = (p) => ['🥇', '🥈', '🥉'][p - 1] || p + '.';
  const scores = room.allPlayers().filter((p) => p.role !== 'mod').sort((a, b) => (d.scores?.[b.id] || 0) - (d.scores?.[a.id] || 0));
  show(main, `<div class="card narrow"><h1>🏁 ${esc(r.gameName || 'Ergebnis')}</h1>
    ${podium(r.ranking)}
    ${(r.ranking || []).map((x) => `<div class="row between list-row result-row"><span class="lead">${medal(x.place)} ${chip(x)}</span><span>${esc(x.label)}</span><b class="plus">+${x.points}</b></div>`).join('')}
    <h2 class="mt">🏆 Gesamtwertung</h2>${scores.map((p, i) => `<div class="row between list-row"><span>${i + 1}. ${chip(p)}</span><b>${d.scores?.[p.id] || 0}</b></div>`).join('')}
    ${room.isHost ? '<button class="btn btn-primary w100 mt big-btn" data-on="toLobby" data-key="Enter">Zurück zur Lobby</button>' : '<p class="muted mt">Warte auf den Gastgeber …</p>'}</div>`);
}

// ---------------------------------------------------------------------
//  4) Aktionen (Klicks & Tasten)
// ---------------------------------------------------------------------
const actions = {
  leave() { if (!room || confirm('Lobby verlassen?')) { if (room) dbUpdate(`${room.path}/players/${room.pid}`, { online: false }); leave(''); } },
  avatar(d) { readEntry(); view.avatar = d.a; renderEntry(); },
  create: createLobby,
  join: joinLobby,
  copy(d) { navigator.clipboard?.writeText(d.link).then(() => toast('🔗 Link kopiert!'), () => toast(d.link)); },
  kick(d) { room.update({ [`players/${d.id}`]: null, [`scores/${d.id}`]: null }); },
  cycle(d) {
    const ids = TEAM_DEFS.slice(0, room.data.settings?.teamCount || 2).map((t) => t.id);
    const cur = room.player(d.id)?.team;
    room.update({ [`players/${d.id}/team`]: ids[(ids.indexOf(cur) + 1) % ids.length] });
  },
  teamMode(d) { room.update({ 'settings/teamMode': d.mode }); },
  teamCount(d) {
    const patch = { 'settings/teamCount': +d.n };
    room.playing().forEach((p) => { patch[`players/${p.id}/team`] = null; });
    room.update(patch);
  },
  shuffle() {
    const ids = TEAM_DEFS.slice(0, room.data.settings?.teamCount || 2).map((t) => t.id);
    const patch = {};
    room.playing().map((p) => p.id).sort(() => Math.random() - 0.5).forEach((id, i) => { patch[`players/${id}/team`] = ids[i % ids.length]; });
    room.update(patch);
  },
  hostRole(d, el) { room.update({ [`players/${room.pid}/role`]: el.checked ? 'mod' : 'player' }); },
  resetScores() { room.update({ scores: null }); },
  tab(d) { view.tab = d.t; selInfo(); render(); },
  acat(d) { view.acat = d.c; render(); },
  selQuiz(d) { view.quiz = d.id; selInfo(); render(); },
  selArcade(d) { view.arcade = d.id; selInfo(); render(); },
  pick(d) {
    view.picks = view.picks.includes(d.id) ? view.picks.filter((x) => x !== d.id) : [...view.picks, d.id];
    render();
  },
  async startQuiz() {
    const mod = ONLINE_QUIZ.find((g) => g.id === view.quiz);
    const settings = readForm('on_' + mod.id, mod.settings);
    const units = room.computeUnits();
    if (units.length < (mod.minUnits || 1)) return toast(`${mod.name} braucht mindestens ${mod.minUnits} ${room.data.settings?.teamMode === 'teams' ? 'Teams' : 'Spieler'}.`);
    if (view.starting) return;
    view.starting = true;
    setBusyHandler((msg) => room.update({ 'meta/busy': msg || null }));
    try {
      const state = await mod.setup(room, settings, units);
      await room.update({ quiz: { id: mod.id, name: mod.name, run: Date.now(), units, settings, ...state }, 'meta/status': 'quiz', 'meta/busy': null, results: null, commands: null });
    } catch (e) { console.error(e); toast('Fehler: ' + e.message); room.update({ 'meta/busy': null }); } finally { view.starting = false; }
  },
  wheel() {
    const items = wheelItems();
    if (items.length < 2) return toast('Zu wenige passende Spiele.');
    room.update({ 'meta/wheel': { items, idx: Math.floor(Math.random() * items.length), at: Date.now() } });
  },
  marathonGo() { const f = marathonNext; marathonNext = null; if (f) f('go'); else { toast('Der Marathon wurde unterbrochen (Seite neu geladen).'); room.update({ 'meta/status': 'lobby', marathon: null }); } },
  marathonStop() { const f = marathonNext; marathonNext = null; if (f) f('stop'); else room.update({ 'meta/status': 'lobby', marathon: null }); },
  async startMarathon() {
    const players = room.playing().filter((p) => view.picks.includes(p.id)).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color }));
    const fits = ARCADE.filter((g) => g.min <= players.length && players.length <= g.max);
    if (players.length < 2 || fits.length < 2) return toast('Für den Marathon bitte 2–8 Spieler auswählen.');
    const games = fits.sort(() => Math.random() - 0.5).slice(0, 5);
    const pts = Object.fromEntries(players.map((p) => [p.id, 0]));
    const standings = () => players.map((p) => ({ ...p, pts: pts[p.id] }));
    for (let i = 0; i < games.length; i++) {
      room.update({ 'meta/status': 'arcade', results: null, marathon: null });
      const res = await hostArcade(room, games[i], players, { title: `Marathon ${i + 1}/${games.length}` });
      if (res.every((r) => r.label === 'abgebrochen')) { room.update({ 'meta/status': 'lobby', marathon: null }); return; }
      res.forEach((r) => { pts[r.player.id] += PLACE_POINTS[r.place - 1] ?? PLACE_POINTS[PLACE_POINTS.length - 1]; });
      if (i < games.length - 1) {
        room.update({ 'meta/status': 'marathon', marathon: { i: i + 1, n: games.length, standings: standings(), next: { icon: games[i + 1].icon, name: games[i + 1].name } } });
        const go = await new Promise((r) => { marathonNext = r; });
        if (go === 'stop') break;
      }
    }
    room.award('🏃 Minispiel-Marathon', players.map((p) => ({ unit: { ...p, members: [p.id] }, value: pts[p.id], label: pts[p.id] + ' Marathon-Punkte' })));
    room.update({ marathon: null });
  },
  async startArcade() {
    const g = ARCADE.find((x) => x.id === view.arcade);
    const players = room.playing().filter((p) => view.picks.includes(p.id)).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color }));
    if (players.length < g.min || players.length > g.max) return toast(`${g.name} ist für ${g.min === g.max ? g.min : g.min + '–' + g.max} Spieler – ausgewählt: ${players.length}.`);
    room.update({ 'meta/status': 'arcade', results: null });
    const res = await hostArcade(room, g, players);
    if (res.every((r) => r.label === 'abgebrochen')) { room.update({ 'meta/status': 'lobby' }); return; }
    room.award(g.name, res.map((r) => ({ unit: { ...r.player, members: [r.player.id] }, value: 100 - r.place, label: r.label })));
  },
  startBoard() {
    const settings = readForm('on_board', BOARD_SETTINGS);
    const players = room.playing().filter((p) => view.picks.includes(p.id)).slice(0, 4).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color }));
    if (players.length < 2) return toast('Mindestens 2 Spieler auswählen (max. 4).');
    hostStartBoard(room, players, settings);
  },
  abortQuiz() { room.update({ quiz: null, 'meta/status': 'lobby', commands: null }); },
  toLobby() { room.update({ 'meta/status': 'lobby', results: null }); }
};
// KI-Status (wird einmal abgefragt)
let aiInfo = null;
aiStatus().then((st) => { aiInfo = st; if (room && screenKey === 'lobby') { const el = document.getElementById('ai-status'); if (el) el.innerHTML = aiText(); } });
function aiText() { return aiStatusText(aiInfo); }

const DEFAULT_VIEW = { tab: 'quiz', quiz: ONLINE_QUIZ[0].id, arcade: ARCADE[0].id, acat: 'all' };
// Gastgeber: aktuelle Auswahl + Einstellungen für alle sichtbar machen (nur wenn sich etwas geändert hat)
let viewSent = '';
function publishView() {
  if (!room?.isHost) return;
  const key = view.tab === 'quiz' || view.tab === 'party' ? 'on_' + view.quiz : view.tab === 'board' ? 'on_board' : '';
  const mod = view.tab === 'quiz' || view.tab === 'party' ? ONLINE_QUIZ.find((g) => g.id === view.quiz) : null;
  const set = {};
  const fields = mod ? mod.settings : view.tab === 'board' ? BOARD_SETTINGS : [];
  const cur = key ? (S.settings[key] || {}) : {};
  fields.forEach((f) => { const val = cur[f.key] ?? f.default; if (val === undefined) return; set[f.key] = f.type === 'textarea' ? (val ? 1 : 0) : val; });
  const v = { tab: view.tab, quiz: view.quiz, arcade: view.arcade, acat: view.acat || 'all', picks: view.picks || [], set };
  const json = JSON.stringify(v);
  if (json === viewSent) return;
  viewSent = json;
  room.update({ 'meta/view': v });
}
function selInfo() {
  const name = view.tab === 'quiz' || view.tab === 'party' ? ONLINE_QUIZ.find((g) => g.id === view.quiz)?.name
    : view.tab === 'arcade' ? ARCADE.find((g) => g.id === view.arcade)?.name : 'Party-Brett';
  room.update({ 'meta/sel': name });
}

// Klicks: data-on = Seite, data-cmd = Befehl ans Quiz, data-qa = lokale Quiz-Aktion
document.addEventListener('click', (e) => {
  if (!app || !document.getElementById('app').contains(e.target)) return;
  const el = e.target.closest('[data-on],[data-cmd],[data-qa]');
  if (!el || el.disabled || (!room && !el.dataset.on)) return;
  el.blur();
  if (el.dataset.confirm && !confirm(el.dataset.confirm)) return;
  if (el.dataset.on) return actions[el.dataset.on]?.({ ...el.dataset }, el);
  const q = room?.quiz;
  if (el.dataset.cmd && q) {
    const { cmd, confirm: _c, key: _k, ...data } = el.dataset;
    room.command('quiz', cmd, { ...data, run: q.run });
    sfx.hit();
  } else if (el.dataset.qa && q) {
    const mod = ONLINE_QUIZ.find((m) => m.id === q.id);
    mod?.actions?.[el.dataset.qa]?.({ room, g: q, local, unit: room.unitOf(room.pid) }, { ...el.dataset }, el);
    render();
  }
});
document.addEventListener('change', (e) => {
  if (room?.isHost && e.target.closest?.('#settings-form')) setTimeout(publishView, 0);   // Mitspieler sehen geänderte Einstellungen
  const el = e.target.closest('[data-on-change]');
  if (el && room) actions[el.dataset.onChange]?.({ ...el.dataset }, el);
});
// Tasten: Enter in Eingabefeldern, und data-key="…" als Tastenkürzel (z. B. 1–4 im Millionär)
document.addEventListener('keydown', (e) => {
  if (!app) return;
  const t = e.target;
  if (e.key === 'Enter' && t.closest?.('[data-on-enter]')) { e.preventDefault(); actions[t.dataset.onEnter]?.({}); return; }
  if (e.key === 'Enter' && t.dataset?.enterQa && room?.quiz) {
    e.preventDefault();
    const q = room.quiz; const mod = ONLINE_QUIZ.find((m) => m.id === q.id);
    mod?.actions?.[t.dataset.enterQa]?.({ room, g: q, local, unit: room.unitOf(room.pid) }, {}, t);
    return;
  }
  if (!room || e.repeat || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || room.data?.arcade || screenKey === 'board') return;
  const el = [...document.querySelectorAll('#on-main [data-key]')].find((x) => x.dataset.key.split('|').includes(e.key) && !x.disabled);
  if (el) { e.preventDefault(); el.click(); }
});

export { CONTROLS };
