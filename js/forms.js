// =====================================================================
//  EINSTELLUNGS-FORMULARE (aus der "settings"-Liste eines Spiels erzeugt)
//  Zuletzt benutzte Werte werden im Browser gemerkt.
// =====================================================================
import { esc } from './ui.js';
import { S, save } from './state.js';

export function fieldHtml(f, val) {
  if (f.type === 'checkbox') return `<label class="field check"><input type="checkbox" name="${f.key}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>`;
  if (f.type === 'select') return `<label class="field"><span>${esc(f.label)}</span><select name="${f.key}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  if (f.type === 'textarea') return `<label class="field full"><span>${esc(f.label)}</span><textarea name="${f.key}" rows="4" placeholder="${esc(f.placeholder || '')}">${esc(val || '')}</textarea>${f.help ? `<small class="muted">${esc(f.help)}</small>` : ''}</label>`;
  if (f.type === 'text') return `<label class="field"><span>${esc(f.label)}</span><input type="text" name="${f.key}" value="${esc(val ?? '')}" placeholder="${esc(f.placeholder || '')}" maxlength="80"></label>`;
  return `<label class="field"><span>${esc(f.label)}</span><input type="number" name="${f.key}" value="${esc(val)}" min="${f.min ?? ''}" max="${f.max ?? ''}"></label>`;
}

export const formHtml = (id, fields) =>
  `<form id="settings-form" class="settings" data-form="${id}" onsubmit="return false">${fields.map((f) => fieldHtml(f, (S.settings[id] || {})[f.key] ?? f.default)).join('')}</form>`;

// Nur zum Ansehen (online: Mitspieler sehen die Einstellungen des Gastgebers, können sie aber nicht ändern)
export const formView = (fields, values = {}) =>
  `<form class="settings settings-ro" onsubmit="return false">${fields.map((f) => (f.type === 'textarea'
    ? `<label class="field full"><span>${esc(f.label)}</span><div class="ro-note">${values[f.key] ? '✍️ vom Gastgeber ausgefüllt (geheim)' : '– leer –'}</div></label>`
    : fieldHtml(f, values[f.key] ?? f.default))).join('')}</form>`;

export function readForm(id, fields) {
  const form = document.getElementById('settings-form');
  const out = {};
  fields.forEach((f) => {
    const el = form?.elements[f.key];
    if (!el) out[f.key] = f.default;
    else if (f.type === 'checkbox') out[f.key] = el.checked;
    else if (f.type === 'number') { const n = parseInt(el.value, 10); out[f.key] = Number.isFinite(n) ? n : f.default; }
    else out[f.key] = el.value;
  });
  S.settings[id] = out;
  save();
  return out;
}

// Jede Änderung sofort merken – so gehen Einstellungen nicht verloren, wenn sich die Anzeige
// zwischendurch aktualisiert (z. B. weil online jemand beitritt).
document.addEventListener('change', (e) => {
  const el = e.target; const form = el.closest?.('#settings-form');
  if (!form || !el.name || !form.dataset.form) return;
  const id = form.dataset.form;
  const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (Number.isFinite(parseInt(el.value, 10)) ? parseInt(el.value, 10) : el.value) : el.value;
  S.settings[id] = { ...(S.settings[id] || {}), [el.name]: v };
  save();
});
