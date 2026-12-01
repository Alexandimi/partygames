// =====================================================================
//  UI-HELFER – kleine Bausteine für alle Bildschirme.
// =====================================================================

// Text sicher ins HTML einsetzen (z. B. Spielernamen)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Nur neu zeichnen, wenn sich etwas geändert hat (Eingabefelder bleiben erhalten)
// Inhalt ersetzen (nur wenn er sich geändert hat). Eingabefelder mit data-keep behalten dabei
// ihren Text und den Cursor – so geht beim Neuzeichnen nichts verloren, was man gerade tippt.
// ---------------------------------------------------------------------
//  ANZEIGE AKTUALISIEREN – ohne die Seite neu aufzubauen.
//  Früher wurde bei jeder Änderung alles ersetzt. Klickte man genau in dem
//  Moment, ging der Klick verloren (der Knopf war plötzlich ein anderer).
//  Jetzt werden nur die Teile geändert, die sich wirklich ändern ("morphen"):
//  Knöpfe, Eingabefelder und Fokus bleiben erhalten.
// ---------------------------------------------------------------------
export function show(el, html) {
  if (!el || el.__html === html) return false;
  const vals = {}; let focus = null; let caret = null;
  el.querySelectorAll('[data-keep]').forEach((i) => {
    vals[i.dataset.keep] = i.value;
    if (document.activeElement === i) { focus = i.dataset.keep; caret = i.selectionStart; }
  });
  if (el.__html === undefined || !el.firstChild) {
    el.innerHTML = html;
  } else {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    morphChildren(el, tpl.content);
  }
  el.__html = html;
  el.querySelectorAll('[data-keep]').forEach((i) => { if (vals[i.dataset.keep] && !i.value) i.value = vals[i.dataset.keep]; });
  if (focus) {
    const i = el.querySelector(`[data-keep="${focus}"]`);
    if (i && document.activeElement !== i) { i.focus(); try { i.setSelectionRange(caret, caret); } catch (_) { /* Zahl-Felder */ } }
  }
  return true;
}

const sameNode = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 ||
  (a.tagName === b.tagName && a.id === b.id && a.getAttribute('data-k') === b.getAttribute('data-k') &&
   (a.tagName !== 'INPUT' || a.type === b.type)));

function morphChildren(from, to) {
  if (from.hasAttribute?.('data-own')) return;            // Inhalt gehört JavaScript (z. B. Zeichenfläche)
  const a = Array.from(from.childNodes); const b = Array.from(to.childNodes);
  for (let i = 0; i < b.length; i++) {
    const na = a[i]; const nb = b[i];
    if (!na) { from.appendChild(nb); continue; }
    if (!sameNode(na, nb)) { from.replaceChild(nb, na); continue; }
    if (na.nodeType !== 1) { if (na.nodeValue !== nb.nodeValue) na.nodeValue = nb.nodeValue; continue; }
    morphEl(na, nb);
  }
  for (let i = a.length - 1; i >= b.length; i--) from.removeChild(a[i]);
}

function morphEl(from, to) {
  // Formular-Zustand nur übernehmen, wenn sich die VORGABE geändert hat – sonst bleibt,
  // was der Nutzer gerade eingestellt hat (Häkchen, Auswahl, Text).
  const isBox = from.tagName === 'INPUT' && (from.type === 'checkbox' || from.type === 'radio');
  const boxChanged = isBox && from.hasAttribute('checked') !== to.hasAttribute('checked');
  const selOld = from.tagName === 'SELECT' ? Array.from(from.querySelectorAll('option')).find((o) => o.hasAttribute('selected'))?.value : null;
  // Hat ein Knopf mit Tastatur-Fokus jetzt eine andere Bedeutung? → Fokus weg (sonst löst Leertaste/Enter das Falsche aus)
  if (document.activeElement === from && from.tagName === 'BUTTON' && sig(from) !== sig(to)) from.blur();
  for (const at of Array.from(from.attributes)) if (!to.hasAttribute(at.name)) from.removeAttribute(at.name);
  for (const at of Array.from(to.attributes)) if (from.getAttribute(at.name) !== at.value) {
    from.setAttribute(at.name, at.value);
    if (from.tagName === 'INPUT' && at.name === 'value' && !from.hasAttribute('data-keep') && document.activeElement !== from) from.value = at.value;
  }
  if (boxChanged) from.checked = to.hasAttribute('checked');
  if (from.tagName === 'TEXTAREA') { if (from.defaultValue !== to.defaultValue) { from.defaultValue = to.defaultValue; if (!from.hasAttribute('data-keep')) from.value = to.defaultValue; } return; }
  if (from.tagName === 'CANVAS') return;                   // Zeichenflächen nie anfassen
  morphChildren(from, to);
  if (from.tagName === 'SELECT') {
    const selNew = Array.from(to.querySelectorAll('option')).find((o) => o.hasAttribute('selected'))?.value;
    if (selNew !== undefined && selNew !== selOld && document.activeElement !== from) from.value = selNew;
  }
}

// ---------------------------------------------------------------------
//  KLICK-RETTUNG: Wird ein Knopf genau zwischen Drücken und Loslassen
//  ausgetauscht, feuert der Browser keinen Klick. Dann holen wir ihn nach –
//  aber nur, wenn an derselben Stelle wieder derselbe Knopf ist.
// ---------------------------------------------------------------------
const CLICKABLE = 'button,[data-act],[data-on],[data-x],[data-key],[data-i],a[href]';
const sig = (el) => el.tagName + '|' + Array.from(el.attributes).filter((x) => x.name.startsWith('data-')).map((x) => x.name + '=' + x.value).join('|') + '|' + el.textContent.trim().slice(0, 40);
let rescueOn = false;
export function installClickRescue() {
  if (rescueOn) return; rescueOn = true;
  let down = null; let clicked = false;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.(CLICKABLE);
    down = b && e.button === 0 ? { el: b, sig: sig(b), t: performance.now() } : null;
    clicked = false;
  }, true);
  document.addEventListener('click', (e) => {
    // Chrome schickt den Klick sonst an ein Eltern-Element – das zählt nicht als "Knopf gedrückt"
    if (e.target.closest?.(CLICKABLE)) clicked = true;
  }, true);
  document.addEventListener('pointerup', (e) => {
    const d = down; down = null;
    if (!d || d.el.isConnected) return;                    // Knopf ist noch da → normaler Klick
    setTimeout(() => {
      if (clicked || performance.now() - d.t > 1500) return;
      const now = document.elementFromPoint(e.clientX, e.clientY)?.closest(CLICKABLE);
      if (!now || now.disabled || sig(now) !== d.sig) return;
      now.click();
    }, 30);
  }, true);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Countdown-Anzeigen: <span data-deadline="ZEITSTEMPEL"></span>
export function startTicker() {
  setInterval(() => {
    const t = Date.now();
    document.querySelectorAll('[data-deadline]').forEach((el) => {
      const left = Math.max(0, Math.ceil((+el.dataset.deadline - t) / 1000));
      if (el.textContent !== String(left)) el.textContent = left;
      el.classList.toggle('urgent', left <= 5);
    });
  }, 200);
}
export const timerPill = (deadline) => `<span class="timer">⏱️ <span data-deadline="${deadline}">–</span>s</span>`;

// Namens-Chip mit Figur und Farbe
export function chip(u, extra = '') {
  if (!u) return '';
  return `<span class="chip" style="--c:${esc(u.color || '#64748b')}"><span class="chip-av">${esc(u.avatar || '🙂')}</span>${esc(u.name)}${extra}</span>`;
}

// Kurze Einblendung unten
export function toast(msg, ms = 2600) {
  let box = document.getElementById('toast');
  if (!box) { box = document.createElement('div'); box.id = 'toast'; document.body.appendChild(box); }
  box.textContent = msg;
  box.classList.add('on');
  clearTimeout(box.__t);
  box.__t = setTimeout(() => box.classList.remove('on'), ms);
}

// Pop-up-Fenster
export function modal(html) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.id = 'modal';
  wrap.innerHTML = `<div class="modal-box">${html}<button class="btn btn-ghost w100 mt" data-close>Schließen</button></div>`;
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) closeModal(); });
  document.body.appendChild(wrap);
}
export const closeModal = () => document.getElementById('modal')?.remove();

// Eigene Figuren & Farben (keine geschützten Charaktere)
export const AVATARS = ['🦊', '🐸', '🐼', '🦁', '🐙', '🦄', '🐧', '🐯', '🐨', '🦉', '🐲', '🦖', '🐝', '🐵', '🐰', '🐻', '🦩', '🐢', '🦔', '🐳'];
export const COLORS = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899', '#eab308', '#14b8a6', '#ef4444'];

export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

// Konfetti-Regen (z. B. bei der Siegerehrung)
export function confetti(n = 120) {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const cols = ['#ffb020', '#ff4f9a', '#5b8cff', '#22c55e', '#a855f7', '#facc15', '#14b8a6'];
  let html = '';
  for (let i = 0; i < n; i++) {
    const d = 2.2 + Math.random() * 2.2;
    html += `<i style="left:${Math.random() * 100}%;background:${cols[i % cols.length]};--dx:${Math.round((Math.random() - 0.5) * 300)}px;--rot:${Math.round(Math.random() * 1080)}deg;animation-duration:${d}s;animation-delay:${Math.random() * 0.6}s;width:${6 + Math.random() * 8}px"></i>`;
  }
  box.innerHTML = html;
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 5200);
}

// Siegertreppchen: ranking = [{ name, avatar, color, place }] (bereits sortiert)
export function podium(ranking) {
  const top = (ranking || []).slice(0, 3);
  if (top.length < 2) return '';
  const order = [top[1], top[0], top[2]].filter(Boolean);
  return `<div class="podium">${order.map((r) => `<div class="pod pod-${Math.min(3, r.place)}" style="--c:${esc(r.color || '#888')}">
    <div class="pod-av">${esc(r.avatar || '🙂')}</div><div class="pod-name">${esc(r.name || '')}</div>
    <div class="pod-block"><span>${r.place}</span></div></div>`).join('')}</div>`;
}

// ---------------------------------------------------------------------
//  GLÜCKSRAD – items: [{ icon, name }], idx = Gewinner (vorher festgelegt,
//  damit online alle dasselbe sehen). onDone(item) nach dem Drehen.
// ---------------------------------------------------------------------
const WHEEL_COLS = ['#f43f5e', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f59e0b'];
export function spinWheel(items, idx, onDone, { title = '🎡 Was spielen wir?', tick = () => {}, win = () => {} } = {}) {
  document.querySelector('.wheel-modal')?.remove();
  const n = items.length; const seg = 360 / n;
  const grad = items.map((_, i) => `${WHEEL_COLS[i % WHEEL_COLS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  const box = document.createElement('div');
  box.className = 'wheel-modal';
  box.innerHTML = `<div class="wheel-card"><h2>${esc(title)}</h2>
    <div class="wheel-wrap"><div class="wheel-pointer">▼</div>
      <div class="wheel" style="background:conic-gradient(${grad})">${items.map((it, i) => `<div class="wheel-label" style="transform:rotate(${(i + 0.5) * seg}deg)"><span>${esc(it.icon)}</span><small>${esc(it.name)}</small></div>`).join('')}</div>
      <div class="wheel-hub">🎲</div></div>
    <div class="wheel-result"></div></div>`;
  document.body.appendChild(box);
  const wheel = box.querySelector('.wheel');
  const turns = 6 + Math.floor(Math.random() * 2);
  const target = turns * 360 + (360 - (idx + 0.5) * seg) + (Math.random() - 0.5) * seg * 0.5;
  let alive = true; let last = 0;
  const watch = () => {
    if (!alive) return;
    const m = getComputedStyle(wheel).transform;
    if (m && m !== 'none') { const v = m.split('(')[1].split(','); const a = Math.atan2(+v[1], +v[0]) * 180 / Math.PI; const k = Math.floor(((a + 360) % 360) / seg); if (k !== last) { last = k; tick(); } }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(() => { wheel.style.transform = `rotate(${target}deg)`; watch(); });
  setTimeout(() => {
    alive = false; win();
    box.querySelector('.wheel-result').innerHTML = `<div class="wheel-win">${esc(items[idx].icon)} ${esc(items[idx].name)}!</div>`;
    setTimeout(() => { box.classList.add('out'); setTimeout(() => box.remove(), 300); onDone?.(items[idx]); }, 1500);
  }, 4300);
  box.addEventListener('click', (e) => { if (e.target === box) { /* nicht abbrechen – das Rad dreht zu Ende */ } });
}

// ---------------------------------------------------------------------
//  FLIEGENDE EMOJIS (Reaktionen)
// ---------------------------------------------------------------------
export function floatEmote(e, who = null) {
  let layer = document.querySelector('.emote-layer');
  if (!layer) { layer = document.createElement('div'); layer.className = 'emote-layer'; document.body.appendChild(layer); }
  const el = document.createElement('div');
  el.className = 'emote';
  el.style.left = (8 + Math.random() * 80) + '%';
  el.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 120) + 'px');
  el.innerHTML = `<span>${esc(e)}</span>${who ? `<small style="--c:${esc(who.color || '#fff')}">${esc(who.avatar || '')} ${esc(who.name || '')}</small>` : ''}`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
