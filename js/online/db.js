// =====================================================================
//  DATENBANK – dünne Hülle um Firebase Realtime Database (nur Online-Modus)
// =====================================================================
import { firebaseConfig } from '../config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase, ref, set, update, get, remove, onValue, onDisconnect
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const clean = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

export const dbSet = (path, value) => set(ref(db, path), clean(value));
export const dbUpdate = (path, patch) => update(ref(db, path), clean(patch));
export const dbRemove = (path) => remove(ref(db, path));
export const dbGet = async (path) => (await get(ref(db, path))).val();
export const dbListen = (path, cb) => onValue(ref(db, path), (snap) => cb(snap.val()));
export const dbOnDisconnectUpdate = (path, patch) => onDisconnect(ref(db, path)).update(clean(patch));
export const dbCancelDisconnect = (path) => onDisconnect(ref(db, path)).cancel();

// Gemeinsame Uhr (Server-Zeit), damit Timer auf allen Geräten gleich laufen
let offset = 0;
dbListen('.info/serverTimeOffset', (v) => { offset = v || 0; });
export const now = () => Date.now() + offset;
export const onConnected = (cb) => dbListen('.info/connected', (v) => cb(!!v));
