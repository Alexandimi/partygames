// =====================================================================
//  PARTY-BRETT – ANZEIGE (Brett, Figuren, Seitenleiste, Frage-Karte)
//  Wird lokal und online auf jedem Gerät benutzt.
// =====================================================================
import { getMap, VIEW_W, VIEW_H } from './maps.js';
import { esc, show } from '../ui.js';
import { charById } from './chars.js';
import { ITEMS } from './board.js';
import { createBoard3D } from './view3d.js';


const use3d = () => localStorage.getItem('ph_3d') !== '0';

function boardSvg(M) {
  const th = M.theme;
  const P = M.nodes;
  const edges = M.edges.map(([a, b]) => `M${P[a].x.toFixed(1)} ${P[a].y.toFixed(1)}L${P[b].x.toFixed(1)} ${P[b].y.toFixed(1)}`).join('');
  const links = Object.entries(M.links).map(([a, b]) => { const A = P[a]; const B = P[b]; let mx = (A.x + B.x) / 2; let my = (A.y + B.y) / 2; const dl = Math.hypot(mx - 500, my - 310) || 1; mx += ((mx - 500) / dl) * 280; my += ((my - 310) / dl) * 200;
    return `<path d="M${A.x} ${A.y}Q${mx} ${my} ${B.x} ${B.y}" fill="none" stroke="${M.special.T.color}" stroke-width="5" stroke-dasharray="10 10" opacity=".7"/>`; }).join('');
  const spaces = P.map((n, i) => {
    const t = M.info(n.t);
    return `<g transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})"><circle r="27" fill="${t.color}" stroke="rgba(255,255,255,.85)" stroke-width="3"/>
      <text class="sp-ic" y="1">${t.icon}</text>${i === 0 ? '<text class="sp-start" y="-36">START</text>' : ''}${M.junctions[i] ? '<text class="sp-ic" x="24" y="-24" style="font-size:20px">🪧</text>' : ''}</g>`;
  }).join('');
  const mark = { castle: '🏰', volcano: '🌋', temple: '🛕' }[th.landmark] || '⭐';
  return `<defs><radialGradient id="grass-${M.id}" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="${th.svgBg[0]}"/><stop offset="1" stop-color="${th.svgBg[1]}"/></radialGradient></defs>
    <rect x="10" y="10" width="${VIEW_W - 20}" height="${VIEW_H - 20}" rx="60" fill="url(#grass-${M.id})"/>
    <text x="500" y="330" text-anchor="middle" style="font-size:120px;opacity:.85">${mark}</text>
    <path d="${edges}" fill="none" stroke="${th.path}" stroke-width="36" stroke-linecap="round" stroke-linejoin="round" opacity=".38"/>${links}${spaces}`;
}

// root = Container. onButton(i) bei Klick auf Knopf i der Frage-Karte.
// topRight = HTML für Knöpfe oben rechts (z. B. Pause), onTop(action) bei Klick darauf.
export function mountBoardView(root, { onButton, topRight = '', onTop = () => {} }) {
  root.innerHTML = `
    <div class="board-wrap">
      <div class="board-main">
        <div class="board-top"><span class="row gap-s"><span class="pill" id="b-round"></span>
          <button class="btn btn-small btn-ghost" id="b-cam" title="Kamera: Spieler folgen / Übersicht">🎥</button>
          <button class="btn btn-small btn-ghost" id="b-dim" title="3D oder 2D (2D ist schneller auf alten Geräten)"></button></span>
          <span class="row gap-s" id="b-topright">${topRight}</span></div>
        <div class="board-area ${use3d() ? 'is3d' : ''}">
          <canvas id="b-3d" class="board-3d"></canvas>
          <svg id="b-svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}"><g id="b-map"></g><g id="b-hot"></g><g id="b-star"></g><g id="b-tokens"></g></svg>
          <div id="b-prompt" class="board-prompt"></div>
        </div>
      </div>
      <aside class="board-side card"><div id="b-players"></div><h3 class="mt">📜 Verlauf</h3><div id="b-log" class="log"></div></aside>
    </div>`;
  const $ = (id) => root.querySelector('#' + id);
  $('b-prompt').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b && !b.disabled) { b.blur(); onButton(+b.dataset.i); }
  });
  $('b-topright').addEventListener('click', (e) => {
    const b = e.target.closest('[data-top]');
    if (b) { b.blur(); onTop(b.dataset.top); }
  });

  let lastStar = -1; let lastPrompt = ''; let lastSide = ''; let lastLog = ''; const lastVals = {};
  let b3d = null; let lastSt = null; let lastActive = null; let M = null; let POS = []; let lastHot = '';
  const area = root.querySelector('.board-area');
  const setDim = () => {
    $('b-dim').textContent = use3d() ? '2D' : '3D';
    $('b-cam').style.display = use3d() ? '' : 'none';
    area.classList.toggle('is3d', use3d());
    if (use3d() && !b3d) { try { b3d = createBoard3D($('b-3d')); if (lastSt) b3d.update(lastSt, lastActive); } catch (e) { console.error(e); localStorage.setItem('ph_3d', '0'); area.classList.remove('is3d'); } }
    if (!use3d() && b3d) { b3d.destroy(); b3d = null; }
  };
  setDim();
  $('b-dim').addEventListener('click', (e) => { e.currentTarget.blur(); localStorage.setItem('ph_3d', use3d() ? '0' : '1'); setDim(); });
  $('b-cam').addEventListener('click', (e) => { e.currentTarget.blur(); if (b3d) e.currentTarget.textContent = b3d.toggleCam() === 'follow' ? '🎥' : '🗺️'; });

  return {
    setTopRight(html) { if ($('b-topright').innerHTML !== html) $('b-topright').innerHTML = html; },
    // prompt = { html, buttons:[{label, primary, disabled}] } oder null; canAnswer = darf ich klicken?
    render(st, prompt, canAnswer = true, waitingFor = '') {
      if (!st) return;
      // Karte (einmal aufbauen bzw. wenn eine andere Karte gespielt wird)
      if (!M || M.id !== getMap(st.s.map).id) {
        M = getMap(st.s.map); POS = M.nodes.map((n) => [n.x, n.y]);
        $('b-map').innerHTML = boardSvg(M); lastStar = -1; lastHot = '';
        root.querySelector('.board-area').dataset.map = M.id;
      }
      const hotKey = (st.hot || []).join(',');
      if (hotKey !== lastHot) {
        lastHot = hotKey;
        $('b-hot').innerHTML = (st.hot || []).filter((i) => POS[i]).map((i) => `<g transform="translate(${POS[i][0]} ${POS[i][1]})"><circle r="29" fill="#b91c1c" stroke="#fb923c" stroke-width="4"/><text class="sp-ic" y="1">🔥</text></g>`).join('');
      }
      // Stern
      if (st.star !== lastStar) {
        lastStar = st.star;
        const [x, y] = POS[st.star] || POS[0];
        $('b-star').innerHTML = `<g transform="translate(${x} ${y})"><circle r="34" fill="none" stroke="#ffd700" stroke-width="5" class="star-ring"/><text class="sp-star" y="-30">⭐</text></g>`;
      }
      // Figuren
      const layer = $('b-tokens');
      const groups = {};
      st.order.forEach((id) => { const pos = st.players[id].pos; (groups[pos] = groups[pos] || []).push(id); });
      const offsets = [[0, 0], [-14, -12], [14, -12], [0, 14]];
      const activeId = st.stage === 'turns' ? st.order[st.turn] : null;
      lastSt = st; lastActive = activeId;
      if (b3d) b3d.update(st, activeId);
      st.order.forEach((id) => {
        const p = st.players[id];
        let el = layer.querySelector(`[data-id="${id}"]`);
        if (!el) {
          el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          el.setAttribute('data-id', id);
          el.setAttribute('class', 'token');
          el.innerHTML = `<circle r="17" fill="${esc(p.color)}" stroke="#fff" stroke-width="3"/><text y="1">${esc(p.avatar)}</text>`;
          layer.appendChild(el);
        }
        const g = groups[p.pos];
        const [ox, oy] = offsets[(g.length > 1 ? g.indexOf(id) : 0) % 4];
        const [x, y] = POS[p.pos] || POS[0];
        el.style.transform = `translate(${x + ox}px, ${y + oy}px)`;
        el.classList.toggle('active', id === activeId);
      });
      // Seitenleiste
      const ranked = [...st.order].sort((a, b) => st.players[b].stars - st.players[a].stars || st.players[b].coins - st.players[a].coins);
      const side = st.order.map((id) => {
        const p = st.players[id]; const was = lastVals[id];
        // kurz aufploppen lassen, wenn sich Sterne/Münzen geändert haben
        const bump = (k) => (!was || was[k] === p[k] ? '' : p[k] > was[k] ? ' bump-up' : ' bump-down');
        const html = `<div class="bp ${id === activeId ? 'active' : ''}" style="--c:${esc(p.color)}">
          <span class="bp-rank">${ranked.indexOf(id) + 1}.</span><span class="bp-av">${esc(p.avatar)}</span>
          <span class="bp-name">${esc(p.name)}${charById(p.char) && st.s.chars ? ` <span class="bp-char" title="${esc(charById(p.char).name)}">${charById(p.char).icon}</span>` : ''}<small>${(p.items || []).map((it) => ITEMS[it]?.icon || '').join(' ') || '&nbsp;'}</small></span>
          <span class="bp-stat${bump('stars')}">⭐ ${p.stars}</span><span class="bp-stat${bump('coins')}">🪙 ${p.coins}</span></div>`;
        return html;
      }).join('');
      st.order.forEach((id) => { lastVals[id] = { stars: st.players[id].stars, coins: st.players[id].coins }; });
      if (side.replace(/ bump-(up|down)/g, '') !== lastSide) { lastSide = side.replace(/ bump-(up|down)/g, ''); $('b-players').innerHTML = side; }
      const logHtml = (st.log || []).slice(0, 8).map((l) => `<div>${l}</div>`).join('');
      if (logHtml !== lastLog) { lastLog = logHtml; $('b-log').innerHTML = logHtml; }
      const fin = st.s.rounds >= 5 && st.round > st.s.rounds - 3;
      $('b-round').innerHTML = `${M.icon} Runde <b>${Math.min(st.round, st.s.rounds)}</b> / ${st.s.rounds}${fin ? ' · 🔥 Endspurt' : ''}`;
      // Frage-Karte
      const box = $('b-prompt');
      const key = JSON.stringify(prompt || null) + canAnswer + waitingFor;
      if (key !== lastPrompt) {
        lastPrompt = key;
        if (!prompt || !prompt.html) { box.classList.remove('on'); show(box, ''); } else {
          const btns = (prompt.buttons || []).map((b, i) => `<button class="btn ${b.primary !== false && i === 0 ? 'btn-primary' : 'btn-ghost'}" data-i="${i}" ${b.disabled || !canAnswer ? 'disabled' : ''}>${b.label}</button>`).join('');
          show(box, `<div class="prompt-card">${prompt.html}${btns ? `<div class="prompt-btns">${btns}</div>` : ''}
            ${!canAnswer && btns ? `<p class="muted small mt">⏳ ${esc(waitingFor)} entscheidet …</p>` : ''}</div>`);
          box.classList.add('on');
        }
      }
    }
  };
}
