// ANGELN – 2–8 Spieler. Warten … warten … JETZT! Wenn der Schwimmer zuckt, schnell ziehen.
import { W, H, text, bg, rr, hud, r1 } from './engine.js';

const TOP = 42; const TIME = 45;
const FISH = [['🐟', 1, 0.5], ['🐠', 2, 0.25], ['🐡', 3, 0.13], ['🦑', 4, 0.07], ['🦈', 6, 0.04], ['👢', 0, 0.01]];

export default {
  id: 'angeln', name: 'Angeln', icon: '🎣', min: 2, max: 8,
  short: 'Zieh die Angel genau dann, wenn es beißt!',
  help: 'Warte, bis dein Schwimmer untertaucht und „!“ erscheint – dann sofort AKTIONSTASTE. Zu früh gezogen = Schnur verheddert (kurze Pause). Seltene Fische geben mehr Punkte. 45 Sekunden.',

  create(players, api) {
    const wait = () => r1(1.5 + Math.random() * 4.5);
    const pickFish = () => { let r = Math.random(); for (let k = 0; k < FISH.length; k++) { r -= FISH[k][2]; if (r <= 0) return k; } return 0; };
    return {
      s: { time: 0, me: players.map(() => ({ st: 'wait', t: wait(), sc: 0, last: -1, show: 0, n: 0 })) },
      update(dt) {
        const s = this.s;
        s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i]; const pull = api.pressed(p, 'action') || api.pressed(p, 'up');
          m.t -= dt; m.show = Math.max(0, m.show - dt);
          if (m.st === 'wait') {
            if (pull) { m.st = 'tangle'; m.t = 1.6; api.sfx.bad(); }
            else if (m.t <= 0) { m.st = 'bite'; m.t = 0.65; api.sfx.tick(); }
          } else if (m.st === 'bite') {
            const L = api.lag ? api.lag(p) : 0;       // online: Biss-Fenster um die Verzögerung verlängern
            if (pull && m.t > -L) { const f = pickFish(); m.sc += FISH[f][1]; m.last = f; m.show = 1.3; m.n++; m.st = 'wait'; m.t = wait(); f === 5 ? api.sfx.bad() : api.sfx.coin(); }
            else if (m.t <= -L) { m.st = 'wait'; m.t = wait(); m.last = -2; m.show = 0.9; }
          } else if (m.t <= 0) { m.st = 'wait'; m.t = wait(); }
        });
        if (s.time >= TIME) api.end(s.me.map((m) => m.sc), s.me.map((m) => `${m.sc} Pkt (${m.n} Fänge)`));
      },
      draw(g) {
        const s = this.s; const n = players.length; const cw = W / n; const t = s.time || 0;
        bg(g, '#7dd3fc', '#bae6fd', false);
        const water = TOP + 150;
        const wg = g.createLinearGradient(0, water, 0, H); wg.addColorStop(0, '#0284c7'); wg.addColorStop(1, '#0c4a6e');
        g.fillStyle = wg; g.fillRect(0, water, W, H - water);
        g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
        for (let y = water + 20; y < H; y += 40) { g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x / 30 + t * 2 + y) * 3); g.stroke(); }
        rr(g, 0, water - 40, W, 40, 0, '#a16207'); g.fillStyle = '#854d0e'; for (let x = 0; x < W; x += 48) g.fillRect(x, water - 40, 3, 40);
        (s.me || []).forEach((m, i) => {
          const p = players[i]; const cx = i * cw + cw / 2;
          const by = water + 90 + (m.st === 'bite' ? 18 + Math.sin(t * 40) * 6 : Math.sin(t * 3 + i) * 3);
          text(g, p.avatar, cx - cw * 0.25, water - 62, 34);
          g.strokeStyle = '#78350f'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - cw * 0.2, water - 70); g.lineTo(cx + cw * 0.1, water - 120); g.stroke();
          g.strokeStyle = m.st === 'tangle' ? '#ef4444' : 'rgba(255,255,255,.8)'; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(cx + cw * 0.1, water - 120); g.quadraticCurveTo(cx + cw * 0.12, water + (m.st === 'tangle' ? 0 : 40), cx + cw * 0.1, by - 10); g.stroke();
          g.fillStyle = '#ef4444'; g.beginPath(); g.arc(cx + cw * 0.1, by - 6, 8, Math.PI, 0); g.fill();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + cw * 0.1, by - 6, 8, 0, Math.PI); g.fill();
          if (m.st === 'bite') text(g, '❗', cx + cw * 0.1, by - 44, 34, '#fde047');
          if (m.st === 'tangle') text(g, '🌀 verheddert', cx, water + 40, 16, '#fecaca');
          if (m.show > 0 && m.last !== -1) text(g, m.last === -2 ? '💨 weg!' : `${FISH[m.last][0]} +${FISH[m.last][1]}`, cx, water - 130, 26, '#fff');
          text(g, p.name.slice(0, 9), cx, H - 22, 15, '#e0f2fe');
        });
        hud(g, players, (s.me || []).map((m) => m.sc + ' 🐟'), { time: TIME - t });
      }
    };
  }
};
