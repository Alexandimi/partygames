// =====================================================================
//  SILBENSALAT – mit BUZZER auf einem Gerät.
//  Silben werden gemischt gezeigt. Wer das Wort weiß, buzzert
//  (eigene Aktionstaste oder Buzzer-Knopf) und tippt dann die Silben
//  in der richtigen Reihenfolge an. Richtig = +3, falsch = für dieses Wort gesperrt.
// =====================================================================
import { loadPool, shuffle, normalize, clamp, esc, chip, findUnit, unitCtl, actionKeyName, getWords, AI_FIELDS } from './helpers.js';
import { timerPill } from '../ui.js';

const BUILD_TIME = 20;

export default {
  id: 'silben', name: 'Silbensalat', icon: '🔤', minUnits: 1,
  short: 'Silben ordnen – wer zuerst buzzert, darf antworten.',
  settings: [
    { key: 'rounds', label: 'Wörter', type: 'number', default: 8, min: 1, max: 30 },
    { key: 'timer', label: 'Zeit pro Wort (Sek.)', type: 'number', default: 45, min: 10, max: 180 },
    { key: 'decoys', label: 'Ablenk-Silben (schwerer)', type: 'select', default: '1', options: [['0', 'Keine'], ['1', '1 Silbe'], ['2', '2 Silben'], ['3', '3 Silben']] },
    { key: 'hint', label: 'Hinweis anzeigen', type: 'checkbox', default: true },
    ...AI_FIELDS,
    { key: 'custom', label: 'Eigene Wörter (optional)', type: 'textarea',
      placeholder: 'Schmet-ter-ling | Insekt\nKar-tof-fel | Gemüse', help: 'Silben mit Bindestrich trennen, Hinweis nach dem |.' }
  ],

  async create({ units, players, settings: s, finish, sfx }) {
    const n = clamp(s.rounds, 1, 30);
    const pool = await loadPool('silben');
    const words = await getWords(s, n);
    const allSyl = pool.flatMap((w) => w.syl);
    const nDec = clamp(s.decoys, 0, 3);
    const rounds = words.map((w) => {
      const low = w.syl.map((x) => x.toLowerCase());
      const dec = shuffle(allSyl.filter((x) => !low.includes(x.toLowerCase()))).slice(0, nDec);
      let tiles = shuffle([...w.syl, ...dec]);
      for (let t = 0; t < 10 && !dec.length && tiles.join() === w.syl.join(); t++) tiles = shuffle(tiles);
      return { ...w, tiles: tiles.map((x) => x.toUpperCase()) };
    });
    const timer = clamp(s.timer, 10, 180);
    const points = Object.fromEntries(units.map((u) => [u.id, 0]));
    const g = { idx: 0, phase: 'buzz', deadline: Date.now() + timer * 1000, buzzer: null, picked: [], locked: [], buildEnd: 0, result: null, pausedLeft: 0 };
    const R = () => rounds[g.idx];
    const U = (id) => findUnit(units, id);
    const ctlOf = Object.fromEntries(units.map((u) => [u.id, unitCtl(u, players)]));

    function buzz(id) {
      if (g.phase !== 'buzz' || g.locked.includes(id)) return;
      sfx.buzz();
      g.buzzer = id; g.picked = []; g.phase = 'build';
      g.pausedLeft = g.deadline - Date.now();     // Wort-Zeit anhalten, solange jemand antwortet
      g.buildEnd = Date.now() + BUILD_TIME * 1000;
    }
    function answer(ok, text) {
      const id = g.buzzer;
      if (ok) { points[id] += 3; sfx.win(); g.result = { unit: id, ok: true, text }; g.phase = 'reveal'; return; }
      sfx.bad();
      g.locked.push(id);
      g.result = { unit: id, ok: false, text };
      g.buzzer = null;
      g.deadline = Date.now() + Math.max(3000, g.pausedLeft);
      g.phase = g.locked.length >= units.length ? 'reveal' : 'buzz';
    }

    return {
      key(ctl, btn) {
        if (btn !== 'action') return false;
        const id = Object.keys(ctlOf).find((k) => ctlOf[k] === ctl);
        if (!id) return false;
        buzz(id);
        return true;
      },
      tick() {
        if (g.phase === 'buzz' && Date.now() > g.deadline) { g.phase = 'reveal'; g.result = null; sfx.bad(); return true; }
        if (g.phase === 'build' && Date.now() > g.buildEnd) { answer(false, '(Zeit um)'); return true; }
        return false;
      },
      on(act, d) {
        if (act === 'buzz') buzz(d.unit);
        if (g.phase === 'build') {
          if (act === 'tile' && !g.picked.includes(+d.i)) g.picked.push(+d.i);
          if (act === 'undo') g.picked.pop();
          if (act === 'clear') g.picked = [];
          if (act === 'send' && g.picked.length) {
            const text = g.picked.map((i) => R().tiles[i]).join('');
            answer(normalize(text) === normalize(R().word), text);
          }
        }
        if (g.phase === 'reveal') {
          if (act === 'adj') points[d.unit] = (points[d.unit] || 0) + (+d.d);
          if (act === 'next') {
            if (g.idx >= rounds.length - 1) {
              finish(units.map((u) => ({ unit: u, value: points[u.id], label: points[u.id] + ' Pkt' })));
              return;
            }
            g.idx++; g.phase = 'buzz'; g.locked = []; g.buzzer = null; g.result = null; g.deadline = Date.now() + timer * 1000;
          }
        }
      },
      render() {
        const r = R();
        const score = units.map((u) => chip(u, ` ⭐ ${points[u.id]}${g.locked.includes(u.id) ? ' 🔒' : ''}`)).join('');
        const head = `<div class="row between w100"><span class="pill">Wort ${g.idx + 1} / ${rounds.length}</span>
          ${g.phase === 'buzz' ? timerPill(g.deadline) : g.phase === 'build' ? timerPill(g.buildEnd) : ''}</div>
          <div class="row wrap gap center-row">${score}</div>
          ${s.hint && r.hint ? `<p class="hint">💡 ${esc(r.hint)}</p>` : ''}`;
        if (g.phase === 'reveal') {
          const res = g.result;
          return `<div class="stage-center">${head}<div class="reveal-word">${esc(r.syl.join('·'))}</div>
            ${res ? `<div class="banner ${res.ok ? 'banner-ok' : 'banner-bad'}">${chip(U(res.unit))} ${res.ok ? 'hat es! +3' : '„' + esc(res.text) + '“ war falsch'}</div>` : '<div class="banner">⏰ Niemand hat’s geschafft.</div>'}
            <details><summary>Punkte korrigieren</summary>${units.map((u) => `<div class="row between list-row">${chip(u)}
              <span class="row gap-s"><button class="btn btn-small" data-act="adj" data-unit="${esc(u.id)}" data-d="-1">−</button><b>${points[u.id]}</b>
              <button class="btn btn-small" data-act="adj" data-unit="${esc(u.id)}" data-d="1">+</button></span></div>`).join('')}</details>
            <button class="btn btn-primary big-btn mt" data-act="next">${g.idx >= rounds.length - 1 ? '🏁 Ergebnis' : 'Nächstes Wort ➔'}</button></div>`;
        }
        if (g.phase === 'build') {
          const built = g.picked.map((i) => r.tiles[i]).join('');
          return `<div class="stage-center">${head}
            <p class="lead">${chip(U(g.buzzer))} antwortet – Silben antippen!</p>
            <div class="built">${esc(built) || '<span class="muted">…</span>'}</div>
            <div class="tiles">${r.tiles.map((t, i) => `<button class="tile tile-btn" data-act="tile" data-i="${i}" ${g.picked.includes(i) ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div>
            <div class="row gap center-row"><button class="btn btn-ghost" data-act="undo">↩︎</button><button class="btn btn-ghost" data-act="clear">Löschen</button>
            <button class="btn btn-ok big-btn" data-act="send" ${g.picked.length ? '' : 'disabled'}>Abschicken ✅</button></div></div>`;
        }
        const last = g.result && !g.result.ok ? `<div class="banner banner-bad">${chip(U(g.result.unit))}: „${esc(g.result.text)}“ war falsch</div>` : '';
        return `<div class="stage-center">${head}${last}
          <div class="tiles">${r.tiles.map((t) => `<span class="tile">${esc(t)}</span>`).join('')}</div>
          <p class="muted">Weißt du das Wort? BUZZERN!</p>
          <div class="buzzers">${units.map((u) => `<button class="buzzer" style="--c:${esc(u.color)}" data-act="buzz" data-unit="${esc(u.id)}" ${g.locked.includes(u.id) ? 'disabled' : ''}>
            <span>${esc(u.avatar)}</span><b>${esc(u.name)}</b><small>${ctlOf[u.id] >= 0 ? 'Taste: ' + actionKeyName(ctlOf[u.id]) : 'antippen'}</small></button>`).join('')}</div></div>`;
      }
    };
  }
};
