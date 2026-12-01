// =====================================================================
//  PARTY-BRETT – SPIEL-LOGIK (im Stil von Mario Party)
//  Läuft lokal ODER beim Online-Gastgeber. Alles, was angezeigt oder
//  gefragt wird, geht über "io" (siehe board/local.js und online/net-board.js).
//
//  Ablauf einer Runde: Jeder würfelt (1–10) und zieht → Feld-Ereignis
//  → wenn alle dran waren: zufälliges Action-Minispiel (Sieger +10 Münzen).
//  Sterne kosten 20 Münzen und werden beim Vorbeiziehen gekauft.
//  Am Ende: Bonus-Sterne. Sieger = meiste Sterne, dann meiste Münzen.
// =====================================================================
import { getMap, MAP_LIST } from './maps.js';
import { esc, sleep } from '../ui.js';
import { arcadeFor } from '../arcade/index.js';
import { diceBlock } from './dice.js';
import { CHARS, NORMAL_DIE, charById, faceInfo, facesText } from './chars.js';
import { sfx } from '../sound.js';

export const ITEMS = {
  double: { name: 'Doppelwürfel', icon: '🎲', price: 5, desc: 'Würfle mit 2 Würfeln.' },
  triple: { name: 'Dreifachwürfel', icon: '🎰', price: 10, desc: 'Würfle mit 3 Würfeln.' },
  glove: { name: 'Klau-Handschuh', icon: '🧤', price: 8, desc: 'Klau einem Mitspieler bis zu 10 Münzen.' }
};

export const BOARD_SETTINGS = [
  { key: 'map', label: 'Karte', type: 'select', default: 'insel', options: [...MAP_LIST.map((m) => [m.id, `${m.icon} ${m.name} – ${m.short}`]), ['zufall', '🎲 Zufällige Karte']] },
  { key: 'rounds', label: 'Runden', type: 'select', default: '10', options: [['5', '5 (kurz)'], ['10', '10'], ['15', '15'], ['20', '20 (lang)']] },
  { key: 'startCoins', label: 'Start-Münzen', type: 'number', default: 10, min: 0, max: 50 },
  { key: 'starPrice', label: 'Preis pro Stern', type: 'number', default: 20, min: 5, max: 50 },
  { key: 'bonus', label: 'Bonus-Sterne am Ende', type: 'checkbox', default: true },
  { key: 'chars', label: 'Charaktere mit eigenem Würfel', type: 'checkbox', default: true }
];

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
export const pname = (p) => `<b style="color:${esc(p.color)}">${esc(p.avatar)} ${esc(p.name)}</b>`;

// Neuen Spielstand anlegen. players: [{ id, name, avatar, color, ctl? }]
export function newBoardState(players, settings) {
  const mapId = settings.map === 'zufall' || !settings.map ? (settings.map === 'zufall' ? pick(MAP_LIST).id : 'insel') : settings.map;
  const s = {
    map: getMap(mapId).id,
    rounds: +settings.rounds || 10,
    startCoins: Number.isFinite(+settings.startCoins) ? +settings.startCoins : 10,
    starPrice: +settings.starPrice || 20,
    bonus: !!settings.bonus,
    chars: settings.chars === undefined ? true : !!settings.chars
  };
  const st = {
    v: 1, s, round: 1, turn: 0, stage: 'intro', star: 0, log: [],
    order: players.map((p) => p.id).sort(() => Math.random() - 0.5),
    players: Object.fromEntries(players.map((p) => [p.id, {
      name: p.name, avatar: p.avatar, color: p.color, ctl: p.ctl ?? -1,
      pos: 0, coins: s.startCoins, stars: 0, items: [], stats: { mg: 0, max: s.startCoins, events: 0 }
    }]))
  };
  moveStar(st);
  return st;
}

function moveStar(st) {
  const M = getMap(st.s.map);
  const hot = new Set(st.hot || []);
  const blues = M.nodes.map((n, i) => (n.t === 'B' && i !== 0 && i !== st.star && !hot.has(i) ? i : -1)).filter((i) => i >= 0);
  const free = blues.filter((i) => !st.order.some((id) => st.players[id].pos === i));
  // lieber ein Feld, das nicht direkt vor einer Figur liegt (sonst holt man ihn sofort wieder)
  const ahead = (i) => Math.min(...st.order.map((id) => M.dist(st.players[id].pos, i)));
  const far = free.filter((i) => ahead(i) > 10);
  st.star = pick(far.length ? far : free.length ? free : blues);
}

// ---------------------------------------------------------------------
//  Hauptablauf. io = { ask, frame, sync, toast, arcade, save, done, stopped }
// ---------------------------------------------------------------------
export async function runBoard(st, io) {
  const P = (id) => st.players[id];
  const pList = () => st.order.map((id) => ({ id, ...P(id) }));
  const items = (p) => p.items || (p.items = []);
  const log = (html) => { st.log = [html, ...(st.log || [])].slice(0, 30); io.sync(); };
  const check = () => { if (io.stopped()) throw 'stopped'; };
  const final = () => st.s.rounds >= 5 && st.round > st.s.rounds - 3;
  const M = getMap(st.s.map);
  const SP = M.special;

  function coins(p, n) {
    p.coins = Math.max(0, p.coins + n);
    p.stats.max = Math.max(p.stats.max, p.coins);
    if (n > 0) sfx.coin(); else if (n < 0) sfx.bad();
    io.sync();
  }
  async function ask(html, buttons, who = 'any', opts) { check(); const v = await io.ask(html, buttons, who, opts); check(); return v; }
  const ok = (html, who = 'any') => ask(html, [{ label: 'Weiter ➔', value: true }], who);

  async function starOffer(p, id) {
    const price = st.s.starPrice;
    if (p.coins < price) { io.toast(`⭐ ${p.name}: zu wenig Münzen für einen Stern (${price})`); return; }
    const yes = await ask(`<div class="big-emoji">⭐</div><h2>${pname(p)} erreicht den Stern!</h2><p>Für <b>${price} Münzen</b> kaufen?</p>`,
      [{ label: '⭐ Kaufen', value: true }, { label: 'Nein danke', value: false, primary: false }], id);
    if (!yes) return;
    coins(p, -price);
    p.stars++;
    sfx.star();
    moveStar(st);
    log(`${pname(p)} kauft einen ⭐!`);
    // kurz warten, damit man sieht, wohin der Stern fliegt (3D-Brett zeigt den Flug)
    io.frame(`<div class="big-emoji">⭐</div><h2>${pname(p)} hat einen Stern!</h2><p>Der Stern sucht sich einen neuen Platz …</p>`);
    await sleep(3000);
    io.frame(null);
  }

  // Nächstes Feld – an einer Weggabelung darf der Spieler wählen
  async function nextStep(p, id, left) {
    const opts = M.junctions[p.pos];
    if (!opts) return M.next[p.pos][0];
    const btns = opts.map((o) => ({
      label: `${o.label}${o.cost ? ` <small>(${o.cost} 🪙)</small>` : ''}${o.desc ? `<small class="jx-desc">${o.desc}</small>` : ''}`,
      value: o, disabled: o.cost > p.coins, primary: true
    }));
    const pickO = await ask(`<div class="big-emoji">🪧</div><h2>Weggabelung!</h2><p>${pname(p)}, welchen Weg nimmst du? Noch <b>${left}</b> ${left === 1 ? 'Feld' : 'Felder'}.</p>`, btns, id);
    if (pickO.cost) { coins(p, -pickO.cost); log(`${pname(p)} zahlt ${pickO.cost} 🪙 für ${pickO.label}`); }
    else if (pickO.to !== M.next[p.pos][0]) log(`${pname(p)} nimmt ${pickO.label}`);
    return pickO.to;
  }

  async function movePlayer(p, id, steps) {
    st.moving = { id, left: steps };     // Zahl über der Figur zeigt zuerst die ganze Augenzahl
    io.sync();
    await sleep(450);
    for (let i = 0; i < steps; i++) {
      check();
      p.pos = await nextStep(p, id, steps - i);
      st.moving = { id, left: steps - i - 1 };   // für die Schritt-Anzeige über der Figur
      io.sync();
      sfx.step();
      await sleep(260);
      if (p.pos === st.star) { st.moving = null; await starOffer(p, id); }
    }
    st.moving = null;
    io.sync();
  }

  // Würfeln: alle Blöcke laufen, dann bleiben sie nacheinander stehen.
  // Rückgabe: { faces: [...], steps, coins }
  async function rollDice(p, n, die = NORMAL_DIE) {
    const res = Array.from({ length: n }, () => pick(die.faces));
    const html = (shown) => `<h2>${pname(p)} würfelt${die.id !== 'normal' ? ` mit ${die.icon} ${esc(die.name)}` : ''} …</h2>
      <div class="dice-row">${res.map((f, i) => diceBlock(die, i < shown ? f : null, i, p.color)).join('')}</div>`;
    io.frame(html(0));
    for (let t = 0; t < 7; t++) { sfx.tick(); await sleep(115); }
    for (let k = 1; k <= n; k++) { io.frame(html(k)); sfx.hit(); await sleep(k < n ? 380 : 120); }
    const v = res.map(faceInfo);
    const steps = v.reduce((a, b) => a + b.steps, 0); const cn = v.reduce((a, b) => a + b.coins, 0);
    const parts = [];
    if (steps) parts.push(`➡️ <b>${steps}</b> ${steps === 1 ? 'Feld' : 'Felder'}`);
    if (cn) parts.push(`🪙 <b>${cn > 0 ? '+' : '−'}${Math.abs(cn)}</b> Münzen`);
    if (!parts.length) parts.push('😶 <b>0</b> – bleibt stehen');
    io.frame(`${html(n)}<div class="dice-sum">${parts.join(' · ')}</div>`);
    await sleep(1300);
    io.frame(null);
    check();
    return { faces: res, steps, coins: cn };
  }

  // Charakterwahl zu Beginn (jeder Charakter nur einmal)
  async function chooseChars() {
    for (const id of st.order) {
      const p = P(id);
      if (p.char) continue;
      const taken = new Set(st.order.map((o) => P(o).char).filter(Boolean));
      const btns = CHARS.map((c) => ({
        label: `<span class="cb-ic">${c.icon}</span><span class="cb-t"><b>${c.name}</b><small>${facesText(c.faces)}</small></span>`,
        value: c.id, disabled: taken.has(c.id)
      }));
      btns.push({ label: '🎲 Zufällig', value: 'rnd', primary: false });
      const v = await ask(`<h2>${pname(p)}: Wähle deinen Charakter</h2>
        <p class="muted small">Jeder hat einen eigenen Würfel. In jedem Zug darfst du aussuchen: normaler Würfel (1–10) oder dein Charakter-Würfel.</p>
        <div class="char-tips">${CHARS.filter((c) => !taken.has(c.id)).map((c) => `<span>${c.icon} <b>${c.title}:</b> ${c.tip}</span>`).join('')}</div>`, btns, id, { grid: true });
      p.char = v === 'rnd' ? pick(CHARS.filter((c) => !taken.has(c.id))).id : v;
      const c = charById(p.char);
      log(`${pname(p)} spielt als ${c.icon} ${c.name}`);
      io.sync();
    }
  }

  // ---------- Felder ----------
  async function eventSpace(p, id) {
    const others = pList().filter((o) => o.id !== id);
    p.stats.events++;
    log(`${pname(p)}: ❓ Ereignis`);
    const events = [
      async () => { await ok(`<div class="big-emoji">💨</div><h2>Rückenwind!</h2><p>${pname(p)} fliegt 3 Felder weiter.</p>`, id); await movePlayer(p, id, 3); },
      async () => { coins(p, 10); await ok(`<div class="big-emoji">🌧️🪙</div><h2>Münzregen!</h2><p>${pname(p)} bekommt 10 Münzen.</p>`, id); },
      async () => { coins(p, -5); await ok(`<div class="big-emoji">🦝</div><h2>Taschendieb!</h2><p>${pname(p)} verliert 5 Münzen.</p>`, id); },
      async () => {
        const o = P(pick(others).id);
        [p.pos, o.pos] = [o.pos, p.pos];
        io.sync();
        await ok(`<div class="big-emoji">🔄</div><h2>Platztausch!</h2><p>${pname(p)} tauscht den Platz mit ${pname(o)}.</p>`, id);
      },
      async () => {
        let sum = 0;
        others.forEach((o) => { const x = Math.min(3, P(o.id).coins); P(o.id).coins -= x; sum += x; });
        coins(p, sum);
        await ok(`<div class="big-emoji">🎁</div><h2>Geschenke!</h2><p>Alle anderen geben ${pname(p)} je 3 Münzen (insgesamt ${sum}).</p>`, id);
      },
      async () => {
        p.pos = M.prev[st.star][0];
        io.sync();
        await ok(`<div class="big-emoji">🛸</div><h2>Sternen-Teleport!</h2><p>${pname(p)} wird direkt vor den Stern gebeamt.</p>`, id);
      }
    ];
    await pick(events)();
  }

  async function villain(p, id) {
    const all = pList().map((x) => P(x.id));
    const events = [
      () => { const x = Math.min(10, p.coins); coins(p, -x); return `Er klaut ${pname(p)} <b>${x} Münzen</b>!`; },
      () => { all.forEach((o) => { o.coins = Math.max(0, o.coins - 5); }); sfx.bad(); return 'Er verlangt Zoll: <b>alle zahlen 5 Münzen</b>!'; },
      () => {
        const avg = Math.floor(all.reduce((a, o) => a + o.coins, 0) / all.length);
        all.forEach((o) => { o.coins = avg; });
        return `Er mischt alle Münzen – jeder hat jetzt <b>${avg}</b>!`;
      },
      () => { moveStar(st); return 'Er versteckt den <b>Stern</b> woanders!'; }
    ];
    const msg = pick(events)();
    log(`${pname(p)}: 👹 Graf Raffzahn`);
    await ok(`<div class="big-emoji">👹</div><h2>Graf Raffzahn!</h2><p>${msg}</p>`, id);
  }

  async function chance(p, id) {
    const all = pList().map((x) => P(x.id));
    const a = pick(all); const b = pick(all.filter((x) => x !== a));
    for (let i = 0; i < 8; i++) {
      io.frame(`<div class="big-emoji">🎰</div><h2>Glücksrad</h2><p>${pname(pick(all))} ↔ ${pname(pick(all))}</p>`);
      sfx.tick();
      await sleep(110);
    }
    const options = [
      { t: `${pname(a)} gibt ${pname(b)} <b>10 Münzen</b>`, f: () => { const x = Math.min(10, a.coins); a.coins -= x; coins(b, x); } },
      { t: `${pname(a)} und ${pname(b)} <b>tauschen ihre Münzen</b>`, f: () => { [a.coins, b.coins] = [b.coins, a.coins]; } }
    ];
    if (a.stars > 0) options.push({ t: `${pname(a)} gibt ${pname(b)} <b>einen Stern</b>!`, f: () => { a.stars--; b.stars++; sfx.star(); } });
    const o = pick(options);
    o.f();
    log(`🎰 ${o.t}`);
    await ok(`<div class="big-emoji">🎰</div><h2>Glücksrad</h2><p>${o.t}</p>`, id);
  }

  async function shop(p, id) {
    const full = items(p).length >= 3;
    const btns = Object.entries(ITEMS).map(([k, it]) => ({ label: `${it.icon} ${it.name} – ${it.price} 🪙`, value: k, disabled: full || p.coins < it.price, primary: false }));
    btns.push({ label: 'Nichts kaufen', value: '', primary: false });
    const c = await ask(`<div class="big-emoji">🛒</div><h2>Laden</h2><p>${pname(p)} hat 🪙 ${p.coins}${full ? ' (Tasche voll)' : ''}</p>
      <div class="small muted">${Object.values(ITEMS).map((it) => `${it.icon} ${it.name}: ${it.desc}`).join('<br>')}</div>`, btns, id, { keys: false });
    if (!c) return;
    coins(p, -ITEMS[c].price);
    items(p).push(c);
    log(`${pname(p)} kauft ${ITEMS[c].icon} ${ITEMS[c].name}`);
  }

  async function useGlove(p, id) {
    const targets = pList().filter((o) => o.id !== id);
    const tid = await ask(`<div class="big-emoji">🧤</div><h2>Wen beklaust du?</h2>`,
      targets.map((o) => ({ label: `${esc(o.avatar)} ${esc(o.name)} (🪙 ${o.coins})`, value: o.id, primary: false })), id, { keys: false });
    const o = P(tid);
    const x = Math.min(10, o.coins);
    o.coins -= x;
    coins(p, x);
    log(`${pname(p)} klaut ${pname(o)} ${x} 🪙`);
  }

  async function duel(p, id) {
    const targets = pList().filter((o) => o.id !== id);
    const tid = await ask(`<div class="big-emoji">⚔️</div><h2>Duell!</h2><p>${pname(p)}, wen forderst du heraus?</p>`,
      targets.map((o) => ({ label: `${esc(o.avatar)} ${esc(o.name)} (🪙 ${o.coins})`, value: o.id, primary: false })), id, { keys: false });
    const o = P(tid);
    const stake = Math.min(10, p.coins, o.coins);
    const game = pick(arcadeFor(2));
    await ask(`<h2>⚔️ ${pname(p)} gegen ${pname(o)}</h2><p>Einsatz: <b>${stake} Münzen</b> pro Person${stake ? '' : ' (Sieger bekommt 5 von der Bank)'}</p>
      <p>Minispiel: <b>${game.icon} ${esc(game.name)}</b></p>`, [{ label: '⚔️ Duell starten', value: true }], id);
    const res = await io.arcade(game, [{ id, ...p }, { id: tid, ...o }], { title: 'Duell' });
    check();
    const winners = res.filter((r) => r.place === 1 && r.label !== 'abgebrochen');
    let msg = 'Unentschieden – niemand verliert etwas.';
    if (winners.length === 1) {
      const win = P(winners[0].player.id); const lose = win === p ? o : p;
      if (stake) { lose.coins -= stake; coins(win, stake); } else coins(win, 5);
      msg = `${pname(win)} gewinnt das Duell und bekommt ${stake ? stake + ' Münzen vom Gegner' : '5 Münzen'}!`;
      log(`⚔️ ${pname(win)} besiegt ${pname(lose)}`);
    }
    await ok(`<div class="big-emoji">⚔️</div><p>${msg}</p>`);
  }

  async function land(p, id) {
    const t = (st.hot || []).includes(p.pos) ? 'L' : M.nodes[p.pos].t;
    const mult = final() ? 2 : 1;
    if (t === 'L') {
      const x = Math.min(p.coins, SP.L.loss || 5); coins(p, -x);
      log(`${pname(p)}: ${SP.L.icon} ${SP.L.name} −${x} 🪙`);
      await ok(`<div class="big-emoji">${SP.L.icon}</div><h2>${SP.L.name}!</h2><p>${pname(p)} verliert <b>${x} Münzen</b>.</p>`, id);
      return;
    }
    if (t === 'K') {
      const x = 3 + rand(8); coins(p, x);
      log(`${pname(p)}: ${SP.K.icon} ${SP.K.name} +${x} 🪙`);
      await ok(`<div class="big-emoji">${SP.K.icon}</div><h2>${SP.K.name}!</h2><p>${pname(p)} findet <b>${x} Münzen</b>.</p>`, id);
      return;
    }
    if (t === 'T') {
      const to = M.links[p.pos];
      if (to === undefined) return;
      const cost = SP.T.cost || 0;
      let go = true;
      if (cost) {
        go = p.coins >= cost && await ask(`<div class="big-emoji">${SP.T.icon}</div><h2>${SP.T.name}</h2><p>${SP.T.desc}</p>`,
          [{ label: `${SP.T.icon} Ja (${cost} 🪙)`, value: true, disabled: p.coins < cost }, { label: 'Nein danke', value: false, primary: false }], id);
        if (go) coins(p, -cost);
      } else await ok(`<div class="big-emoji">${SP.T.icon}</div><h2>${SP.T.name}!</h2><p>${SP.T.desc}</p>`, id);
      if (go) {
        st.jump = { id, from: p.pos, to, at: Date.now() };       // für die Flug-Animation
        p.pos = to; io.sync(); sfx.star?.();
        log(`${pname(p)}: ${SP.T.icon} ${SP.T.name}`);
        await sleep(1100);
        if (p.pos === st.star) await starOffer(p, id);
      }
      return;
    }
    if (t === 'B') { coins(p, 3 * mult); log(`${pname(p)}: blaues Feld +${3 * mult} 🪙`); await sleep(500); }
    else if (t === 'R') { coins(p, -3 * mult); log(`${pname(p)}: rotes Feld −${3 * mult} 🪙`); await sleep(500); }
    else if (t === 'E') await eventSpace(p, id);
    else if (t === 'D') await duel(p, id);
    else if (t === 'S') await shop(p, id);
    else if (t === 'V') await villain(p, id);
    else if (t === 'C') await chance(p, id);
  }

  // Vulkan: Ausbruch – drei blaue Felder werden bis zum nächsten Ausbruch zu Lava
  async function eruption() {
    st.erupted = st.round;
    const blues = M.nodes.map((n, i) => (n.t === 'B' && i !== 0 && i !== st.star ? i : -1)).filter((i) => i >= 0).sort(() => Math.random() - 0.5);
    st.hot = blues.slice(0, 3);
    st.quake = Date.now();
    io.sync(); sfx.bad();
    log('🌋 Der Vulkan bricht aus! 3 Felder sind jetzt Lava.');
    await ok(`<div class="big-emoji">🌋</div><h2>AUSBRUCH!</h2><p>Der Vulkan spuckt Lava: <b>3 blaue Felder</b> sind jetzt heiß (🔥 −5 Münzen) – bis zum nächsten Ausbruch.</p>`);
  }

  async function playerTurn(id) {
    const p = P(id);
    let dice = 1; let die = NORMAL_DIE;
    const ch = st.s.chars ? charById(p.char) : null;
    for (;;) {
      const btns = [{ label: '🎲 Würfeln <small>(1–10)</small>', value: 'roll' }];
      if (ch) btns.push({ label: `${ch.icon} ${ch.name}-Würfel <small>(${facesText(ch.faces)})</small>`, value: 'char', primary: false });
      items(p).forEach((it, i) => btns.push({ label: `${ITEMS[it].icon} ${ITEMS[it].name}`, value: 'item:' + i, primary: false }));
      const c = await ask(`<h2>${pname(p)} ist dran</h2><p class="muted">⭐ ${p.stars} · 🪙 ${p.coins}${ch ? ` · ${ch.icon} ${ch.name}` : ''}</p>`, btns, id);
      if (c === 'roll') break;
      if (c === 'char') { die = ch; break; }
      const it = items(p).splice(+c.split(':')[1], 1)[0];
      io.sync();
      if (it === 'double') { dice = 2; break; }
      if (it === 'triple') { dice = 3; break; }
      if (it === 'glove') await useGlove(p, id);
    }
    const r = await rollDice(p, dice, die);
    const shown = r.faces.map((f) => { const v = faceInfo(f); return v.coins ? `🪙${v.coins > 0 ? '+' : '−'}${Math.abs(v.coins)}` : v.steps; });
    log(`${pname(p)} würfelt ${die.id !== 'normal' ? die.icon + ' ' : ''}${shown.join(' + ')}${dice > 1 ? ' = ' + r.steps : ''}`);
    if (r.coins) { coins(p, r.coins); await sleep(500); }
    if (r.steps > 0) {
      await movePlayer(p, id, r.steps);
      await land(p, id);
    }
  }

  async function roundMinigame() {
    const list = pList();
    const games = arcadeFor(list.length);
    const startAt = rand(games.length);
    for (let i = 0; i < 12; i++) {
      const gm = games[(startAt + i) % games.length];
      io.frame(`<h2>🎮 Minispiel-Roulette</h2><div class="roulette">${gm.icon} ${esc(gm.name)}</div>`);
      sfx.tick();
      await sleep(80 + i * 14);
    }
    const game = games[(startAt + 11) % games.length];   // genau das Spiel, bei dem das Roulette stehen bleibt
    sfx.hit();
    await ask(`<h2>🎮 Minispiel!</h2><div class="roulette">${game.icon} ${esc(game.name)}</div><p>${esc(game.short)}</p>
      <p class="muted small">Gewinner bekommt 10 🪙, Zweiter 5 🪙.</p>`, [{ label: '▶ Spielen', value: true }]);
    const res = await io.arcade(game, list, { title: `Runde ${st.round}` });
    check();
    const prize = [10, list.length > 2 ? 5 : 0];
    const lines = res.map((r) => {
      const p = P(r.player.id);
      const win = r.label === 'abgebrochen' ? 0 : (prize[r.place - 1] || 0);
      if (win) { coins(p, win); p.stats.mg += win; }
      return `<div class="row between list-row"><span>${r.place}. ${pname(p)}</span><b>${win ? '+' + win + ' 🪙' : ''}</b></div>`;
    }).join('');
    log(`🎮 ${esc(game.name)}: ${res.filter((r) => r.place === 1).map((r) => pname(P(r.player.id))).join(', ')} gewinnt`);
    await ok(`<h2>🏁 ${game.icon} ${esc(game.name)}</h2>${lines}`);
  }

  async function finale() {
    await ok(`<div class="big-emoji">🏁</div><h2>Das Spiel ist vorbei!</h2><p>Jetzt wird abgerechnet …</p>`);
    if (st.s.bonus) {
      const bonus = [
        { icon: '🎮', title: 'Minispiel-Star', desc: 'die meisten Münzen in Minispielen', val: (p) => p.stats.mg },
        { icon: '💰', title: 'Münzen-Star', desc: 'den höchsten Münzstand im Spiel', val: (p) => p.stats.max },
        { icon: '❓', title: 'Ereignis-Star', desc: 'die meisten ❓-Felder', val: (p) => p.stats.events }
      ];
      for (const b of bonus) {
        const all = pList().map((x) => P(x.id));
        const best = Math.max(...all.map(b.val));
        const winners = best > 0 ? all.filter((p) => b.val(p) === best) : [];
        winners.forEach((p) => { p.stars++; });
        io.sync();
        if (winners.length) sfx.star();
        await ok(`<div class="big-emoji">${b.icon}⭐</div><h2>${b.title}</h2><p>Für ${b.desc}:</p>
          <p>${winners.length ? winners.map(pname).join(', ') + ` (${best})` : 'niemand'}</p>`);
      }
    }
    const all = pList().sort((a, b) => P(b.id).stars - P(a.id).stars || P(b.id).coins - P(a.id).coins).map((x) => ({ id: x.id, ...P(x.id) }));
    sfx.win();
    await ask(`<div class="big-emoji">👑</div><h2>${pname(all[0])} gewinnt!</h2>
      ${all.map((p, i) => `<div class="row between list-row"><span>${i + 1}. ${pname(p)}</span><span>⭐ ${p.stars} · 🪙 ${p.coins}</span></div>`).join('')}`,
    [{ label: 'Ergebnis übernehmen ➔', value: true }]);
    io.done(all.map((p) => ({
      unit: { id: p.id, name: p.name, avatar: p.avatar, color: p.color, members: [p.id] },
      value: p.stars * 10000 + p.coins,
      label: `⭐ ${p.stars} · 🪙 ${p.coins}`
    })));
  }

  // ---------- los geht's ----------
  io.sync();
  if (st.stage === 'intro') {
    await ask(`<h2>🎲 Party-Brett</h2><p>Reihenfolge:</p><div class="order">${pList().map((p, i) => `<div>${i + 1}. ${pname(p)}</div>`).join('')}</div>
      <p class="muted small">Würfeln mit der Aktionstaste (Leertaste/Enter) oder per Knopf.</p>`, [{ label: "Los geht's! ➔", value: true }]);
    if (st.s.chars) await chooseChars();
    st.stage = 'turns';
  }
  while (st.round <= st.s.rounds) {
    if (st.stage === 'turns') {
      if (st.turn === 0 && M.eruption && st.round > 1 && st.round % M.eruption === 0 && st.erupted !== st.round) await eruption();
      if (st.turn === 0) {
        if (st.s.rounds >= 5 && st.round === st.s.rounds - 2) {
          await ok(`<div class="big-emoji">🔥</div><h2>ENDSPURT!</h2><p>Die letzten 3 Runden: Blaue und rote Felder zählen <b>doppelt</b>!</p>`);
        } else io.toast(`Runde ${st.round} von ${st.s.rounds}`);
      }
      while (st.turn < st.order.length) {
        io.save();
        io.sync();
        await playerTurn(st.order[st.turn]);
        st.turn++;
      }
      st.stage = 'minigame';
    }
    io.save();
    io.sync();
    await roundMinigame();
    st.round++;
    st.turn = 0;
    st.stage = 'turns';
  }
  st.stage = 'end';
  io.sync();
  await finale();
}
