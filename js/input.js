// =====================================================================
//  STEUERUNG – bis zu 4 Spieler an EINER Tastatur oder EINEM Touchscreen.
//   held(p, 'up')      → wird die Taste gerade gehalten?
//   pressed(p, 'action') → wurde sie seit dem letzten Abfragen gedrückt? (nur 1x true)
//   p = Steuerungs-Nummer 0–3 (Spieler 1–4)
// =====================================================================
import { CONTROLS } from './config.js';
import { esc } from './ui.js';

const BTNS = ['up', 'down', 'left', 'right', 'action'];
const held_ = CONTROLS.map(() => ({}));
const press_ = CONTROLS.map(() => ({}));
const listeners = new Set();
const changeListeners = new Set();
// Online: "irgendeine Taste" zählt für den eigenen Spieler (WASD ODER Pfeile …)
const total = Object.fromEntries(BTNS.map((b) => [b, 0]));
let gameKeysActive = false; // in Spielen Scrollen mit Pfeil/Leertaste verhindern

const codeMap = {};
CONTROLS.forEach((c, p) => BTNS.forEach((b) => (c.keys[b] || []).forEach((code) => { codeMap[code] = [p, b]; })));

function down(p, b) {
  if (!held_[p][b]) {
    press_[p][b] = true;
    total[b]++;
    held_[p][b] = true;
    listeners.forEach((fn) => fn(p, b));
    changeListeners.forEach((fn) => fn());
  }
}
function up(p, b) {
  if (!held_[p][b]) return;
  held_[p][b] = false;
  changeListeners.forEach((fn) => fn());
}

window.addEventListener('keydown', (e) => {
  const m = codeMap[e.code];
  if (!m) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return; // beim Tippen nicht stören
  if (gameKeysActive || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  down(m[0], m[1]);
});
window.addEventListener('keyup', (e) => {
  const m = codeMap[e.code];
  if (!m) return;
  // Während eines Spiels darf die Leertaste keinen (noch fokussierten) Knopf auslösen
  if (gameKeysActive && (e.code === 'Space' || e.code === 'Enter') && e.target?.tagName === 'BUTTON') e.preventDefault();
  up(m[0], m[1]);
});
window.addEventListener('blur', () => clearAll());

export const held = (p, b) => !!held_[p]?.[b];
export function pressed(p, b) {
  const v = !!press_[p]?.[b];
  if (press_[p]) press_[p][b] = false;
  return v;
}
export function clearAll() {
  held_.forEach((h) => BTNS.forEach((b) => { h[b] = false; }));
  press_.forEach((h) => BTNS.forEach((b) => { h[b] = false; }));
  changeListeners.forEach((fn) => fn());
}
// Für Menüs/Brett: bei jedem Tastendruck benachrichtigt werden
export function onPress(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function setGameKeys(on) { gameKeysActive = on; }

// ---------- Für den Online-Modus ----------
export const BUTTONS = BTNS;
export const anyHeld = (b) => held_.some((h) => h[b]);
export const pressCount = (b) => total[b];
// Eingabe kompakt: m = gehaltene Tasten als Bitmaske, c = Zähler pro Taste
export function snapshot() {
  let m = 0;
  BTNS.forEach((b, i) => { if (anyHeld(b)) m |= 1 << i; });
  return { m, c: BTNS.map((b) => total[b]) };
}
export function onChange(fn) { changeListeners.add(fn); return () => changeListeners.delete(fn); }

// ---------- Touch-Steuerkreuze ----------
// players: [{ ctl, name, color }]. Erzeugt pro Spieler ein Steuerkreuz in einer Ecke.
export function createPads(container, players, { arrows = true, split = false } = {}) {
  const corners = ['bl', 'br', 'tl', 'tr'];
  if (split && players.length === 1) {
    // ein Spieler (online): Steuerkreuz links, Aktionsknopf rechts
    const pl = players[0];
    container.innerHTML = `<div class="pad pad-bl" style="--c:${esc(pl.color)}" data-ctl="${pl.ctl}"><div class="pad-cross">
        <button data-b="up">▲</button><button data-b="left">◀</button><button data-b="right">▶</button><button data-b="down">▼</button></div></div>
      <div class="pad pad-split-act" style="--c:${esc(pl.color)}" data-ctl="${pl.ctl}"><button class="pad-act" data-b="action">●</button></div>`;
  } else container.innerHTML = players.map((pl, i) => `
    <div class="pad pad-${corners[i % 4]}" style="--c:${esc(pl.color)}" data-ctl="${pl.ctl}">
      <div class="pad-name">${esc(pl.name)}</div>
      ${arrows ? `<div class="pad-cross">
        <button data-b="up">▲</button><button data-b="left">◀</button>
        <button data-b="right">▶</button><button data-b="down">▼</button></div>` : ''}
      <button class="pad-act" data-b="action">●</button>
    </div>`).join('');
  container.querySelectorAll('.pad button').forEach((btn) => {
    const p = +btn.closest('.pad').dataset.ctl;
    const b = btn.dataset.b;
    const start = (e) => { e.preventDefault(); btn.classList.add('on'); down(p, b); };
    const end = (e) => { e.preventDefault(); btn.classList.remove('on'); up(p, b); };
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointerleave', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
