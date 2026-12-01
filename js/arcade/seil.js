// SEILSPRINGEN – 2–8 Spieler. Das Seil wird immer schneller – im richtigen Moment springen!
import { W, H, text, bg, rr, hud, banner } from './engine.js';

const GROUND = H - 90; const JUMP = 0.52;

export default {
  id: 'seil', name: 'Seilspringen', icon: '🪢', min: 2, max: 8,
  short: 'Spring über das Seil – es wird immer schneller!',
  help: 'AKTIONSTASTE oder HOCH = springen. Wenn das Seil unten durchschwingt, musst du in der Luft sein. Wer hängen bleibt, ist raus. Das Seil wird immer schneller!',

  create(players, api) {
    const n = players.length;
    return {
      s: { time: 0, ph: Math.PI * 0.2, sp: 3.6, me: players.map(() => ({ j: 0, out: 0 })), outs: 0, round: 0, start: 1.6 },
      update(dt) {
        const s = this.s; s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          const press = api.pressed(p, 'action') || api.pressed(p, 'up');
          if (m.out) return;
          // online: Sprung so werten, als hätte er beim Drücken (auf dem eigenen Bildschirm) begonnen
          if (m.j > 0) m.j = Math.max(0, m.j - dt); else if (press && s.start <= 0) { m.j = Math.max(0.12, JUMP - (api.lag ? api.lag(p) : 0)); api.sfx.step(); }
        });
        if (s.start > 0) { s.start -= dt; return; }
        const before = s.ph;
        s.ph += s.sp * dt;
        // Seil unten (Phase = π + k·2π) → wer am Boden steht, ist raus
        const k0 = Math.floor((before - Math.PI) / (Math.PI * 2)); const k1 = Math.floor((s.ph - Math.PI) / (Math.PI * 2));
        if (k1 > k0) {
          s.round++;
          s.me.forEach((m) => { if (!m.out && (m.j <= 0.08 || m.j >= JUMP - 0.06)) { s.outs++; m.out = s.outs; api.sfx.bad(); } });
          if (s.me.some((m) => !m.out)) api.sfx.tick();
          s.sp = Math.min(11, 3.6 + s.round * 0.32);
        }
        const alive = s.me.filter((m) => !m.out).length;
        if (alive <= (n > 1 ? 1 : 0) || s.round >= 60) {
          api.end(s.me.map((m) => (m.out ? m.out : 100)), s.me.map((m) => (m.out ? `${m.out}. raus` : `🏆 ${s.round} Sprünge`)));
        }
      },
      draw(g) {
        const s = this.s;
        bg(g, '#fde68a', '#fb923c', false);
        g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 6; k++) rr(g, 60 + k * 160, 70 + (k % 2) * 30, 110, 30, 15, 'rgba(255,255,255,.4)');
        g.fillStyle = '#65a30d'; g.fillRect(0, GROUND + 20, W, H - GROUND);
        g.fillStyle = '#4d7c0f'; g.fillRect(0, GROUND + 20, W, 8);
        const xL = 70; const xR = W - 70; const top = GROUND - 180;
        text(g, '🧍', xL - 10, GROUND - 10, 60); text(g, '🧍', xR + 10, GROUND - 10, 60);
        const c = Math.cos(s.ph || 0); const front = Math.sin(s.ph || 0) > 0;
        const midY = (top + GROUND) / 2 + 20 - c * ((GROUND - top) / 2 + 20);
        const drawRope = () => { g.strokeStyle = '#7c2d12'; g.lineWidth = 6; g.beginPath(); g.moveTo(xL + 10, GROUND - 40); g.quadraticCurveTo(W / 2, midY * 2 - (GROUND - 40), xR - 10, GROUND - 40); g.stroke(); };
        if (!front) drawRope();
        const gap = Math.min(100, (xR - xL - 160) / Math.max(1, players.length));
        (s.me || []).forEach((m, i) => {
          const p = players[i]; const x = W / 2 - ((players.length - 1) * gap) / 2 + i * gap;
          const jh = m.j > 0 ? Math.sin((1 - m.j / JUMP) * Math.PI) * 90 : 0;
          g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(x, GROUND + 18, 22 - jh / 8, 6, 0, 0, Math.PI * 2); g.fill();
          if (m.out) { g.globalAlpha = 0.45; text(g, '😵', x, GROUND, 40); g.globalAlpha = 1; return; }
          rr(g, x - 20, GROUND - 4 - jh, 40, 22, 10, p.color);
          text(g, p.avatar, x, GROUND - 26 - jh, 44);
        });
        if (front) drawRope();
        hud(g, players, (s.me || []).map((m) => (m.out ? '😵' : '🦘')));
        text(g, `Sprünge: ${s.round || 0}`, W / 2, 66, 22, '#7c2d12');
        if (s.start > 0) banner(g, 'Gleich geht’s los – Aktion = springen!', '#fff');
      }
    };
  }
};
