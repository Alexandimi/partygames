// WOLKENHÜPFER – 2–4 Spieler. Jeder hüpft in seiner Spalte von Wolke zu Wolke nach oben. Wer kommt am höchsten?
import { W, H, text, hud, rr, clamp, r1, banner } from './engine.js';
import { drawEmoji } from '../gfx/sprites.js';

const TOP = 42; const TIME = 45; const GRAV = 1500; const JUMP = 760; const SPRING = 1250; const GAP = 78;

// Wolke Nummer k – für alle Spieler gleich (fair), aus einer festen Zufallsfolge
function cloud(seed, k) {
  let x = Math.sin(seed * 9.1 + k * 12.9898) * 43758.5453; x -= Math.floor(x);
  let y = Math.sin(seed * 3.7 + k * 78.233) * 12543.123; y -= Math.floor(y);
  const type = k > 6 && y < 0.12 ? 'spring' : k > 10 && y > 0.86 ? 'break' : 'cloud';
  return { x: 0.12 + x * 0.76, h: k * GAP + (y - 0.5) * 18, type };
}

export default {
  id: 'wolken', name: 'Wolkenhüpfer', icon: '☁️', min: 2, max: 4, smoothKeys: ['h', 'cam'],
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Hüpf von Wolke zu Wolke immer höher – nicht runterfallen!',
  help: 'Du springst automatisch, sobald du auf einer Wolke landest. LINKS/RECHTS = steuern (am Rand kommst du auf der anderen Seite wieder raus). 🌸 Sprungfeder = Mega-Sprung, graue Wolken zerbröseln. Wer runterfällt, startet etwas tiefer neu. Höchster Punkt nach 45 Sekunden gewinnt.',

  create(players, api) {
    const seed = Math.floor(Math.random() * 1000);
    const me = players.map(() => ({ x: 0.5, h: 0, vy: JUMP, cam: 0, best: 0, br: [], stun: 0, last: 0 }));
    return {
      s: { time: 0, seed, me },
      update(dt) {
        const s = this.s; s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          if (m.stun > 0) { m.stun -= dt; return; }
          const steer = (api.held(p, 'left') ? -1 : 0) + (api.held(p, 'right') ? 1 : 0);
          m.x += steer * 1.15 * dt; if (m.x < 0) m.x += 1; if (m.x > 1) m.x -= 1;
          const before = m.h; m.vy -= GRAV * dt; m.h += m.vy * dt;
          if (m.vy < 0) {   // nur beim Fallen auf Wolken landen
            const k0 = Math.floor(m.h / GAP) - 1; const k1 = Math.ceil(before / GAP) + 1;
            for (let k = Math.max(0, k0); k <= k1; k++) {
              const c = cloud(s.seed, k);
              if ((m.br || []).includes(k)) continue;
              if (before >= c.h && m.h <= c.h && Math.abs(m.x - c.x) < 0.11) {
                m.h = c.h; m.vy = c.type === 'spring' ? SPRING : JUMP; m.last = k; api.sfx[c.type === 'spring' ? 'coin' : 'step']();
                if (c.type === 'break') m.br = [...(m.br || []).slice(-8), k];
                break;
              }
            }
          }
          m.best = Math.max(m.best, m.h);
          m.cam = Math.max(m.cam, m.h - 140);
          if (m.h < m.cam - 120) {   // abgestürzt → ein Stück tiefer neu anfangen
            const k = Math.max(0, Math.floor((m.cam - 60) / GAP)); const c = cloud(s.seed, k);
            m.h = c.h; m.x = c.x; m.vy = JUMP; m.cam = Math.max(0, c.h - 140); m.stun = 0.6; api.sfx.bad();
          }
          m.x = r1(m.x * 1000) / 1000; m.h = r1(m.h); m.vy = r1(m.vy); m.best = r1(m.best); m.cam = r1(m.cam);
        });
        if (s.time >= TIME) api.end(s.me.map((m) => Math.round(m.best)), s.me.map((m) => `${Math.round(m.best / 10)} m`));
      },
      draw(g) {
        const s = this.s; const n = players.length; const lw = W / n; const t = s.time || 0;
        (s.me || []).forEach((m, i) => {
          if (!m) return; const p = players[i]; const x0 = i * lw; const cam = m.cam || 0;
          g.save(); g.beginPath(); g.rect(x0, TOP, lw, H - TOP); g.clip();
          // Himmel wird mit der Höhe dunkler (bis ins All)
          const hk = clamp(cam / 6000, 0, 1);
          const gr = g.createLinearGradient(0, TOP, 0, H);
          gr.addColorStop(0, `hsl(${215 + hk * 40}, ${70 - hk * 30}%, ${62 - hk * 52}%)`); gr.addColorStop(1, `hsl(${200 + hk * 50}, 80%, ${82 - hk * 60}%)`);
          g.fillStyle = gr; g.fillRect(x0, TOP, lw, H - TOP);
          if (hk > 0.3) for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(255,255,255,${(hk - 0.3) * 0.9})`; g.fillRect(x0 + ((k * 97) % lw), TOP + ((k * 61 + cam * 0.05) % (H - TOP)), 2, 2); }
          const sy = (h) => H - 40 - (h - cam);
          const kFrom = Math.max(0, Math.floor((cam - 60) / GAP)); const kTo = Math.ceil((cam + H) / GAP);
          for (let k = kFrom; k <= kTo; k++) {
            if ((m.br || []).includes(k)) continue;
            const c = cloud(s.seed, k); const cx = x0 + c.x * lw; const cy = sy(c.h);
            const col = c.type === 'break' ? '#cbd5e1' : '#fff'; const w = 0.11 * lw;
            rr(g, cx - w, cy - 4, w * 2, 16, 8, 'rgba(15,23,42,.12)');
            rr(g, cx - w, cy - 8, w * 2, 16, 8, col);
            g.fillStyle = col; g.beginPath(); g.arc(cx - w * 0.35, cy - 8, 10, 0, Math.PI * 2); g.arc(cx + w * 0.25, cy - 10, 13, 0, Math.PI * 2); g.fill();
            if (c.type === 'spring') drawEmoji(g, '🌸', cx, cy - 18, 20);
          }
          const px = x0 + (m.x || 0.5) * lw; const py = sy(m.h || 0);
          g.globalAlpha = m.stun > 0 && Math.floor(t * 12) % 2 ? 0.4 : 1;
          drawEmoji(g, p.avatar, px, py - 18, 34);
          g.globalAlpha = 1;
          text(g, `${Math.round((m.best || 0) / 10)} m`, x0 + lw / 2, TOP + 28, 20, '#fff');
          g.restore();
          if (i) { g.fillStyle = 'rgba(15,23,42,.6)'; g.fillRect(x0 - 2, TOP, 4, H - TOP); }
        });
        hud(g, players, (s.me || []).map((m) => `${Math.round((m?.best || 0) / 10)} m`), { time: Math.max(0, TIME - t) });
        if (t < 1.8) banner(g, 'Hüpf nach oben!', '#fff');
      }
    };
  }
};
