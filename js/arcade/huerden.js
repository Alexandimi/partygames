// HÜRDENLAUF – 2–8 Spieler. Jeder rennt auf seiner Bahn: springen, ducken, nicht stolpern!
import { W, H, text, bg, rr, hud, r1 } from './engine.js';

const TOP = 42; const TIME = 30; const PX = 140; const RUN = 330;

export default {
  id: 'huerden', name: 'Hürdenlauf', icon: '🚧', min: 2, max: 8,
  short: 'Springe über Hürden, ducke dich unter Vögeln durch.',
  help: 'HOCH oder AKTIONSTASTE = springen, RUNTER = ducken. Alle haben dieselbe Strecke. Wer stolpert, wird kurz langsam. Wer nach 30 Sekunden am weitesten ist, gewinnt!',

  create(players, api) {
    // gleiche Strecke für alle: Hindernisse in Welt-Koordinaten (k: 0 = Hürde, 1 = Vogel)
    const obs = []; let x = 700;
    while (x < RUN * TIME * 1.3) { obs.push([Math.round(x), Math.random() < 0.3 ? 1 : 0]); x += 260 + Math.random() * 300; }
    return {
      s: { time: 0, obs, me: players.map(() => ({ d: 0, jy: 0, vy: 0, duck: 0, stun: 0, hits: 0, last: -1 })) },
      update(dt) {
        const s = this.s;
        s.time += dt;
        s.me.forEach((m, i) => {
          const p = players[i];
          if ((api.pressed(p, 'up') || api.pressed(p, 'action')) && m.jy === 0 && !m.duck) {
            m.vy = 620; api.sfx.step();
            const L = api.lag ? Math.min(0.3, api.lag(p)) : 0;   // online: Sprung "nachholen"
            if (L > 0) { m.jy = Math.max(0, m.vy * L - 950 * L * L); m.vy -= 1900 * L; }
          }
          m.duck = api.held(p, 'down') && m.jy === 0 ? 1 : 0;
          if (m.jy > 0 || m.vy > 0) { m.vy -= 1900 * dt; m.jy = Math.max(0, m.jy + m.vy * dt); if (m.jy === 0) m.vy = 0; }
          m.stun = Math.max(0, m.stun - dt);
          m.d += RUN * (m.stun > 0 ? 0.35 : 1) * dt;
          // Kollision mit Hindernis an der Spielerposition
          s.obs.forEach(([ox, k], oi) => {
            if (oi === m.last || Math.abs(ox - m.d) > 22) return;
            const hit = k === 0 ? m.jy < 46 : !m.duck && m.jy < 90;
            if (hit) { m.stun = 0.9; m.hits++; m.last = oi; api.sfx.bad(); }
          });
          m.d = r1(m.d); m.jy = r1(m.jy); m.vy = r1(m.vy);
        });
        if (s.time >= TIME) api.end(s.me.map((m) => m.d), s.me.map((m) => Math.round(m.d / 10) + ' m'));
      },
      draw(g) {
        const s = this.s; const n = players.length;
        bg(g, '#7c2d12', '#431407', false);
        const lh = (H - TOP) / n;
        (s.me || []).forEach((m, i) => {
          const p = players[i]; const y0 = TOP + i * lh; const ground = y0 + lh - 10; const sc = Math.min(1, lh / 120);
          const sky = g.createLinearGradient(0, y0, 0, ground); sky.addColorStop(0, '#fed7aa'); sky.addColorStop(1, '#fdba74');
          g.fillStyle = sky; g.fillRect(0, y0 + 2, W, lh - 4);
          g.fillStyle = '#c2410c'; g.fillRect(0, ground, W, 8);
          // Streckenmarkierungen
          g.fillStyle = 'rgba(124,45,18,.35)';
          for (let k = -((m.d) % 100); k < W; k += 100) g.fillRect(k, ground + 2, 40, 3);
          (s.obs || []).forEach(([ox, k]) => {
            const sx = PX + (ox - m.d);
            if (sx < -40 || sx > W + 40) return;
            if (k === 0) { rr(g, sx - 6, ground - 44 * sc, 12, 44 * sc, 3, '#fff'); rr(g, sx - 14, ground - 44 * sc, 28, 8, 3, '#dc2626'); }
            else text(g, '🦅', sx, ground - 70 * sc, 32 * sc);
          });
          const py = ground - 20 * sc - m.jy * sc;
          g.save(); g.globalAlpha = m.stun > 0 && Math.floor((s.time || 0) * 14) % 2 ? 0.4 : 1;
          if (m.duck) { g.translate(PX, ground - 10 * sc); g.scale(1.3, 0.6); text(g, p.avatar, 0, 0, 34 * sc); }
          else text(g, p.avatar, PX, py, 36 * sc);
          g.restore();
          rr(g, 8, y0 + 8, 6, Math.min(30, lh - 16), 3, p.color);
          text(g, p.name.slice(0, 10) + (m.stun > 0 ? ' 💫' : ''), 22, y0 + 20, 14, '#7c2d12', 'left');
          text(g, Math.round(m.d / 10) + ' m', W - 20, y0 + 20, 16, '#7c2d12', 'right');
        });
        hud(g, players, (s.me || []).map((m) => Math.round(m.d / 10) + ' m'), { time: TIME - (s.time || 0) });
      }
    };
  }
};
