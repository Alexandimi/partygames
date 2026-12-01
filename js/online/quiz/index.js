// Liste der Online-Spiele (neues Spiel: Datei anlegen und hier eintragen)
// cat: 'quiz' = Quiz-Spiele, 'party' = Party-Spiele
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

export const ONLINE_QUIZ = [millionaer, schlauer, kartoffel, silben, schaetzen, wahrfalsch, montagsmaler, spion, slf, eher];
export const NEW_QUIZ = new Set(['schaetzen', 'wahrfalsch', 'montagsmaler', 'spion', 'slf', 'eher']);
