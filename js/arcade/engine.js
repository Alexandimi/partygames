// =====================================================================
//  ARCADE-ENGINE – startet ein Action-Minispiel im Vollbild:
//  Erklärung → 3-2-1 → Spiel → Ergebnis. Gibt die Platzierung zurück.
//
//  Ein Minispiel ist ein Objekt mit:
//   id, name, icon, short, help, min, max (Spielerzahl)
//   create(players, api) → { update(dt), draw(g) }
//   Im Spiel: api.end([Punkte je Spieler]) beendet es (höher = besser).
// =====================================================================
import { held, pressed, clearAll, createPads, setGameKeys, onPress } from '../input.js';
import { esc, isTouch, confetti } from '../ui.js';
import { CONTROLS } from '../config.js';
import { sfx } from '../sound.js';
import { drawText, drawGlow, drawEmoji, cached } from '../gfx/sprites.js';
import { adaptive } from './quality.js';

export const W = 960;
export const H = 540;

// players: [{ name, color, avatar, ctl }]  →  Promise<[{ player, place, score }]>
export function runArcade(game, players, { title = '' } = {}) {
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'arcade';
    root.innerHTML = `
      <div class="arcade-bar">
        <span class="arcade-title">${game.icon} ${esc(game.name)}${title ? ' · ' + esc(title) : ''}</span>
        <span class="row gap-s">
          <button class="btn btn-small" data-x="pads">🎮 Touch</button>
          <button class="btn btn-small btn-bad" data-x="quit">✕ Abbrechen</button>
        </span>
      </div>
      <div class="arcade-stage"><canvas width="${W}" height="${H}"></canvas><div class="arcade-overlay"></div></div>
      <div class="pads"></div>`;
    document.body.appendChild(root);
    setGameKeys(true);
    clearAll();

    const canvas = root.querySelector('canvas');
    const g = canvas.getContext('2d');
    const aq = adaptive(canvas, g, W, H);   // passt die Auflösung an langsame Geräte an
    const overlay = root.querySelector('.arcade-overlay');
    const padBox = root.querySelector('.pads');
    let padsOn = isTouch();
    const renderPads = () => { padsOn ? createPads(padBox, players) : (padBox.innerHTML = ''); };
    renderPads();

    let inst = null;
    let phase = 'intro';
    let countdown = 3;
    let result = null;
    let raf = 0;
    let last = 0;

    const api = {
      W, H,
      held: (pl, b) => pl.ctl >= 0 && held(pl.ctl, b),
      pressed: (pl, b) => pl.ctl >= 0 && pressed(pl.ctl, b),
      sfx,
      end(scores, labels = []) {
        if (phase !== 'play') return;
        phase = 'result';
        const order = players.map((p, i) => ({ player: p, score: scores[i] ?? 0, label: labels[i] || '' }))
          .sort((a, b) => b.score - a.score);
        let place = 0; let lastScore = null;
        order.forEach((o, i) => { if (o.score !== lastScore) { place = i + 1; lastScore = o.score; } o.place = place; });
        result = order;
        sfx.win();
        showResult();
      }
    };

    function controlsHtml() {
      return players.map((p) => `<div class="ctl-row">${p.avatar} <b style="color:${esc(p.color)}">${esc(p.name)}</b>
        <span class="muted">${p.ctl >= 0 ? esc(CONTROLS[p.ctl].label) : 'nur Touch'}</span></div>`).join('');
    }

    function showIntro() {
      overlay.innerHTML = `<div class="ov-box">
        <div class="ov-icon">${game.icon}</div><h2>${esc(game.name)}</h2>
        <p>${esc(game.help)}</p>${controlsHtml()}
        <button class="btn btn-primary w100 mt" data-x="go">▶ Start (oder Aktionstaste)</button></div>`;
      overlay.classList.add('on');
    }
    function showResult() {
      const medal = (p) => ['🥇', '🥈', '🥉'][p - 1] || p + '.';
      overlay.innerHTML = `<div class="ov-box"><h2>🏁 Ergebnis</h2>
        ${result.map((r) => `<div class="row between list-row"><span>${medal(r.place)} ${r.player.avatar} <b style="color:${esc(r.player.color)}">${esc(r.player.name)}</b></span><span>${esc(r.label)}</span></div>`).join('')}
        <button class="btn btn-primary w100 mt" data-x="done">Weiter ➔</button></div>`;
      overlay.classList.add('on');
      confetti(70);
    }
    function start() {
      overlay.classList.remove('on');
      inst = game.create(players, api);
      phase = 'count';
      countdown = 3;
      clearAll();
    }
    function finish(res) {
      cancelAnimationFrame(raf);
      offPress();
      setGameKeys(false);
      clearAll();
      canvas.width = 0; canvas.height = 0;   // Speicher sofort freigeben (iPhone)
      root.remove();
      resolve(res);
    }

    // Tastendruck im Intro/Ergebnis = weiter
    const offPress = onPress((p, b) => {
      if (b !== 'action') return;
      if (phase === 'intro') start();
      else if (phase === 'result' && performance.now() - resultAt > 800) finish(result);
    });
    let resultAt = 0;

    root.addEventListener('click', (e) => {
      const x = e.target.closest('[data-x]')?.dataset.x;
      if (!x) return;
      e.target.blur?.();
      if (x === 'go' && phase === 'intro') start();
      if (x === 'done') finish(result);
      if (x === 'pads') { padsOn = !padsOn; renderPads(); }
      if (x === 'quit' && confirm('Minispiel abbrechen? Dann zählt es als Unentschieden.')) {
        finish(players.map((p) => ({ player: p, place: 1, score: 0, label: 'abgebrochen' })));
      }
    });

    function frame(t) {
      const raw = (t - (last || t)) / 1000;
      const dt = Math.min(0.05, raw);
      last = t;
      aq.begin(raw);
      if (phase === 'count') {
        const before = Math.ceil(countdown);
        countdown -= dt;
        if (Math.ceil(countdown) !== before && countdown > 0) sfx.tick();
        if (countdown <= 0) { phase = 'play'; clearAll(); sfx.hit(); }
      } else if (phase === 'play') {
        inst.update(dt);
        if (phase === 'result') resultAt = performance.now();
      }
      g.clearRect(0, 0, W, H);
      if (inst) inst.draw(g);
      if (phase === 'count') {
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, W, H);
        text(g, String(Math.ceil(countdown)), W / 2, H / 2, 160, '#ffb020');
      }
      raf = requestAnimationFrame(frame);
    }
    g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H);
    showIntro();
    raf = requestAnimationFrame(frame);
  });
}

// ---------- Zeichen-Helfer für Minispiele ----------
// Schrift mit Schatten – wird zwischengespeichert (schnell)
export function text(g, s, x, y, size = 24, color = '#fff', align = 'center') {
  g.font = `900 ${size}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  drawText(g, s, x, y, size, color, align);
}
// Emoji schnell zeichnen (Mitte bei x,y)
export function emoji(g, ch, x, y, size) { drawEmoji(g, ch, x, y, size); }

// Hintergrund: Farbverlauf + feines Raster + dunkle Ränder (einmal malen, dann nur kopieren)
export function bg(g, c1 = '#1a2350', c2 = '#0b1020', grid = true) {
  const img = cached(`bg|${c1}|${c2}|${grid}`, W, H, (cg) => {
    const gr = cg.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    cg.fillStyle = gr;
    cg.fillRect(0, 0, W, H);
    if (grid) {
      cg.strokeStyle = 'rgba(255,255,255,.045)'; cg.lineWidth = 1;
      cg.beginPath();
      for (let x = 0; x <= W; x += 40) { cg.moveTo(x + 0.5, 0); cg.lineTo(x + 0.5, H); }
      for (let y = 0; y <= H; y += 40) { cg.moveTo(0, y + 0.5); cg.lineTo(W, y + 0.5); }
      cg.stroke();
    }
    const v = cg.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
    cg.fillStyle = v; cg.fillRect(0, 0, W, H);
  });
  g.drawImage(img, 0, 0, W, H);
}
export function circle(g, x, y, r, color) {
  g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); g.fillStyle = color; g.fill();
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const r1 = (n) => Math.round(n * 10) / 10;

// abgerundetes Rechteck (gefüllt)
export function rr(g, x, y, w, h, r, color) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  g.fillStyle = color; g.fill();
}
// leuchtender Kreis
export function glow(g, x, y, r, color, blur = 18) { drawGlow(g, x, y, r, color, blur); }
// Spielfigur: farbiger Ring mit Glanz + Avatar (als fertiges Bildchen zwischengespeichert)
export function token(g, x, y, r, p, { dim = false, flash = false } = {}) {
  const rs = Math.max(4, Math.round(r)); const col = flash ? '#fff' : p.color;
  const img = cached(`tok|${col}|${p.avatar}|${rs}`, rs * 2 + 22, rs * 2 + 22, (cg, c) => {
    const cx = c.width / 2; const cy = c.width / 2 - 2;
    cg.shadowColor = 'rgba(0,0,0,.5)'; cg.shadowBlur = 8; cg.shadowOffsetY = 4;
    cg.beginPath(); cg.arc(cx, cy, rs + 4, 0, Math.PI * 2); cg.fillStyle = col; cg.fill();
    cg.shadowColor = 'transparent';
    const gr = cg.createRadialGradient(cx - rs * 0.4, cy - rs * 0.5, 1, cx, cy, rs);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(225,232,255,.85)');
    cg.beginPath(); cg.arc(cx, cy, rs, 0, Math.PI * 2); cg.fillStyle = gr; cg.fill();
    cg.font = `${Math.round(rs * 1.25)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillStyle = '#000';
    cg.fillText(p.avatar, cx, cy + rs * 0.08);
  });
  const k = r / rs; const w = img.width * k;
  if (dim) g.globalAlpha = 0.35;
  g.drawImage(img, x - w / 2, y - w / 2 + 2 * k, w, w);
  if (dim) g.globalAlpha = 1;
}
// Punkteleiste oben: Chips je Spieler, optional Zeit rechts
export function hud(g, players, values, { time = null, top = 0 } = {}) {
  g.fillStyle = 'rgba(5,8,22,.6)'; g.fillRect(0, top, W, 42);
  const n = players.length; const w = Math.min(210, (W - (time != null ? 110 : 20)) / n);
  players.forEach((p, i) => {
    const x = 10 + i * w;
    rr(g, x, top + 6, w - 8, 30, 15, 'rgba(255,255,255,.08)');
    rr(g, x, top + 6, 6, 30, 3, p.color);
    drawEmoji(g, p.avatar, x + 22, top + 21, 18);
    text(g, String(values[i] ?? ''), x + w - 16, top + 21, 17, '#fff', 'right');
    if (w > 150) text(g, p.name.slice(0, 9), x + 40, top + 21, 14, p.color, 'left');
  });
  if (time != null) {
    rr(g, W - 96, top + 6, 86, 30, 15, time <= 5 ? '#b91c1c' : 'rgba(255,176,32,.2)');
    text(g, '⏱ ' + Math.max(0, Math.ceil(time)), W - 53, top + 21, 18, time <= 5 ? '#fff' : '#ffb020');
  }
}
// große Meldung in der Mitte mit dunklem Band
export function banner(g, s, color = '#fff', y = H / 2) {
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y - 40, W, 80);
  text(g, s, W / 2, y, 40, color);
}
