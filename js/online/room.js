// =====================================================================
//  ONLINE-RAUM – Spieler, Teams, Befehle, Punkte.
//
//  Grundprinzip wie in deinem alten Spiel: Wer die Lobby erstellt, ist
//  GASTGEBER (Host). Sein Browser ist der "Schiedsrichter": Er rechnet das
//  Spiel und schreibt den Stand in Firebase. Alle anderen schicken nur
//  Befehle ("ich wähle B") und Tastendrücke – und sehen das Spiel live.
// =====================================================================
import { ONLINE_ROOT, PLACE_POINTS } from '../config.js';
import { dbSet, dbUpdate, dbRemove, now } from './db.js';
import { TEAM_DEFS } from '../state.js';

export class Room {
  constructor(code, pid) {
    this.code = code;
    this.pid = pid;
    this.path = `${ONLINE_ROOT}/${code}`;
    this.data = null;
    this.handlers = {};          // scope → Funktion(cmd)  (nur beim Host)
    this._once = new Set();
    this._done = new Set();
  }

  // ---------- Lesen ----------
  get isHost() { return this.data?.meta?.host === this.pid; }
  get me() { return this.player(this.pid); }
  player(pid) { return this.data?.players?.[pid] || null; }
  now() { return now(); }
  // alle Spieler (ohne "Geister"), nach Beitritt sortiert
  allPlayers() {
    return Object.entries(this.data?.players || {})
      .filter(([, p]) => p && p.name)
      .sort((a, b) => (a[1].joined || 0) - (b[1].joined || 0))
      .map(([id, p]) => ({ id, ...p }));
  }
  // nur Mitspieler (Moderator spielt nicht mit)
  playing() { return this.allPlayers().filter((p) => p.role !== 'mod'); }

  // Einheiten = Spieler oder Teams (für Quiz)
  computeUnits() {
    const ps = this.playing();
    const s = this.data?.settings || {};
    if (s.teamMode === 'teams') {
      return TEAM_DEFS.slice(0, s.teamCount || 2).map((t) => ({
        id: 'T_' + t.id, name: t.name, color: t.color, avatar: t.avatar,
        members: ps.filter((p) => p.team === t.id).map((p) => p.id)
      })).filter((u) => u.members.length);
    }
    return ps.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, members: [p.id] }));
  }

  // ---------- Quiz-Helfer ----------
  get quiz() { return this.data?.quiz || null; }
  quizUnits() { return this.quiz?.units || []; }
  quizUnit(id) { return this.quizUnits().find((u) => u.id === id) || null; }
  unitOf(pid) { return this.quizUnits().find((u) => (u.members || []).includes(pid))?.id || null; }
  updateQuiz(patch) {
    const out = {};
    for (const k of Object.keys(patch)) out['quiz/' + k] = patch[k];
    return this.update(out);
  }
  finishQuiz(entries) {
    const q = this.quiz;
    if (!q || !this.once('fin-' + q.run)) return;
    return this.award(q.name || 'Quiz', entries);
  }
  // Der Gastgeber bewertet (ist "Moderator"). Spielt er selbst mit, sieht er Lösungen erst nach dem Aufdecken.
  get hostPlays() { const h = this.player(this.data?.meta?.host); return !!h && h.role !== 'mod'; }

  once(key) {
    if (this._once.has(key)) return false;
    this._once.add(key);
    return true;
  }

  // ---------- Schreiben ----------
  update(patch) { return dbUpdate(this.path, patch); }
  set(sub, value) { return dbSet(`${this.path}/${sub}`, value); }
  remove(sub) { return dbRemove(`${this.path}/${sub}`); }

  // Befehl an den Host schicken (beim Host selbst: sofort ausführen)
  command(scope, type, data = {}) {
    const cmd = { scope, type, data, from: this.pid, at: now() };
    if (this.isHost) return this.handle(cmd);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    return dbSet(`${this.path}/commands/${id}`, cmd);
  }
  handle(cmd) {
    const fn = this.handlers[cmd.scope];
    if (!fn) return;
    cmd.data = cmd.data || {};
    try { fn(cmd); } catch (e) { console.error('Befehl fehlgeschlagen', cmd, e); }
  }
  processCommands() {
    const cmds = this.data?.commands;
    if (!cmds || !this.isHost) return;
    for (const key of Object.keys(cmds).sort()) {
      if (this._done.has(key)) continue;
      this._done.add(key);
      dbRemove(`${this.path}/commands/${key}`);
      this.handle(cmds[key]);
    }
  }

  // Ergebnis eintragen → Gesamtwertung + Ergebnis-Bildschirm für alle
  award(gameName, entries) {
    const sorted = [...entries].sort((a, b) => b.value - a.value);
    const patch = {};
    const ranking = [];
    let place = 0; let last = null;
    sorted.forEach((e, i) => {
      if (e.value !== last) { place = i + 1; last = e.value; }
      const pts = PLACE_POINTS[place - 1] ?? PLACE_POINTS[PLACE_POINTS.length - 1];
      (e.unit.members || [e.unit.id]).forEach((pid) => {
        const old = patch['scores/' + pid] ?? (this.data?.scores?.[pid] || 0);
        patch['scores/' + pid] = old + pts;
      });
      ranking.push({ id: e.unit.id, name: e.unit.name, avatar: e.unit.avatar, color: e.unit.color, members: e.unit.members || [e.unit.id], place, label: e.label || '', points: pts });
    });
    patch.results = { gameName, ranking };
    patch['meta/status'] = 'results';
    patch.quiz = null;
    patch.board = null;
    patch.arcade = null;
    patch.commands = null;
    return this.update(patch);
  }
}
