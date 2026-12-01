// =====================================================================
//  STADT, LAND, FLUSS – ein Gerät. Reihum füllt jeder seine Zeile aus
//  (Gerät weitergeben, jeder hat dieselbe Zeit). Dann wird ausgewertet.
// =====================================================================
import { shuffle, clamp, esc, chip, findUnit, passScreen } from './helpers.js';
import { timerPill } from '../ui.js';
import { aiSLF } from '../ai.js';
import online, { LETTERS, parseCats, startsOk, slfScores } from '../online/quiz/slf.js';

export default {
  id: 'slf', cat: 'party', name: online.name, icon: online.icon, minUnits: 1,
  short: 'Der Klassiker – reihum am selben Gerät.',
  settings: online.settings.map((f) => (f.key === 'time' ? { ...f, label: 'Zeit pro Spieler (Sek.)', default: 90 } : f)),

  async create({ units, settings: s, finish, sfx }) {
    const n = clamp(s.rounds, 1, 15); const time = clamp(s.time, 30, 300);
    const g = { idx: 0, letters: shuffle([...LETTERS]).slice(0, n), cats: parseCats(s.cats), turn: 0, phase: 'pass', ans: {}, valid: {}, aiBy: false, deadline: 0, points: Object.fromEntries(units.map((u) => [u.id, 0])) };
    const L = () => g.letters[g.idx];
    const save = () => {
      const u = units[g.turn]; g.ans[u.id] = {};
      g.cats.forEach((_, i) => { g.ans[u.id][i] = (document.querySelector(`[data-slf="${i}"]`)?.value || '').trim(); });
    };
    const done = async () => {
      save(); sfx.hit();
      if (g.turn < units.length - 1) { g.turn++; g.phase = 'pass'; return; }
      units.forEach((u) => { g.valid[u.id] = {}; g.cats.forEach((_, ci) => { const a = g.ans[u.id]?.[ci]; g.valid[u.id][ci] = !!a && startsOk(a, L()); }); });
      if (!s.aiCheck) { g.phase = 'review'; return; }
      g.phase = 'checking';
      const items = []; const map = [];
      units.forEach((u) => g.cats.forEach((c, ci) => { const a = g.ans[u.id]?.[ci]; if (a && g.valid[u.id][ci]) { map.push([u.id, ci]); items.push({ cat: c, answer: a }); } }));
      const res = items.length ? await aiSLF(L(), items) : null;
      if (res) res.forEach((r) => { const m = map[r.i]; if (m) g.valid[m[0]][m[1]] = r.v; });
      g.aiBy = !!res; g.phase = 'review'; g.dirty = true;
    };
    return {
      tick() {
        if (g.dirty) { g.dirty = false; return true; }
        if (g.phase === 'write' && Date.now() > g.deadline) { done(); return true; }
        return false;
      },
      on(act, d) {
        if (act === 'ready') { g.phase = 'write'; g.deadline = Date.now() + time * 1000; }
        if (act === 'done' && g.phase === 'write') done();
        if (act === 'toggle' && g.phase === 'review') g.valid[d.unit][d.c] = !g.valid[d.unit][d.c];
        if (act === 'next' && g.phase === 'review') {
          const { pts } = slfScores(g.cats, g.ans, g.valid, units);
          Object.keys(pts).forEach((id) => { g.points[id] += pts[id]; });
          if (g.idx >= g.letters.length - 1) { finish(units.map((u) => ({ unit: u, value: g.points[u.id], label: g.points[u.id] + ' Pkt' }))); return; }
          Object.assign(g, { idx: g.idx + 1, turn: 0, phase: 'pass', ans: {}, valid: {}, aiBy: false });
        }
      },
      render() {
        const head = `<div class="row between w100"><span class="pill">Runde ${g.idx + 1} / ${g.letters.length}</span>${g.phase === 'write' ? timerPill(g.deadline) : ''}</div>`;
        if (g.phase === 'pass') return passScreen(units[g.turn], `du hast gleich ${time} Sekunden für deine Antworten.`);
        if (g.phase === 'write') {
          return `<div class="stage-center">${head}<div class="slf-letter">${esc(L())}</div><p class="lead">${chip(units[g.turn])} schreibt:</p>
            <div class="slf-form">${g.cats.map((c, i) => `<label class="slf-field"><span>${esc(c)}</span><input data-keep="slf-${g.idx}-${g.turn}-${i}" data-slf="${i}" autocomplete="off" placeholder="${esc(L())} …" ${i === g.cats.length - 1 ? 'data-enter="done"' : ''}></label>`).join('')}</div>
            <button class="btn btn-ok big-btn" data-act="done">Fertig ✅</button></div>`;
        }
        if (g.phase === 'checking') return `<div class="stage-center">${head}<div class="huge pulse">🤖</div><p class="lead">Die KI prüft die Antworten …</p></div>`;
        const { pts, cell } = slfScores(g.cats, g.ans, g.valid, units);
        return `<div class="stage-center">${head}<div class="slf-letter">${esc(L())}</div>
          <div class="slf-table-wrap"><table class="slf-table"><thead><tr><th></th>${units.map((u) => `<th>${chip(u)}</th>`).join('')}</tr></thead><tbody>
          ${g.cats.map((c, ci) => `<tr><th>${esc(c)}</th>${units.map((u) => {
            const a = g.ans[u.id]?.[ci] || ''; const ok = g.valid[u.id]?.[ci];
            return `<td class="${a ? (ok ? 'ok' : 'bad') : ''}">${a ? `<button class="slf-cell" data-act="toggle" data-unit="${esc(u.id)}" data-c="${ci}">${esc(a)} <b>${ok ? '+' + (cell[u.id][ci] || 0) : '✗'}</b></button>` : '<span class="muted">–</span>'}</td>`;
          }).join('')}</tr>`).join('')}
          <tr class="sum"><th>Runde</th>${units.map((u) => `<td><b>+${pts[u.id]}</b></td>`).join('')}</tr>
          <tr class="sum"><th>Gesamt</th>${units.map((u) => `<td><b>${g.points[u.id] + pts[u.id]}</b></td>`).join('')}</tr></tbody></table></div>
          <p class="muted small">${g.aiBy ? '🤖 von der KI geprüft' : '✔️ geprüft: Anfangsbuchstabe'} · Antwort antippen = gültig/ungültig · 20 = einzige, 10 = eigene, 5 = doppelt</p>
          <button class="btn btn-primary big-btn" data-act="next">${g.idx >= g.letters.length - 1 ? '🏁 Ergebnis' : 'Nächster Buchstabe ➔'}</button></div>`;
      }
    };
  }
};
