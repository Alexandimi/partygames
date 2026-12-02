// =====================================================================
//  ACTION-MINISPIELE ONLINE
//  • Gastgeber: rechnet das Spiel (mit den Tasten aller Spieler) und
//    schickt ~20x pro Sekunde den Zustand in die Datenbank.
//  • Alle anderen: schicken ihre Tastendrücke und zeichnen den Zustand.
//  Jeder steuert mit WASD ODER Pfeiltasten (+ Leertaste/Enter) bzw. Touch.
// =====================================================================
import { W, H, text } from '../arcade/engine.js';
import { ARCADE } from '../arcade/index.js';
import { anyHeld, pressCount, snapshot, onChange, onPress, BUTTONS, createPads, setGameKeys, clearAll } from '../input.js';
import { esc, isTouch, confetti } from '../ui.js';
import { sfx } from '../sound.js';
import { NET_RATE } from '../config.js';
import { adaptive } from '../arcade/quality.js';
import { createSmoother } from './smooth.js';
import { dbSet, dbListen, dbRemove } from './db.js';
import { createPredictor } from './predict.js';

// ---------------------------------------------------------------------
//  SCHNELLE DATEN GETRENNT VOM RAUM
//  Spielstand (20× pro Sekunde), Tasten und Reaktionszeiten liegen in einem
//  eigenen kleinen Bereich der Datenbank (z. B. "parties2/ABCDLV").
//  Vorher lagen sie im Raum selbst – dann musste JEDES Gerät bei JEDEM
//  Spielstand den kompletten Raum (Spieler, Punkte, Brett, Quiz …) neu
//  einlesen. Das hat die Minispiele online ruckeln lassen.
// ---------------------------------------------------------------------
const livePath = (room) => `${room.path}LV`;
let liveRun = 0;

const BIT = Object.fromEntries(BUTTONS.map((b, i) => [b, 1 << i]));
const IDX = Object.fromEntries(BUTTONS.map((b, i) => [b, i]));
let live = null; // laufende Simulation beim Gastgeber { run, inst }
let hostRep = null; // eigene Messung des Gastgebers (faire Reaktionsspiele)

// ---------------------------------------------------------------------
//  GASTGEBER: Spiel starten und auf das Ergebnis warten
//  players: [{ id, name, avatar, color }]
// ---------------------------------------------------------------------
export function hostArcade(room, game, players, { title = '' } = {}) {
  const run = Date.now();
  return new Promise((resolve) => {
    const ready = new Set();
    let inst = null; let raf = 0; let pub = 0; let result = null; let phase = 'intro';
    const last = {};

    const LIVE = livePath(room);
    liveRun = run;
    let liveIn = {}; let liveRe = {};
    dbRemove(LIVE);
    const offIn = dbListen(LIVE + '/in', (v) => { liveIn = v || {}; });
    const offRe = dbListen(LIVE + '/re', (v) => { liveRe = v || {}; });
    const input = (pl) => liveIn[pl.id] || { m: 0, c: [0, 0, 0, 0, 0] };
    let clock = 0;                                  // Spielzeit beim Gastgeber (Sekunden)
    const count = (pl, b) => (pl.id === room.pid ? pressCount(b) : (input(pl).c?.[IDX[b]] || 0));
    const api = {
      W, H, sfx, online: true,
      // Verzögerung eines Mitspielers: Wie alt war das Bild, das er beim letzten Tastendruck gesehen hat?
      // (Spiele können damit Timing-Aktionen fair "zurückrechnen".)
      lag: (pl) => (pl.id === room.pid ? 0 : Math.max(0, Math.min(0.6, clock - (input(pl).t ?? clock)))),
      // Faire Messung auf dem eigenen Gerät (nur Spiele mit "fair"): { k, ms, b } oder null
      report: (pl) => (pl.id === room.pid ? hostRep : liveRe[pl.id] || null),
      held: (pl, b) => (pl.id === room.pid ? anyHeld(b) : !!((input(pl).m || 0) & BIT[b])),
      pressed: (pl, b) => {
        const cur = count(pl, b);
        if (cur > last[pl.id][b]) { last[pl.id][b]++; return true; }
        return false;
      },
      end(scores, labels = []) {
        if (phase !== 'play') return;
        phase = 'result';
        const order = players.map((p, i) => ({ player: p, score: scores[i] ?? 0, label: labels[i] || '' })).sort((a, b) => b.score - a.score);
        let place = 0; let ls = null;
        order.forEach((o, i) => { if (o.score !== ls) { place = i + 1; ls = o.score; } o.place = place; });
        result = order;
        sfx.win();
        room.update({ 'arcade/phase': 'result', 'arcade/state': inst.s, 'arcade/result': order.map((o) => ({ id: o.player.id, place: o.place, label: o.label, score: o.score })) });
      }
    };

    // Für die Vorhersage bei den Mitspielern: wie viele ihrer Tastendrücke schon verarbeitet sind
    // und die Zeitmarke ihrer letzten Eingabe (daraus misst jedes Gerät seine eigene Verzögerung)
    const guests = players.filter((p) => p.id !== room.pid);
    function echo() {
      const c = {}; const q = {};
      guests.forEach((p) => { c[p.id] = BUTTONS.map((b) => last[p.id]?.[b] ?? 0); const iq = input(p).q; if (typeof iq === 'number') q[p.id] = iq; });
      inst.s._c = c; inst.s._q = q;
    }

    function start() {
      if (phase !== 'intro') return;
      phase = 'count';
      inst = game.create(players, api);
      live = { run, inst };
      const startAt = room.now() + 3000;
      room.update({ 'arcade/phase': 'count', 'arcade/startAt': startAt, 'arcade/state': inst.s });
      let prev = 0;
      const frame = (t) => {
        const dt = Math.min(0.05, (t - (prev || t)) / 1000); prev = t;
        if (phase === 'count' && room.now() >= startAt) {
          phase = 'play';
          players.forEach((p) => { last[p.id] = Object.fromEntries(BUTTONS.map((b) => [b, count(p, b)])); });
          room.update({ 'arcade/phase': 'play' });
        }
        if (phase === 'play') {
          clock += dt;
          inst.update(dt);
          if (phase === 'play' && t - pub > 1000 / NET_RATE) { pub = t; inst.s._t = Math.round(clock * 1000) / 1000; inst.s._r = run; if (game.predict) echo(); dbSet(LIVE + '/s', inst.s); }
        }
        if (phase !== 'done') raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }
    function finish(res) {
      phase = 'done';
      cancelAnimationFrame(raf);
      live = null;
      delete room.handlers.arcade;
      room.remove('arcade');
      offIn(); offRe();
      setTimeout(() => { if (liveRun === run) dbRemove(LIVE); }, 1500);
      resolve(res);
    }

    room.handlers.arcade = (cmd) => {
      const a = room.data?.arcade;
      if (!a || a.run !== run) return;
      const isHostCmd = cmd.from === room.pid;
      if (cmd.type === 'ready' && phase === 'intro') {
        ready.add(cmd.from);
        room.set('arcade/ready/' + cmd.from, true);
        if (players.every((p) => ready.has(p.id) || !room.player(p.id)?.online)) start();
      }
      if (cmd.type === 'start' && isHostCmd) start();
      if (cmd.type === 'done' && isHostCmd && phase === 'result') finish(result);
      if (cmd.type === 'quit' && isHostCmd) finish(players.map((p) => ({ player: p, place: 1, score: 0, label: 'abgebrochen' })));
    };
    hostRep = null;
    room.set('arcade', { id: game.id, run, title, players, phase: 'intro' });
  });
}

// ---------------------------------------------------------------------
//  ANZEIGE (auf jedem Gerät, auch beim Gastgeber)
// ---------------------------------------------------------------------
let view = null;
let building = false; // Schutz: Datenbank-Ereignisse können während des Aufbaus erneut eintreffen

export function syncArcadeView(room) {
  if (building) return;
  const a = room.data?.arcade;
  if (!a) { destroyView(); return; }
  if (!view || view.run !== a.run) {
    destroyView();
    building = true;
    try { view = createView(room, a); } finally { building = false; }
  }
  view.update(room.data?.arcade || a);
}

function destroyView() {
  if (!view) return;
  view.destroy();
  view = null;
}

function createView(room, a0) {
  const game = ARCADE.find((g) => g.id === a0.id);
  const players = a0.players || [];
  const meIdx = players.findIndex((p) => p.id === room.pid);
  const playing = meIdx >= 0;
  const root = document.createElement('div');
  root.className = 'arcade';
  root.innerHTML = `
    <div class="arcade-bar">
      <span class="arcade-title">${game.icon} ${esc(game.name)}${a0.title ? ' · ' + esc(a0.title) : ''}${playing ? '' : ' <small class="muted">(du schaust zu)</small>'}</span>
      <span class="row gap-s">
        ${playing ? '<button class="btn btn-small" data-x="pads">🎮 Touch</button>' : ''}
        ${room.isHost ? '<button class="btn btn-small btn-bad" data-x="quit">✕ Abbrechen</button>' : ''}
      </span>
    </div>
    <div class="arcade-stage"><canvas width="${W}" height="${H}"></canvas><div class="arcade-overlay"></div></div>
    <div class="pads"></div>`;
  document.body.appendChild(root);
  setGameKeys(true);
  clearAll();

  const canvas = root.querySelector('canvas');
  const g = canvas.getContext('2d');
  const aq = adaptive(canvas, g, W, H);   // passt die Auflösung an langsame Geräte an
  const smooth = createSmoother(game.smoothKeys || []);        // weiche Bewegungen trotz nur ~20 Updates pro Sekunde
  // eigene Figur ohne Verzögerung (nur Mitspieler, nur Spiele mit freier Bewegung)
  const pred = playing && !room.isHost && game.predict && game.smooth !== false ? createPredictor(game, players, meIdx) : null;
  const overlay = root.querySelector('.arcade-overlay');
  const padBox = root.querySelector('.pads');
  let padsOn = playing && isTouch();
  const me = playing ? players[meIdx] : null;
  const renderPads = () => { padsOn ? createPads(padBox, [{ ctl: 0, name: me.name, color: me.color }], { split: true }) : (padBox.innerHTML = ''); };
  if (playing) renderPads();

  // Zuschauer-Instanz: wird nur zum Zeichnen benutzt
  const viewer = game.create(players, { W, H, sfx: { hit() {}, coin() {}, bad() {}, step() {} }, held: () => false, pressed: () => false, end() {} });
  let data = a0;
  // Gäste: schnellen Spielstand direkt aus dem eigenen Datenbank-Bereich lesen
  let liveS = null;
  const offLive = room.isHost ? null : dbListen(livePath(room) + '/s', (v) => {
    if (!v || v._r !== a0.run) return;
    liveS = v; smooth.push(v); pred?.sync(v);
  });
  let overlayKey = '';

  // eigene Tasten an den Gastgeber schicken
  const sendInput = () => {
    if (!playing || room.isHost) return;
    const snap = snapshot(); const t = liveS?._t;
    if (typeof t === 'number') snap.t = t;        // welches Bild ich gerade sehe (für faire Zeitmessung)
    if (pred) snap.q = Math.round(performance.now());   // Zeitmarke: kommt mit dem Spielstand zurück (Verzögerung messen)
    dbSet(livePath(room) + '/in/' + room.pid, snap);
  };
  // Faire Zeitmessung auf diesem Gerät (z. B. "Schnellster Finger"): Zeit ab dem Moment, in dem
  // ICH das Signal sehe, bis ich drücke. So zählt die Internet-Verzögerung nicht mehr.
  const fair = game.fair;
  let fairKey = ''; let fairT0 = 0; const fairDone = new Set();
  const offFair = fair ? onPress((p, b) => {
    if (!playing || data.phase !== 'play' || !fairKey || !(fair.buttons || ['action']).includes(b)) return;
    const grp = fairKey.split(':')[0];
    if (fairDone.has(grp)) return;
    fairDone.add(grp);
    const rep = { k: fairKey, ms: Math.round(performance.now() - fairT0), b, n: fairDone.size };
    if (room.isHost) hostRep = rep; else dbSet(livePath(room) + '/re/' + room.pid, rep);
  }) : null;
  const offChange = onChange(sendInput);
  setTimeout(sendInput, 0);
  const offPress = onPress((p, b) => {
    if (b !== 'action') return;
    if (data.phase === 'intro' && playing && !data.ready?.[room.pid]) room.command('arcade', 'ready');
    else if (data.phase === 'result' && room.isHost) room.command('arcade', 'done');
  });

  root.addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (!x) return;
    e.target.blur?.();
    if (x === 'ready') room.command('arcade', 'ready');
    if (x === 'start') room.command('arcade', 'start');
    if (x === 'done') room.command('arcade', 'done');
    if (x === 'pads') { padsOn = !padsOn; renderPads(); }
    if (x === 'quit' && confirm('Minispiel abbrechen? Dann zählt es als Unentschieden.')) room.command('arcade', 'quit');
  });

  function renderOverlay() {
    const ph = data.phase;
    let html = '';
    if (ph === 'intro') {
      const rows = players.map((p) => `<div class="ctl-row">${esc(p.avatar)} <b style="color:${esc(p.color)}">${esc(p.name)}</b>
        <span>${data.ready?.[p.id] ? '✅ bereit' : room.player(p.id)?.online === false ? '📴 offline' : '⏳'}</span></div>`).join('');
      html = `<div class="ov-box"><div class="ov-icon">${game.icon}</div><h2>${esc(game.name)}</h2><p>${esc(game.help)}</p>
        <p class="muted small">Steuerung: WASD oder Pfeiltasten · Aktion: Leertaste oder Enter${isTouch() ? ' · am Handy: Touch-Knöpfe' : ''}</p>
        ${rows}
        ${playing && !data.ready?.[room.pid] ? '<button class="btn btn-primary w100 mt" data-x="ready">✅ Bereit (Aktionstaste)</button>' : ''}
        ${room.isHost ? '<button class="btn btn-ghost w100 mt" data-x="start">▶ Jetzt starten (nicht auf alle warten)</button>' : ''}</div>`;
    } else if (ph === 'result') {
      const medal = (p) => ['🥇', '🥈', '🥉'][p - 1] || p + '.';
      html = `<div class="ov-box"><h2>🏁 Ergebnis</h2>${(data.result || []).map((r) => {
        const p = players.find((x) => x.id === r.id) || {};
        return `<div class="row between list-row"><span>${medal(r.place)} ${esc(p.avatar)} <b style="color:${esc(p.color)}">${esc(p.name)}</b></span><span>${esc(r.label)}</span></div>`;
      }).join('')}
        ${room.isHost ? '<button class="btn btn-primary w100 mt" data-x="done">Weiter ➔</button>' : '<p class="muted mt">Warte auf den Gastgeber …</p>'}</div>`;
    }
    const key = ph + JSON.stringify(data.ready || {}) + JSON.stringify(data.result || '');
    if (key === overlayKey) return;
    if (ph === 'result' && !overlayKey.startsWith('result')) confetti(70);
    overlayKey = key;
    overlay.innerHTML = html;
    overlay.classList.toggle('on', !!html);
  }

  let raf = 0;
  let lastBeep = 0;
  let lastT = 0;
  const frame = (t) => {
    aq.begin(lastT ? (t - lastT) / 1000 : 0); lastT = t;
    const inst = room.isHost && live && live.run === data.run ? live.inst : viewer;
    if (inst !== viewer) { /* Gastgeber zeichnet direkt die echte Simulation */ } else if (liveS || data.state) {
      viewer.s = (game.smooth === false ? liveS : smooth.get()) || liveS || data.state;
      if (pred && data.phase === 'play' && liveS) { pred.tick(); viewer.s = pred.apply(viewer.s); }
    }
    if (fair && playing) {
      let k = '';
      try { k = (data.phase === 'play' && inst.s && fair.key(inst.s, meIdx)) || ''; } catch (e) { k = ''; }
      if (k !== fairKey) { fairKey = k; fairT0 = performance.now(); }
    }
    g.clearRect(0, 0, W, H);
    if (liveS || data.state || inst !== viewer) inst.draw(g);
    else { g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H); }
    if (data.phase === 'count' && data.startAt) {
      const left = Math.ceil((data.startAt - room.now()) / 1000);
      if (left > 0) {
        if (left !== lastBeep) { lastBeep = left; sfx.tick(); }
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, W, H);
        text(g, String(left), W / 2, H / 2, 160, '#ffb020');
      }
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    run: a0.run,
    update(a) {
      data = a;
      if (a.state && (a.phase !== 'play' || !liveS)) { if (a.phase === 'result') liveS = a.state; smooth.push(a.state); }
      renderOverlay(); window.__dbgState = () => liveS || data.state; window.__dbgDrawn = () => viewer.s; window.__dbgPred = () => pred?.stats;
    },
    destroy() {
      cancelAnimationFrame(raf);
      offChange(); offPress(); offFair?.(); offLive?.(); pred?.destroy();
      setGameKeys(false);
      clearAll();
      canvas.width = 0; canvas.height = 0;   // Speicher sofort freigeben (iPhone)
      root.remove();
    }
  };
}
