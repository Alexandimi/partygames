// REAKTION – 2–4 Spieler. Sobald GRÜN: Aktionstaste! Wer zu früh drückt, setzt die Runde aus.
import { W, H, text, bg, rr, circle, hud } from './engine.js';
import { drawGlow } from '../gfx/sprites.js';

const ROUNDS = 5;

export default {
  id: 'reaktion', name: 'Schnellster Finger', icon: '⚡', min: 2, max: 4,
  short: 'Drück zuerst, wenn es grün wird – aber nicht zu früh!',
  help: 'Warte, bis der Bildschirm GRÜN wird, dann sofort die AKTIONSTASTE. Zu früh gedrückt = Runde verloren. 5 Runden.',

  // Online fair: Jedes Gerät misst selbst, wie schnell sein Spieler nach dem GRÜN gedrückt hat.
  fair: { key: (s) => (s.state === 'wait' ? `${s.round}:w` : s.state === 'go' ? `${s.round}:g` : ''), buttons: ['action'] },

  create(players, api) {
    const fresh = () => ({ state: 'wait', t: 0, goAt: 1.5 + Math.random() * 3, banned: players.map(() => false), ms: players.map(() => -1), first: 0, msg: '' });
    return {
      s: { pts: players.map(() => 0), round: 1, ...fresh() },
      update(dt) {
        const s = this.s;
        s.t += dt;
        const online = !!api.report;
        // Online: Meldungen der Geräte einsammeln
        if (online && (s.state === 'wait' || s.state === 'go')) {
          players.forEach((p, i) => {
            const r = api.report(p);
            if (!r || !r.k || +r.k.split(':')[0] !== s.round || s.banned[i] || s.ms[i] >= 0) return;
            if (r.k.endsWith(':w')) { s.banned[i] = true; api.sfx.bad(); } else s.ms[i] = Math.max(1, r.ms);
          });
        }
        if (s.state === 'wait') {
          if (!online) players.forEach((p, i) => { if (api.pressed(p, 'action') && !s.banned[i]) { s.banned[i] = true; api.sfx.bad(); } });
          if (s.banned.every(Boolean)) { s.state = 'show'; s.t = 0; s.msg = 'Alle zu früh! 😅'; } else if (s.t >= s.goAt) { s.state = 'go'; s.t = 0; api.sfx.hit(); }
        } else if (s.state === 'go') {
          if (!online) {
            players.forEach((p, i) => { if (!s.banned[i] && s.ms[i] < 0 && api.pressed(p, 'action')) s.ms[i] = Math.max(1, Math.round(s.t * 1000)); });
          } else players.forEach((p) => api.pressed(p, 'action'));
          const active = players.map((_, i) => i).filter((i) => !s.banned[i]);
          const got = active.filter((i) => s.ms[i] >= 0);
          if (got.length && !s.first) s.first = s.t;
          // lokal sofort entscheiden; online kurz warten, bis auch langsamere Verbindungen gemeldet haben
          const decide = got.length && (!online || got.length === active.length || s.t - s.first > 0.7);
          if (decide) {
            const w = got.reduce((a, b) => (s.ms[b] < s.ms[a] ? b : a));
            s.pts[w]++; s.state = 'show'; s.t = 0; api.sfx.coin();
            s.msg = `${players[w].avatar} ${players[w].name} war am schnellsten! (${s.ms[w]} ms)`;
          } else if (s.t > (online ? 3.8 : 3)) { s.state = 'show'; s.t = 0; s.msg = 'Zu langsam! 😴'; }
        } else if (s.state === 'show') {
          players.forEach((p) => api.pressed(p, 'action'));
          if (s.t > 1.8) {
            s.round++;
            if (s.round > ROUNDS) { api.end(s.pts, s.pts.map((p) => p + (p === 1 ? ' Punkt' : ' Punkte'))); return; }
            Object.assign(s, fresh());
          }
        }
      },
      draw(g) {
        const s = this.s; const go = s.state === 'go'; const wait = s.state === 'wait';
        bg(g, go ? '#052e16' : '#1e1b2e', '#0b1020');
        text(g, `Runde ${Math.min(s.round || 1, ROUNDS)} / ${ROUNDS}`, W / 2, 70, 22, '#c7d2fe');
        const cx = W / 2; const cy = H / 2 - 10;
        rr(g, cx - 90, cy - 150, 180, 290, 40, '#111827'); rr(g, cx - 82, cy - 142, 164, 274, 34, '#1f2937');
        const lamp = (y, col, on) => { if (on) drawGlow(g, cx, y, 52, col, 40); circle(g, cx, y, 50, on ? col : 'rgba(255,255,255,.07)'); if (on) circle(g, cx - 16, y - 16, 12, 'rgba(255,255,255,.45)'); };
        lamp(cy - 68, '#ef4444', wait); lamp(cy + 62, '#22c55e', go);
        text(g, go ? 'JETZT!' : wait ? 'Warten …' : s.msg || '', cx, cy + 190, go ? 44 : s.state === 'show' ? 26 : 30, go ? '#4ade80' : '#fff');
        players.forEach((p, i) => { if (s.state === 'show' && s.ms?.[i] > 0) text(g, `${p.avatar} ${s.ms[i]} ms`, 80 + (i % 2) * (W - 160), 140 + Math.floor(i / 2) * 40, 20, p.color, i % 2 ? 'right' : 'left'); });
        hud(g, players, players.map((_, i) => `${s.pts?.[i] || 0}${s.banned?.[i] ? ' 🚫' : ''}`));
      }
    };
  }
};
