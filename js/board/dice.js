// =====================================================================
//  WÜRFELBLOCK – im Mario-Party-Stil, aber immer eindeutig lesbar.
//  Beim Würfeln laufen die Seiten des Würfels schnell durch (reine CSS-
//  Animation, die Seite muss dafür nicht ständig neu gezeichnet werden).
//  Danach steht das Ergebnis groß und gerade da.
// =====================================================================
import { faceLabel } from './chars.js';

// die = { icon, faces }   value = Ergebnis (oder null = rollt noch)   i = Nummer (für versetzte Animation)
export function diceBlock(die, value, i = 0, color = '') {
  const cvar = color ? `--dc:${color};` : '';
  const style = cvar ? ` style="${cvar}"` : '';
  if (value === null || value === undefined) {
    const list = [...die.faces].sort(() => Math.random() - 0.5);
    const faces = [...list, list[0]].map((f) => `<span class="df">${faceLabel(f)}</span>`).join('');
    return `<div class="dblock rolling"${style}><span class="db-icon">${die.icon}</span>
      <div class="db-face"><div class="db-reel" style="--n:${list.length};animation-delay:${-i * 0.13}s">${faces}</div></div></div>`;
  }
  return `<div class="dblock hit" style="${cvar}animation-delay:${i * 0.08}s"><span class="db-icon">${die.icon}</span>
    <div class="db-face"><span class="df">${faceLabel(value)}</span></div></div>`;
}
