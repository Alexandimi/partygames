// =====================================================================
//  KONFIGURATION – hier kannst du die wichtigsten Dinge anpassen.
// =====================================================================

// Name der Website (oben links und im Browser-Tab)
export const SITE_NAME = 'PARTY-HUB';

// Punkte für die Gesamtwertung nach jedem Spiel (Platz 1, 2, 3, ab Platz 4)
export const PLACE_POINTS = [5, 3, 2, 1];

// Maximal so viele Spieler (Quiz). Action-Minispiele & Party-Brett: max. 4.
export const MAX_PLAYERS = 8;

// Tastatur-Belegung: Spieler 1–4 bekommen je einen Tastenblock.
// (Codes siehe https://developer.mozilla.org/docs/Web/API/KeyboardEvent/code)
export const CONTROLS = [
  { label: 'W A S D · Leertaste', short: 'WASD',
    keys: { up: ['KeyW'], left: ['KeyA'], down: ['KeyS'], right: ['KeyD'], action: ['Space'] } },
  { label: 'Pfeiltasten · Enter', short: 'Pfeile',
    keys: { up: ['ArrowUp'], left: ['ArrowLeft'], down: ['ArrowDown'], right: ['ArrowRight'], action: ['Enter', 'NumpadEnter'] } },
  { label: 'I J K L · O', short: 'IJKL',
    keys: { up: ['KeyI'], left: ['KeyJ'], down: ['KeyK'], right: ['KeyL'], action: ['KeyO'] } },
  { label: 'T F G H · R (oder Ziffernblock 8 4 5 6 · 0)', short: 'TFGH',
    keys: { up: ['KeyT', 'Numpad8'], left: ['KeyF', 'Numpad4'], down: ['KeyG', 'Numpad5'], right: ['KeyH', 'Numpad6'], action: ['KeyR', 'Numpad0'] } }
];

// ---------------------------------------------------------------------
//  ONLINE-MODUS (Firebase Realtime Database, kostenloser Spark-Plan)
//  Der apiKey ist KEIN Geheimnis – geschützt wird über die Datenbank-Regeln.
// ---------------------------------------------------------------------
export const ONLINE_ROOT = 'parties2';
export const firebaseConfig = {
  apiKey: "AIzaSyB3CpqJa167Zh1L0GB9Tn3k6beyekKkf9Y",
  authDomain: "duemmer-game.firebaseapp.com",
  databaseURL: "https://duemmer-game-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "duemmer-game",
  storageBucket: "duemmer-game.firebasestorage.app",
  messagingSenderId: "924052633059",
  appId: "1:924052633059:web:cea82f725adbdadd401cd6"
};

// Wie oft der Gastgeber den Zustand von Action-Spielen verschickt (pro Sekunde).
// Höher = flüssiger, aber mehr Datenverbrauch.
export const NET_RATE = 20;
