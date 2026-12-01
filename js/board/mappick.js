// =====================================================================
//  KARTEN-AUSWAHL – große Karten-Knöpfe statt einer Auswahlliste.
//  Setzt im Hintergrund das (versteckte) Feld "map" im Einstellungsformular.
// =====================================================================
import { MAP_LIST } from './maps.js';

export function mapPicker(current = 'insel') {
  const all = [...MAP_LIST, { id: 'zufall', icon: '🎲', name: 'Zufällig', short: 'Lass dich überraschen!' }];
  return `<div class="map-pick">${all.map((m) => `<button type="button" class="map-card map-${m.id} ${m.id === current ? 'on' : ''}" data-mappick="${m.id}">
    <span class="mc-ic">${m.icon}</span><b>${m.name}</b><small>${m.short}</small></button>`).join('')}</div>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-mappick]');
  if (!b) return;
  const sel = document.querySelector('#settings-form [name="map"]');
  if (sel) { sel.value = b.dataset.mappick; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  b.parentNode.querySelectorAll('[data-mappick]').forEach((x) => x.classList.toggle('on', x === b));
});
