// =====================================================================
//  SPIELER, TEAMS & GESAMTWERTUNG – wird im Browser gespeichert
//  (localStorage), d. h. nach dem Neuladen ist alles noch da.
// =====================================================================
import { PLACE_POINTS, MAX_PLAYERS, CONTROLS } from './config.js';
import { AVATARS, COLORS } from './ui.js';

const KEY = 'ph_state_v2';

export const TEAM_DEFS = [
  { id: 'A', name: 'Team Rot', color: '#ef4444', avatar: '🔥' },
  { id: 'B', name: 'Team Blau', color: '#3b82f6', avatar: '🌊' },
  { id: 'C', name: 'Team Grün', color: '#22c55e', avatar: '🌿' },
  { id: 'D', name: 'Team Gelb', color: '#eab308', avatar: '⚡' }
];

export const S = {
  players: [],       // [{ id, name, avatar, color, team }]
  teamMode: 'solo',  // 'solo' | 'teams'
  teamCount: 2,
  scores: {},        // id → Gesamtpunkte
  settings: {},      // zuletzt benutzte Einstellungen je Spiel
  history: []        // letzte Ergebnisse
};

export function load() {
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { /* neu anfangen */ }
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { /* egal */ }
}

// Spieler-Infos inkl. Steuerung (Spieler 1–4 haben Tasten)
export const withCtl = (p) => ({ ...p, ctl: S.players.indexOf(p) < CONTROLS.length ? S.players.indexOf(p) : -1 });
export const playersCtl = () => S.players.map(withCtl);

export function addPlayer(name, avatar) {
  name = String(name || '').trim().slice(0, 14);
  if (!name) return 'Bitte einen Namen eingeben.';
  if (S.players.length >= MAX_PLAYERS) return `Maximal ${MAX_PLAYERS} Spieler.`;
  if (S.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return 'Den Namen gibt es schon.';
  const used = S.players.map((p) => p.color);
  const color = COLORS.find((c) => !used.includes(c)) || COLORS[S.players.length % COLORS.length];
  S.players.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, avatar: avatar || AVATARS[0], color, team: null });
  autoTeams();
  save();
  return '';
}
export function removePlayer(id) {
  S.players = S.players.filter((p) => p.id !== id);
  delete S.scores[id];
  save();
}
export function movePlayer(id, dir) {
  const i = S.players.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= S.players.length) return;
  [S.players[i], S.players[j]] = [S.players[j], S.players[i]];
  save();
}

export function teamIds() { return TEAM_DEFS.slice(0, S.teamCount).map((t) => t.id); }
export function autoTeams() {
  const ids = teamIds();
  const count = Object.fromEntries(ids.map((id) => [id, 0]));
  S.players.forEach((p) => { if (ids.includes(p.team)) count[p.team]++; });
  S.players.forEach((p) => {
    if (!ids.includes(p.team)) {
      p.team = ids.reduce((a, b) => (count[a] <= count[b] ? a : b));
      count[p.team]++;
    }
  });
}
export function shuffleTeams() {
  const ids = teamIds();
  [...S.players].sort(() => Math.random() - 0.5).forEach((p, i) => { p.team = ids[i % ids.length]; });
  save();
}
export function cycleTeam(id) {
  const ids = teamIds();
  const p = S.players.find((x) => x.id === id);
  if (p) p.team = ids[(ids.indexOf(p.team) + 1) % ids.length];
  save();
}

// "Einheiten" = wer gegeneinander spielt (Spieler oder Teams)
export function units() {
  if (S.teamMode === 'teams') {
    autoTeams();
    return TEAM_DEFS.slice(0, S.teamCount).map((t) => ({
      id: 'T_' + t.id, name: t.name, color: t.color, avatar: t.avatar,
      members: S.players.filter((p) => p.team === t.id).map((p) => p.id)
    })).filter((u) => u.members.length);
  }
  return S.players.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, members: [p.id] }));
}

// Ergebnis eintragen. entries = [{ unit:{id,name,members…}, value: Zahl (höher = besser), label }]
export function award(gameName, entries) {
  const sorted = [...entries].sort((a, b) => b.value - a.value);
  let place = 0; let last = null;
  const ranking = sorted.map((e, i) => {
    if (e.value !== last) { place = i + 1; last = e.value; }
    const pts = PLACE_POINTS[place - 1] ?? PLACE_POINTS[PLACE_POINTS.length - 1];
    (e.unit.members || [e.unit.id]).forEach((pid) => { S.scores[pid] = (S.scores[pid] || 0) + pts; });
    return { ...e.unit, place, label: e.label || '', points: pts };
  });
  S.history = [{ gameName, at: Date.now(), ranking }, ...(S.history || [])].slice(0, 20);
  save();
  return ranking;
}
