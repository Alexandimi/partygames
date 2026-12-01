// =====================================================================
//  SPRACHERKENNUNG (Web Speech API, im Browser eingebaut, kostenlos)
//  Funktioniert in Chrome, Edge und Safari (nicht in Firefox).
// =====================================================================
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
export const speechSupported = () => !!Rec;

// Hört einmal zu und liefert den erkannten Text ('' wenn nichts erkannt)
export function listen({ lang = 'de-DE', maxMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!Rec) { reject(new Error('Spracherkennung wird von diesem Browser nicht unterstützt')); return; }
    const r = new Rec();
    r.lang = lang;
    r.interimResults = false;
    r.maxAlternatives = 1;
    let done = false;
    const finish = (fn, v) => { if (!done) { done = true; clearTimeout(t); fn(v); } };
    r.onresult = (e) => finish(resolve, (e.results?.[0]?.[0]?.transcript || '').trim());
    r.onerror = (e) => finish(e.error === 'no-speech' ? resolve : reject, e.error === 'no-speech' ? '' : new Error('Mikrofon: ' + e.error));
    r.onend = () => finish(resolve, '');
    const t = setTimeout(() => { try { r.stop(); } catch (_) { /* egal */ } }, maxMs);
    try { r.start(); } catch (e) { finish(reject, e); }
  });
}

// Hilfe für Knöpfe: 🎤 drücken → zuhören → Text ins Eingabefeld → fertig-Funktion
export async function micToInput(button, input, onText) {
  if (!speechSupported()) { alert('Spracherkennung geht nur in Chrome, Edge oder Safari. Bitte tippen.'); return; }
  const old = button.textContent;
  button.textContent = '👂 …';
  button.disabled = true;
  try {
    const text = await listen();
    if (input && text) input.value = text;
    if (text) onText(text);
  } catch (e) {
    alert(e.message);
  } finally {
    button.textContent = old;
    button.disabled = false;
  }
}
