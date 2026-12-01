// MATHE-BLITZ – 2–8 Spieler. Kopfrechnen unter Zeitdruck: Antwort mit der passenden Pfeiltaste wählen.
import { W, H, text, bg, rr, hud } from './engine.js';

const ROUNDS = 12; const TOP = 42;
const DIRS = ['up', 'left', 'right', 'down']; const ARW = ['⬆️', '⬅️', '➡️', '⬇️'];
const POS = [[0, -1], [-1, 0], [1, 0], [0, 1]];

function makeTask(round) {
  const hard = round > 6; const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const type = r(0, hard ? 3 : 2); let a; let b; let q; let ans;
  if (type === 0) { a = r(12, hard ? 99 : 59); b = r(8, hard ? 99 : 49); q = `${a} + ${b}`; ans = a + b; }
  else if (type === 1) { a = r(30, hard ? 150 : 90); b = r(5, a - 5); q = `${a} − ${b}`; ans = a - b; }
  else if (type === 2) { a = r(3, hard ? 15 : 10); b = r(3, hard ? 12 : 9); q = `${a} × ${b}`; ans = a * b; }
  else { b = r(3, 12); ans = r(3, 12); a = b * ans; q = `${a} ÷ ${b}`; }
  const opts = new Set([ans]);
  while (opts.size < 4) { const d = r(1, Math.max(3, Math.round(ans * 0.15))) * (Math.random() < 0.5 ? -1 : 1); if (ans + d >= 0) opts.add(ans + d); }
  const list = [...opts].sort(() => Math.random() - 0.5);
  return { q, ans, opts: list, ok: list.indexOf(ans) };
}

export default {
  id: 'mathe', name: 'Mathe-Blitz', icon: '🧮', min: 2, max: 8,
  short: 'Kopfrechnen im Duell – wer am schnellsten richtig liegt!',
  help: 'Oben steht eine Rechnung, die vier Antworten liegen in Pfeilrichtung. Drück die RICHTUNGSTASTE der richtigen Lösung. Schnellster Richtiger +3, andere Richtige +1, falsch −1. 12 Aufgaben.',

  // Online fair: Jedes Gerät misst selbst, wie schnell nach dem Erscheinen der Aufgabe geantwortet wurde.
  fair: { key: (s) => (s.phase === 'q' ? `${s.round}:q` : ''), buttons: DIRS },

  create(players, api) {
    const online = !!api.report;
    const LIMIT = online ? 8.6 : 8;
    const fresh = (round) => ({ round, t: 0, phase: 'q', task: makeTask(round), pick: players.map(() => -1), ms: players.map(() => 0), rank: players.map(() => 0) });
    // Wertung am Ende jeder Aufgabe: schnellster Richtiger +3, andere Richtige +1, falsch −1
    function score(s) {
      const right = players.map((_, i) => i).filter((i) => s.pick[i] === s.task.ok).sort((a, b) => s.ms[a] - s.ms[b]);
      right.forEach((i, k) => { s.rank[i] = k + 1; s.sc[i] += k === 0 ? 3 : 1; });
      players.forEach((_, i) => { if (s.pick[i] >= 0 && s.pick[i] !== s.task.ok) s.sc[i] -= 1; });
      if (right.length) api.sfx.coin(); else api.sfx.bad();
    }
    return {
      s: { ...fresh(1), sc: players.map(() => 0) },
      update(dt) {
        const s = this.s;
        s.t += dt;
        if (s.phase === 'q') {
          players.forEach((p, i) => {
            if (online) {
              DIRS.forEach((d) => api.pressed(p, d));
              const r = api.report(p);
              if (s.pick[i] < 0 && r && r.k === `${s.round}:q` && DIRS.includes(r.b)) { s.pick[i] = DIRS.indexOf(r.b); s.ms[i] = r.ms; api.sfx.step?.(); }
              return;
            }
            DIRS.forEach((d, di) => {
              if (!api.pressed(p, d) || s.pick[i] >= 0) return;
              s.pick[i] = di; s.ms[i] = Math.round(s.t * 1000); api.sfx.step?.();
            });
          });
          if (s.pick.every((x) => x >= 0) || s.t > LIMIT) { score(s); s.phase = 'show'; s.t = 0; }
        } else {
          players.forEach((p) => DIRS.forEach((d) => api.pressed(p, d)));
          if (s.t > 2) {
            if (s.round >= ROUNDS) { api.end(s.sc, s.sc.map((x) => x + (x === 1 ? ' Punkt' : ' Punkte'))); return; }
            Object.assign(s, fresh(s.round + 1));
          }
        }
      },
      draw(g) {
        const s = this.s; const task = s.task || { q: '', opts: [] };
        bg(g, '#0f172a', '#1e1b4b');
        text(g, `Aufgabe ${s.round} / ${ROUNDS}`, W / 2, TOP + 26, 18, '#a5b4fc');
        rr(g, W / 2 - 220, TOP + 46, 440, 90, 22, 'rgba(255,255,255,.08)');
        text(g, task.q + ' = ?', W / 2, TOP + 92, 54, '#fff');
        const cx = W / 2; const cy = TOP + 300;
        (task.opts || []).forEach((o, k) => {
          const [dx, dy] = POS[k]; const x = cx + dx * 210; const y = cy + dy * 105;
          const show = s.phase === 'show'; const right = k === task.ok;
          g.save(); if (show && right) rr(g, x - 101, y - 44, 202, 88, 22, 'rgba(34,197,94,.35)');
          rr(g, x - 95, y - 38, 190, 76, 18, show ? (right ? '#16a34a' : 'rgba(255,255,255,.06)') : 'rgba(99,102,241,.35)'); g.restore();
          text(g, `${ARW[k]} ${o}`, x, y, 32, '#fff');
          // Wer was gewählt hat, sieht man erst beim Auflösen (sonst könnte man abgucken)
          const who = show ? players.map((p, i) => ((s.pick || [])[i] === k ? p.avatar + ((s.rank || [])[i] === 1 ? '⚡' : '') : '')).join('') : '';
          if (who) text(g, who, x, y + 52, 20);
        });
        if (s.phase === 'q') text(g, '⏱ ' + Math.max(0, Math.ceil(8 - (s.t || 0))), W - 60, TOP + 92, 26, '#fbbf24');
        hud(g, players, (s.sc || []).map((x, i) => x + ((s.pick || [])[i] >= 0 ? ' 🔒' : '')));
      }
    };
  }
};
