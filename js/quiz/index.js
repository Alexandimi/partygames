// =====================================================================
//  LISTE ALLER QUIZ- UND PARTY-SPIELE (rundenbasiert)
//  cat: 'quiz' = Quiz-Spiele, 'party' = Party-Spiele
//  Neues Spiel? → Datei anlegen, hier importieren und eintragen.
// =====================================================================
import millionaer from './millionaer.js';
import schlauer from './schlauer.js';
import silben from './silben.js';
import kartoffel from './kartoffel.js';
import schaetzen from './schaetzen.js';
import wahrfalsch from './wahrfalsch.js';
import eher from './eher.js';
import spion from './spion.js';
import montagsmaler from './montagsmaler.js';
import slf from './slf.js';
import wortbombe from './wortbombe.js';

export const QUIZ = [millionaer, schlauer, kartoffel, silben, schaetzen, wahrfalsch, montagsmaler, spion, slf, eher, wortbombe];
export { NEW_QUIZ } from '../online/quiz/index.js';
