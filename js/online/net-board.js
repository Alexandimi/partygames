// =====================================================================
//  PARTY-BRETT ONLINE
//  • Gastgeber: führt die Spiel-Logik aus (board/board.js) und schreibt
//    Spielstand + aktuelle Frage-Karte in die Datenbank.
//  • Alle: sehen das Brett. Wer gefragt ist (z. B. wer würfeln muss),
//    kann auf SEINEM Gerät klicken oder die Aktionstaste drücken.
//  • Lädt der Gastgeber die Seite neu, kann er mit "Fortsetzen" weitermachen.
// =====================================================================
import { runBoard, newBoardState } from '../board/board.js';
import { mountBoardView } from '../board/view.js';
import { hostArcade } from './net-arcade.js';
import { onPress, setGameKeys } from '../input.js';
import { toast } from '../ui.js';

let running = null; // Lauf-ID der Logik beim Gastgeber
export const isBoardRunning = () => !!running;

export function hostStartBoard(room, players, settings) {
  const st = newBoardState(players, settings);
  room.update({ board: { st, save: st, prompt: null }, 'meta/status': 'board', results: null, arcade: null });
  hostRunBoard(room, st);
}
export function hostResumeBoard(room) {
  const saved = room.data?.board?.save || room.data?.board?.st;
  if (!saved) return;
  const st = JSON.parse(JSON.stringify(saved));
  Object.values(st.players).forEach((p) => { p.items = p.items || []; });
  st.log = st.log || [];
  room.update({ 'board/st': st, 'board/prompt': null, arcade: null });
  hostRunBoard(room, st);
}
export function hostStopBoard() { running = null; }

function hostRunBoard(room, st) {
  const run = Date.now();
  running = run;
  let nextId = 1;
  let pending = null;
  room.handlers.board = (cmd) => {
    if (cmd.type !== 'answer' || !pending || +cmd.data.id !== pending.id) return;
    if (pending.who !== 'any' && cmd.from !== pending.who && cmd.from !== room.pid) return;
    const b = pending.buttons[+cmd.data.i];
    if (!b || b.disabled) return;
    const p = pending; pending = null;
    room.update({ 'board/prompt': null, 'board/st': st });
    p.resolve(b.value);
  };
  const io = {
    stopped: () => running !== run || room.data?.meta?.status !== 'board',
    ask(html, buttons, who = 'any', opts = {}) {
      return new Promise((resolve) => {
        const id = nextId++;
        pending = { id, resolve, buttons, who };
        room.update({
          'board/st': st,
          'board/prompt': { id, html, who, keys: opts.keys !== false, buttons: buttons.map((b) => ({ label: b.label, primary: b.primary !== false, disabled: !!b.disabled })) }
        });
      });
    },
    frame(html) { room.update({ 'board/prompt': html ? { id: 0, html } : null }); },
    sync() { room.set('board/st', st); },
    toast(msg) { room.set('board/toast', { msg, at: Date.now() }); },
    arcade: (game, players, opts) => hostArcade(room, game, players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color })), opts),
    save() { room.set('board/save', st); },
    done(entries) {
      running = null;
      delete room.handlers.board;
      room.award('Party-Brett', entries);
    }
  };
  runBoard(st, io).catch((e) => { if (e !== 'stopped') console.error(e); });
}

// ---------------------------------------------------------------------
//  ANZEIGE auf jedem Gerät
// ---------------------------------------------------------------------
let view = null; let offKey = null; let lastToast = 0; let current = null;

export function resetBoardView() {
  view = null;
  offKey?.(); offKey = null;
  setGameKeys(false);
}

export function syncBoardView(room, container, { onAbort }) {
  const b = room.data?.board;
  if (!b?.st) return;
  current = room;
  if (!view) {
    view = mountBoardView(container, {
      onButton: (i) => answer(i),
      onTop: (a) => {
        if (a === 'resume') hostResumeBoard(room);
        if (a === 'abort' && confirm('Party-Brett beenden? Es gibt keine Punkte.')) { running = null; onAbort(); }
      }
    });
    setGameKeys(true);
    lastToast = b.toast?.at || 0;
    offKey = onPress((ctl, btn) => {
      const pr = current?.data?.board?.prompt;
      if (btn !== 'action' || !pr?.buttons || pr.keys === false || current.data.arcade) return;
      if (pr.who !== 'any' && pr.who !== current.pid) return;
      const i = pr.buttons.findIndex((x) => !x.disabled && x.primary !== false);
      if (i >= 0) answer(i);
    });
  }
  const pr = b.prompt;
  const can = !!pr?.buttons && (pr.who === 'any' || pr.who === room.pid || room.isHost);
  const waiting = pr?.who && pr.who !== 'any' ? (b.st.players?.[pr.who]?.name || '?') : 'Jemand';
  view.render(b.st, pr, can, waiting);
  view.setTopRight(room.isHost
    ? `${running ? '' : '<button class="btn btn-small btn-primary" data-top="resume">▶ Fortsetzen</button>'}<button class="btn btn-small btn-bad" data-top="abort">⏹ Beenden</button>`
    : '');
  if (b.toast?.at && b.toast.at !== lastToast) { lastToast = b.toast.at; toast(b.toast.msg); }

  function answer(i) {
    const p = current?.data?.board?.prompt;
    if (p?.id) current.command('board', 'answer', { id: p.id, i });
  }
}
