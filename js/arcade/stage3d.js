// =====================================================================
//  HELFER FÜR 3D-MINISPIELE
//  Die Spiellogik rechnet weiter in Bildschirm-Koordinaten (960 × 540).
//  Hier wird das in 3D-Welt-Koordinaten umgerechnet und gezeichnet.
// =====================================================================
import { W, H } from './engine.js';
import { Scene3D } from '../gfx/mini3d.js';

export const K = 20;                               // 20 Bildpunkte = 1 Welt-Einheit
export const TOPBAR = 42;
export const wx = (x) => (x - W / 2) / K;
export const wz = (y) => (y - (H + TOPBAR) / 2) / K;

// pro Zeichenfläche eine Szene merken
const scenes = new WeakMap();
export function sceneFor(g) {
  let s = scenes.get(g);
  if (!s) { s = new Scene3D(g, W, H); scenes.set(g, s); }
  return s;
}
// Himmel/Hintergrund-Verlauf
export function sky(g, top, bottom) {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
// Standard-Kamera: schräg von vorne auf das ganze Feld
export function stdCam(s, t = 0, { y = 27, z = 25, wobble = 2, fov = 50, tz = 1.5 } = {}) {
  s.camera([Math.sin(t * 0.12) * wobble, y, z], [0, -1, tz], fov);
}
// rechteckiger Boden (unter allem)
export function floor(s, x0, z0, x1, z1, color, y = 0) {
  s.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], color, { n: [0, 1, 0], under: true, both: true });
}
