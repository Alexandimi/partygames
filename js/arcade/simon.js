// PFEIL-GEDÄCHTNIS – 2–8 Spieler. Merk dir die Pfeil-Folge und tipp sie nach. Jede Runde ein Pfeil mehr!
import { W, H, text, bg, rr, hud, banner } from './engine.js';

const ARROW = { U: '⬆️', D: '⬇️', L: '⬅️', R: '➡️' };
const KEY = { up: 'U', down: 'D', left: 'L', right: 'R' };
const COL = { U: '#22c55e', D: '#3b82f6', L: '#f59e0b', R: '#ec4899' };
const SHOW = 0.65;

export default {
  id: 'simon', name: 'Pfeil-Gedächtnis', icon: '🧠', min: 2, max: 8,
  short: 'Merk dir die Pfeile und tipp sie fehlerfrei nach.',
  help: 'Schau dir die Pfeil-Folge an. Danach tippen ALLE gleichzeitig die Folge mit den RICHTUNGSTASTEN nach. Ein Fehler = raus. Jede Runde kommt ein Pfeil dazu. Wer am längsten durchhält, gewinnt.',

  create(players, api) {
    const add = (s) => { s.seq += 'UDLR'[Math.floor(Math.random() * 4)]; };
    const s = { seq: '', round: 1, phase: 'show', t: 0, prog: players.map(() => 0), state: players.map(() => 'play'), best: players.map(() => 0) };
    for (let k = 0; k < 3; k++) add(s);
    const alive = (s) => s.state.filter((x) => x !== 'out').length;
    return {
      s,
      update(dt) {
        const s = this.s;
        s.t += dt;
        const drain = () => players.forEach((p) => ['up', 'down', 'left', 'right', 'action'].forEach((k) => api.pressed(p, k)));
        if (s.phase !== 'input') drain(); // Tastendrücke während der Anzeige zählen nicht
        if (s.phase === 'show') {
          if (s.t > s.seq.length * SHOW + 0.6) { s.phase = 'input'; s.t = 0; api.sfx.tick(); }
          return;
        }
        if (s.phase === 'input') {
          players.forEach((p, i) => {
            if (s.state[i] !== 'play') return;
            for (const k of ['up', 'down', 'left', 'right']) {
              if (!api.pressed(p, k) || s.state[i] !== 'play') continue;
              if (KEY[k] === s.seq[s.prog[i]]) {
                s.prog[i]++;
                if (s.prog[i] >= s.seq.length) { s.state[i] = 'done'; s.best[i] = s.round; api.sfx.coin(); } else api.sfx.step();
              } else { s.state[i] = 'out'; api.sfx.bad(); }
            }
          });
          const limit = 2.5 + s.seq.length * 0.9;
          if (s.state.every((x) => x !== 'play') || s.t > limit) {
            s.state = s.state.map((x) => (x === 'play' ? 'out' : x));
            s.phase = 'pause'; s.t = 0;
          }
          return;
        }
        // Pause: Auswertung
        if (s.t > 1.8) {
          const left = alive(s);
          if (left <= 1 || s.round >= 15) {
            api.end(s.best.map((b, i) => b * 10 + (s.state[i] !== 'out' ? 5 : 0)), s.best.map((b) => b + ' Runden geschafft'));
            return;
          }
          s.round++; add(s);
          s.prog = s.prog.map(() => 0);
          s.state = s.state.map((x) => (x === 'out' ? 'out' : 'play'));
          s.phase = 'show'; s.t = 0;
        }
      },
      draw(g) {
        const s = this.s; const seq = s.seq || '';
        bg(g, '#1e1b4b', '#0f0a2a');
        text(g, `Runde ${s.round} · ${seq.length} Pfeile`, W / 2, 70, 26, '#c4b5fd');
        if (s.phase === 'show') {
          const k = Math.floor((s.t - 0.3) / SHOW);
          const cur = seq[k];
          if (cur && s.t > 0.3 && (s.t - 0.3) % SHOW < SHOW * 0.8) {
            g.save(); g.shadowColor = COL[cur]; g.shadowBlur = 50;
            rr(g, W / 2 - 110, H / 2 - 130, 220, 220, 40, COL[cur]); g.restore();
            text(g, ARROW[cur], W / 2, H / 2 - 18, 130);
          }
          text(g, `👀 Merken! (${Math.min(seq.length, Math.max(0, k + 1))}/${seq.length})`, W / 2, H - 150, 26, '#fff');
        } else {
          text(g, s.phase === 'input' ? '⌨️ Jetzt nachtippen!' : 'Auswertung …', W / 2, 120, 34, '#fde68a');
          const n = players.length; const cw = Math.min(200, (W - 40) / n);
          players.forEach((p, i) => {
            const x = W / 2 - (n * cw) / 2 + i * cw + 6; const y = 170;
            const st = s.state?.[i];
            rr(g, x, y, cw - 12, 190, 18, st === 'out' ? 'rgba(239,68,68,.25)' : st === 'done' ? 'rgba(34,197,94,.25)' : 'rgba(255,255,255,.07)');
            text(g, p.avatar, x + (cw - 12) / 2, y + 42, 44);
            text(g, p.name.slice(0, 10), x + (cw - 12) / 2, y + 90, 16, p.color);
            text(g, st === 'out' ? '❌ raus' : st === 'done' ? '✅ geschafft' : `${s.prog?.[i] || 0} / ${seq.length}`, x + (cw - 12) / 2, y + 135, 20, '#fff');
          });
          if (s.phase === 'pause') {
            text(g, 'Die Folge war: ' + seq.split('').map((c) => ARROW[c]).join(' '), W / 2, H - 110, Math.min(26, 900 / Math.max(1, seq.length * 1.6)), '#fff');
          }
        }
        hud(g, players, players.map((_, i) => (s.state?.[i] === 'out' ? '❌' : '🧠 ' + (s.best?.[i] || 0))));
        if (s.phase === 'show' && s.t < 0.3 && s.round > 1) banner(g, 'Neue Runde – ein Pfeil mehr!', '#c4b5fd');
      }
    };
  }
};
