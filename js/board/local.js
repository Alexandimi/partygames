// =====================================================================
//  PARTY-BRETT – LOKAL (alle an einem Gerät)
// =====================================================================
import { runBoard, newBoardState } from './board.js';
import { mountBoardView } from './view.js';
import { toast } from '../ui.js';
import { onPress, setGameKeys } from '../input.js';
import { runArcade } from '../arcade/engine.js';

const SAVE_KEY = 'ph_board_save';
export const hasSave = () => !!localStorage.getItem(SAVE_KEY);
export const clearSave = () => localStorage.removeItem(SAVE_KEY);

export function startBoard(players, settings, exitFn) {
  play(newBoardState(players, settings), exitFn);
}
export function resumeBoard(exitFn) {
  let st = null;
  try { st = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (_) { /* kaputt */ }
  if (!st) return false;
  play(st, exitFn);
  return true;
}

function play(st, exitFn) {
  let stopped = false;
  let prompt = null;
  let pending = null; // { resolve, buttons, ctl, keys }
  const root = document.getElementById('app');
  const view = mountBoardView(root, {
    topRight: '<button class="btn btn-small" data-top="exit">💾 Pause → Menü</button>',
    onButton: (i) => answer(i),
    onTop: () => {
      if (!confirm('Spiel pausieren? Du kannst es im Menü fortsetzen (ab dem Zug des aktuellen Spielers).')) return;
      stopped = true;
      offPress();
      setGameKeys(false);
      exitFn(null);
    }
  });
  const render = () => view.render(st, prompt, true);
  function answer(i) {
    if (!pending || pending.buttons[i]?.disabled) return;
    const p = pending; pending = null; prompt = null;
    render();
    p.resolve(p.buttons[i].value);
  }
  const offPress = onPress((ctl, b) => {
    if (b !== 'action' || !pending || pending.keys === false) return;
    if (pending.ctl !== 'any' && pending.ctl !== ctl) return;
    const i = pending.buttons.findIndex((x) => !x.disabled && x.primary !== false);
    if (i >= 0) answer(i);
  });
  setGameKeys(true);

  const io = {
    stopped: () => stopped,
    ask(html, buttons, who = 'any', opts = {}) {
      return new Promise((resolve) => {
        prompt = { html, buttons };
        pending = { resolve, buttons, keys: opts.keys, ctl: who === 'any' ? 'any' : (st.players[who]?.ctl ?? -1) };
        render();
      });
    },
    frame(html) { prompt = html ? { html, buttons: [] } : null; render(); },
    sync: render,
    toast,
    arcade: (game, players, opts) => runArcade(game, players.map((p) => ({ ...p, ctl: st.players[p.id]?.ctl ?? -1 })), opts),
    save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(st)); } catch (_) { /* egal */ } },
    done(entries) { clearSave(); offPress(); setGameKeys(false); exitFn(entries); }
  };
  runBoard(st, io).catch((e) => { if (e !== 'stopped') console.error(e); });
}
