// KICKER – 2–4 Spieler (bei 3–4: Teams Links gegen Rechts). Wer zuerst 5 Tore hat!
import { W, H, text, rr, token, hud, r1, banner, circle, clamp } from './engine.js';

const TOP = 42; const GOAL = 150; const TIME = 75; const WIN = 5;
const GY0 = TOP + (H - TOP) / 2 - GOAL / 2; const GY1 = GY0 + GOAL;

export default {
  id: 'kicker', name: 'Kicker', icon: '⚽', min: 2, max: 4,
  predict: true,   // online: eigene Figur bewegt sich sofort (Vorhersage)
  short: 'Fußball im Teamduell – schieß den Ball ins gegnerische Tor!',
  help: 'RICHTUNGSTASTEN = laufen, AKTIONSTASTE = schießen (wenn du am Ball bist). Bei 3–4 Spielern: Team Links gegen Team Rechts. Wer zuerst 5 Tore hat, gewinnt.',

  create(players, api) {
    const team = (i) => i % 2; // 0 = links, 1 = rechts
    const spot = (i) => ({ x: team(i) ? W - 160 - (i >> 1) * 90 : 160 + (i >> 1) * 90, y: TOP + (H - TOP) / 2 + ((i >> 1) ? 90 : 0) * (team(i) ? -1 : 1) });
    const s = { time: 0, sc: [0, 0], pause: 1.2, last: -1, ball: { x: W / 2, y: TOP + (H - TOP) / 2, vx: 0, vy: 0 }, me: players.map((_, i) => ({ ...spot(i), cd: 0 })) };
    const reset = (s) => { s.ball = { x: W / 2, y: TOP + (H - TOP) / 2, vx: 0, vy: 0 }; s.me.forEach((m, i) => Object.assign(m, spot(i))); s.pause = 1.2; };
    return {
      s,
      update(dt) {
        const s = this.s; const b = s.ball;
        s.time += dt;
        if (s.pause > 0) { s.pause -= dt; return; }
        s.me.forEach((m, i) => {
          const p = players[i];
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy) || 1;
          m.x = r1(clamp(m.x + (dx / l) * 270 * dt, 20, W - 20)); m.y = r1(clamp(m.y + (dy / l) * 270 * dt, TOP + 20, H - 20));
          m.cd = Math.max(0, m.cd - dt);
          const ddx = b.x - m.x; const ddy = b.y - m.y; const d = Math.hypot(ddx, ddy);
          if (d < 36 && d > 0) {
            const nx = ddx / d; const ny = ddy / d;
            b.x = m.x + nx * 36; b.y = m.y + ny * 36;
            const bs = Math.max(Math.hypot(b.vx, b.vy) * 0.9, 260); b.vx = nx * bs; b.vy = ny * bs;
            if (api.pressed(p, 'action') && m.cd <= 0) { b.vx = nx * 720; b.vy = ny * 720; m.cd = 0.4; api.sfx.hit(); }
            s.last = i;
          } else api.pressed(p, 'action');
        });
        const sp = Math.hypot(b.vx, b.vy); if (sp > 800) { b.vx *= 800 / sp; b.vy *= 800 / sp; }
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.vx *= Math.pow(0.45, dt); b.vy *= Math.pow(0.45, dt);
        if (b.y < TOP + 12) { b.y = TOP + 12; b.vy = Math.abs(b.vy); }
        if (b.y > H - 12) { b.y = H - 12; b.vy = -Math.abs(b.vy); }
        const inGoal = b.y > GY0 && b.y < GY1;
        if (b.x < 12) { if (inGoal) { s.sc[1]++; api.sfx.star(); reset(s); s.flash = 'R'; } else { b.x = 12; b.vx = Math.abs(b.vx); } }
        if (b.x > W - 12) { if (inGoal) { s.sc[0]++; api.sfx.star(); reset(s); s.flash = 'L'; } else { b.x = W - 12; b.vx = -Math.abs(b.vx); } }
        b.x = r1(b.x); b.y = r1(b.y); b.vx = r1(b.vx); b.vy = r1(b.vy);
        if (s.sc[0] >= WIN || s.sc[1] >= WIN || s.time >= TIME) {
          api.end(players.map((_, i) => s.sc[team(i)] - s.sc[1 - team(i)]), players.map((_, i) => `${s.sc[team(i)]}:${s.sc[1 - team(i)]}`));
        }
      },
      draw(g) {
        const s = this.s; const b = s.ball || { x: W / 2, y: H / 2 };
        for (let k = 0; k < 12; k++) { g.fillStyle = k % 2 ? '#15803d' : '#16a34a'; g.fillRect((W / 12) * k, 0, W / 12 + 1, H); }
        g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4;
        g.strokeRect(8, TOP + 4, W - 16, H - TOP - 12);
        g.beginPath(); g.moveTo(W / 2, TOP + 4); g.lineTo(W / 2, H - 8); g.stroke();
        g.beginPath(); g.arc(W / 2, TOP + (H - TOP) / 2, 70, 0, Math.PI * 2); g.stroke();
        g.strokeRect(8, GY0 - 50, 110, GOAL + 100); g.strokeRect(W - 118, GY0 - 50, 110, GOAL + 100);
        rr(g, 0, GY0, 14, GOAL, 4, 'rgba(255,255,255,.85)'); rr(g, W - 14, GY0, 14, GOAL, 4, 'rgba(255,255,255,.85)');
        (s.me || []).forEach((m, i) => token(g, m.x, m.y, 20, players[i]));
        circle(g, b.x + 2, b.y + 4, 12, 'rgba(0,0,0,.3)'); circle(g, b.x, b.y, 12, '#fff');
        text(g, '⚽', b.x, b.y + 1, 24);
        hud(g, players, players.map((_, i) => (i % 2 ? '▶ Rechts' : '◀ Links')), { time: TIME - (s.time || 0) });
        text(g, `${s.sc?.[0] || 0} : ${s.sc?.[1] || 0}`, W / 2, TOP + 30, 34, '#fff');
        if (s.pause > 0 && s.flash) banner(g, `⚽ TOR für ${s.flash === 'L' ? 'Links' : 'Rechts'}!`, '#fde68a');
      }
    };
  }
};
