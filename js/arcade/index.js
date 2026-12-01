// =====================================================================
//  LISTE ALLER ACTION-MINISPIELE
//  Neues Minispiel? → z. B. sprint.js kopieren, anpassen, hier eintragen.
//  min/max = wie viele Spieler gleichzeitig mitspielen können.
// =====================================================================
import pong from './pong.js';
import bomben from './bomben.js';
import huetchen from './huetchen.js';
import fallschirm from './fallschirm.js';
import wolken from './wolken.js';
import huehner from './huehner.js';
import tetris from './tetris.js';
import tron from './tron.js';
import muenzjagd from './muenzjagd.js';
import reaktion from './reaktion.js';
import sprint from './sprint.js';
import snake from './snake.js';
import sumo from './sumo.js';
import meteor from './meteor.js';
import farbe from './farbe.js';
import bombe from './bombe.js';
import simon from './simon.js';
import flappy from './flappy.js';
import ballon from './ballon.js';
import ziel from './ziel.js';
import huerden from './huerden.js';
import kart from './kart.js';
import kicker from './kicker.js';
import turm from './turm.js';
import rhythmus from './rhythmus.js';
import schneeball from './schneeball.js';
import angeln from './angeln.js';
import mathe from './mathe.js';
import huegel from './huegel.js';
import panik from './panik.js';
import bowling from './bowling.js';
import kanonen from './kanonen.js';
import seil from './seil.js';
import tau from './tau.js';

export const ARCADE = [bomben, huehner, wolken, fallschirm, huetchen, panik, bowling, kanonen, seil, tau, kart, kicker, snake, sumo, schneeball, huegel, meteor, farbe, bombe, flappy, turm, rhythmus, angeln, ziel, huerden, ballon,
  mathe, simon, pong, tetris, tron, muenzjagd, reaktion, sprint];

// Kategorien für die Filter in der Auswahl
export const ARCADE_CATS = [
  ['all', '✨ Alle'], ['3d', '🧊 3D'], ['action', '💥 Action'], ['skill', '🎯 Geschick'], ['brain', '🧠 Köpfchen'], ['big', '👥 5–8 Spieler'], ['new', '🆕 Neu']
];
const CAT = {
  action: ['bomben', 'huehner', 'kanonen', 'tau', 'kart', 'kicker', 'sumo', 'schneeball', 'huegel', 'bombe', 'meteor', 'pong', 'tron', 'snake'],
  skill: ['wolken', 'fallschirm', 'panik', 'bowling', 'seil', 'flappy', 'turm', 'rhythmus', 'angeln', 'ziel', 'huerden', 'ballon', 'reaktion', 'sprint', 'farbe', 'muenzjagd'],
  brain: ['huetchen', 'mathe', 'simon', 'tetris']
};
export function arcadeFilter(cat) {
  if (cat === 'new') return ARCADE.filter((g) => NEW_GAMES.has(g.id));
  if (cat === '3d') return ARCADE.filter((g) => g.is3d);
  if (cat === 'big') return ARCADE.filter((g) => g.max >= 5);
  if (CAT[cat]) return ARCADE.filter((g) => CAT[cat].includes(g.id));
  return ARCADE;
}
export const arcadeFor = (n) => ARCADE.filter((g) => g.min <= n && n <= g.max);

// Neue Spiele bekommen in der Auswahl ein NEU-Abzeichen
export const NEW_GAMES = new Set(['bomben', 'huehner', 'wolken', 'fallschirm', 'huetchen', 'kart']);
// Farbe je Spielkarte (Leuchtakzent)
export const cardColor = (id) => ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899', '#eab308', '#14b8a6', '#ef4444'][[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 8];
