// BOMBEN-FANGEN – 2–8 Spieler. Wer die Bombe hat, muss sie durch Berühren weitergeben!
import { W, H, text, bg, token, hud, clamp, r1, banner, circle } from './engine.js';

const TOP = 42; const SPEED = 270;

export default {
  id: 'bombe', name: 'Bomben-Fangen', icon: '💣', min: 2, max: 8,
  short: 'Gib die Bombe weiter, bevor sie explodiert!',
  help: 'Mit den RICHTUNGSTASTEN laufen. Wer die 💣 hat, muss jemanden berühren, um sie loszuwerden (der Bombenträger ist etwas schneller). Wenn sie explodiert, ist der Träger raus. Der Letzte gewinnt!',

  create(players, api) {
    const n = players.length;
    const fuse = () => r1(7 + Math.random() * 6);
    const newHolder = (s) => { const a = s.me.map((m, i) => (m.out ? -1 : i)).filter((i) => i >= 0); return a[Math.floor(Math.random() * a.length)]; };
    const s = {
      time: 0, outs: 0, pause: 0, cool: 0,
      me: players.map((_, i) => { const a = (i / n) * Math.PI * 2; return { x: r1(W / 2 + Math.cos(a) * 300), y: r1(TOP + (H - TOP) / 2 + Math.sin(a) * 170), out: 0 }; })
    };
    s.holder = newHolder(s); s.fuse = fuse(); s.max = s.fuse; s.last = -1;
    return {
      s,
      update(dt) {
        const s = this.s;
        s.time += dt;
        if (s.pause > 0) {
          s.pause -= dt;
          if (s.pause <= 0) { s.holder = newHolder(s); s.fuse = fuse(); s.max = s.fuse; s.last = -1; s.boom = 0; }
          return;
        }
        s.cool = Math.max(0, s.cool - dt);
        s.me.forEach((m, i) => {
          if (m.out) return;
          const p = players[i];
          let dx = 0; let dy = 0;
          if (api.held(p, 'left')) dx -= 1; if (api.held(p, 'right')) dx += 1;
          if (api.held(p, 'up')) dy -= 1; if (api.held(p, 'down')) dy += 1;
          const l = Math.hypot(dx, dy) || 1; const sp = SPEED * (i === s.holder ? 1.12 : 1);
          m.x = r1(clamp(m.x + (dx / l) * sp * dt, 22, W - 22));
          m.y = r1(clamp(m.y + (dy / l) * sp * dt, TOP + 22, H - 22));
        });
        // Bombe weitergeben
        if (s.cool <= 0) {
          const h = s.me[s.holder];
          const t = s.me.findIndex((m, j) => j !== s.holder && !m.out && j !== s.last && Math.hypot(m.x - h.x, m.y - h.y) < 46);
          if (t >= 0) { s.last = s.holder; s.holder = t; s.cool = 0.5; api.sfx.hit(); }
          else if (s.last >= 0 && Math.hypot(s.me[s.last].x - h.x, s.me[s.last].y - h.y) > 90) s.last = -1;
        }
        s.fuse -= dt;
        if (s.fuse <= 0) {
          s.outs++; s.me[s.holder].out = s.outs; s.boom = s.holder + 1; api.sfx.boom();
          s.pause = 2;
          if (s.me.filter((m) => !m.out).length <= 1) {
            api.end(s.me.map((m) => (m.out ? m.out : 100)), s.me.map((m) => (m.out ? '💥 ' + m.out + '. raus' : '🏆 überlebt')));
          }
        }
      },
      draw(g) {
        const s = this.s;
        bg(g, '#3f1d0b', '#1c0b03');
        (s.me || []).forEach((m, i) => {
          if (m.out) { text(g, '💀', m.x, m.y, 24); return; }
          token(g, m.x, m.y, 22, players[i]);
          if (i === s.holder && !(s.pause > 0)) {
            const urgent = s.fuse < 3;
            const bob = Math.sin((s.time || 0) * (urgent ? 25 : 10)) * 3;
            if (urgent) { g.save(); g.globalAlpha = 0.3; circle(g, m.x, m.y, 40 + bob * 2, '#ef4444'); g.restore(); }
            text(g, '💣', m.x + 16, m.y - 26 + bob, 30);
          }
        });
        const frac = Math.max(0, (s.fuse || 0) / (s.max || 1));
        g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(W / 2 - 150, H - 26, 300, 12);
        g.fillStyle = frac < 0.3 ? '#ef4444' : '#f59e0b'; g.fillRect(W / 2 - 150, H - 26, 300 * frac, 12);
        hud(g, players, (s.me || []).map((m, i) => (m.out ? '💀' : i === s.holder ? '💣' : '🏃')));
        if (s.pause > 0 && s.boom) banner(g, `💥 BOOM! ${players[s.boom - 1].avatar} ${players[s.boom - 1].name} ist raus!`, '#fde68a');
      }
    };
  }
};
