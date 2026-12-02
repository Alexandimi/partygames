# PARTY-HUB – Anleitung (Version 15: Wortbombe, neue Kart-Strecke, KI-Prüfung)

> **Neu in Version 15**
> - 📦 **Kleines Update-Paket** mit nur den geänderten Dateien + Hilfe, falls GitHub bei „Processing your files“ hängt (Abschnitt 0).
> - 🔍 Alle 11 Quiz- und Party-Spiele lokal und online (Gastgeber + 2 Mitspieler, PC und Handy) automatisch
>   durchgeklickt: keine Fehler. Wortbombe passt jetzt auch auf schmale Handys (war 8 Pixel zu breit).
> - Sonst wie Version 14 (siehe unten).

> **Neu in Version 14**
> - 💣 **Neues Party-Spiel „Wortbombe“** (wie „BombParty“ auf jklm.fun): Die Bombe zeigt eine Silbe, z. B. **UNG**.
>   Wer dran ist, tippt schnell ein Wort, das sie enthält („Wohnung“) → die Bombe wandert weiter. Wann sie
>   explodiert, weiß niemand – wer sie dann hält, verliert ein Leben. Jedes Wort nur einmal. Wer alle Buchstaben
>   (A–Z ohne Q, X, Y) gesammelt hat, bekommt ein Leben dazu. Online sehen alle **live**, was gerade getippt wird.
>   Das Spiel prüft die Wörter mit einem eingebauten Wörterbuch (~54 000 Wörter, `data/woerter.txt`) und erkennt
>   zusammengesetzte Wörter wie „Haustürschlüssel“ selbst – ganz ohne KI, also ohne Limit.
> - 🏎️ **Kart-Rennen:** breitere Strecke, **Leitplanken** an den Kurven (man prallt ab und rutscht an ihnen entlang),
>   der Bildrand ist eine Bande. In **zwei Kurven gibt es keine Leitplanke**: dort fliegt man ins 🌊 **Wasser** bzw.
>   in den ⚠️ **Abgrund** und wird nach kurzer Pause zurück auf die Strecke gesetzt. Im Gras ist man weniger gebremst.
> - 👀 **Online-Lobby:** Mitspieler sehen jetzt **live genau das, was der Gastgeber sieht** (Reiter, ausgewähltes Spiel,
>   Einstellungen, wer mitspielt) – nur auswählen und starten kann weiterhin nur der Gastgeber.
>   Eigene Fragen des Gastgebers bleiben geheim.
> - 🩺 **KI-Prüfseite:** `https://DEINE-ADRESSE.vercel.app/api/ai?test=1` zeigt jetzt verständlich, ob der Schlüssel
>   gefunden wurde, ob er gültig ist und was genau nicht stimmt (mit Lösung). Link auch in den Quiz-Einstellungen
>   („🩺 KI prüfen“). Leerzeichen/Anführungszeichen im Schlüssel und vertauschte Felder (Groq-Schlüssel im
>   Gemini-Feld) werden automatisch erkannt.

> **Neu in Version 13**

> **Neu in Version 13** (Kurzfassung)
> - 🚀 **Online-Minispiele laufen flüssig:** Der Spielstand (20× pro Sekunde) und die Tastendrücke liegen jetzt in
>   einem **eigenen kleinen Bereich** der Datenbank (z. B. `ABCDLV` neben der Lobby `ABCD`). Vorher hat jedes Gerät
>   bei **jedem** Spielstand und **jedem** Tastendruck die komplette Lobby (Spieler, Punkte, Brett, Quiz …) neu
>   eingelesen und neu aufgebaut – das war der Hauptgrund für das Ruckeln mit mehreren Leuten.
>   Auch die 😀-Reaktionen haben jetzt einen eigenen Bereich (`ABCDEM`).
> - 🎮 **Deine eigene Figur reagiert sofort** (Kart-Rennen, Münzjagd, Sumo, Schneeball, Plattform-Panik, Kicker,
>   Pong und 9 weitere): Dein Gerät rechnet deine Figur selbst voraus, statt auf die Antwort des Gastgebers zu
>   warten (vorher ca. 0,2 Sekunden Verzögerung). Der Gastgeber entscheidet weiterhin, wer gewinnt – kleine
>   Abweichungen werden unsichtbar ausgeglichen.
> - 🏗️ **Turmbau:** Die fertigen Türme werden nur noch neu gemalt, wenn ein Block landet (vorher jedes Bild
>   Hunderte Flächen) → bei 8 Spielern und hohen Türmen ca. **10× weniger Rechenarbeit**.
> - 🎳 **Bowling:** Pins sind jetzt fertige Bilder statt vieler 3D-Flächen (doppelt so schnell, sehen besser aus).
> - 🌋 Alle 3D-Minispiele: Dinge außerhalb des Bildes werden gar nicht erst berechnet, runde Körper haben je nach
>   Größe weniger Ecken (sieht gleich aus, spart viel).
> - 🧹 Kein regelmäßiges „Hängen“ mehr durch den Bilder-Zwischenspeicher (vorher wurde er alle paar Minuten
>   komplett geleert und neu aufgebaut).
> - ✅ **Firebase-Regeln müssen NICHT geändert werden** – die neuen Bereiche passen schon zu den bestehenden Regeln.

> **Neu in Version 12**
> - 🩺 **Selbst-Check beim Start:** Wenn die Seite nicht starten kann (z. B. weil beim Hochladen auf GitHub eine
>   Datei gefehlt hat oder eine alte Datei liegen geblieben ist), steht dort nicht mehr nur „⏳ Lade …“, sondern
>   genau, **welche Dateien fehlen oder veraltet sind**. Diese dann einfach noch einmal hochladen.
> - 🔄 Neue Dateien werden vom Browser nicht mehr aus dem Zwischenspeicher genommen (keine Mischung aus alter und
>   neuer Version mehr).
> - ⚠️ **Wichtig beim Hochladen:** GitHub nimmt im Browser **höchstens 100 Dateien auf einmal**. Das Spiel hat
>   inzwischen über 100 Dateien – deshalb in **zwei Schritten** hochladen (siehe Abschnitt 0).

> **Neu in Version 11**: siehe unten.


> **Neu in Version 11**
> - 🗺️ **Drei Karten fürs Party-Brett** – mit **Weggabelungen** (🪧), an denen du selbst entscheidest:
>   - 🏝️ **Sonneninsel:** Hängebrücke als Abkürzung, Schatzpfad, ⛵ Boot über die Bucht (3 Münzen), 🦀 Krabben, 💰 Schatzkisten.
>   - 🌋 **Vulkaninsel:** Lavapfad (viel kürzer, aber heiß), Edelsteinmine, 🛝 Lavarutsche, 💎 Edelsteine –
>     und **alle 3 Runden bricht der Vulkan aus**: 3 blaue Felder werden zu Lava (−5 Münzen), die Kamera wackelt.
>   - 🌴 **Dschungel:** Tempelpfad (Eintritt 5 Münzen), Sumpfweg mit 🐍 Schlangen, 🌿 Liane (kostenlos weiter), 🍌 Bananen.
>   Jede Karte sieht in 3D anders aus (Burg, Vulkan mit Rauch, Tempel mit Fackeln; Palmen, Felsen, Dschungelbäume).
>   Auswahl über große Karten-Knöpfe beim Start (auch online).
> - 🕹️ **5 neue Minispiele (jetzt 34):** 💣 Bomben-Labyrinth · 🐔 Hühnerjagd · ☁️ Wolkenhüpfer · 🪂 Fallschirm-Landung · 🥜 Hütchenspiel.
> - 🎨 **Neues Aussehen** für Lichtrenner (Neon), Schnellster Finger (Ampel), Tasten-Sprint (Laufbahn) und Münzjagd.
> - 🧭 **Knöpfe sauber eingebaut:** „Was spielen wir?“ sitzt jetzt im Willkommensbereich statt schief über der Insel,
>   Musik 🎵 und Reaktionen 😀 sind Knöpfe in der Kopfzeile statt schwebender Kreise (im Minispiel gibt es 😀 weiter unten rechts).
> - 🐞 **Fehler behoben:** Einstellungen gingen verloren, wenn sich die Anzeige zwischendurch aktualisierte (z. B. online,
>   wenn jemand beitritt) – jetzt wird jede Änderung sofort gemerkt · Leertaste konnte nach einem Klick einen
>   falschen Knopf auslösen · alle 34 Minispiele automatisch geprüft (2/4/8 Spieler, auch mit Online-Daten) und
>   mitten im Spiel abfotografiert, um Darstellungsfehler zu finden.

> **Neu in Version 10**
> - 🎲 **Neuer Würfelblock:** Die Seiten laufen beim Würfeln durch, dann steht die Zahl **groß und gerade**
>   da (z. B. „7“ und darunter „➡️ 7 Felder“). Die Zahl erscheint zusätzlich über der Figur und zählt beim
>   Laufen herunter.
> - 🦉 **Charaktere mit eigenem Würfel** (wie in Mario Party, abschaltbar in den Brett-Einstellungen):
>   Zu Beginn wählt jeder einen Charakter. In jedem Zug darfst du wählen: **normaler Würfel (1–10)** oder
>   **dein Charakter-Würfel**. Alle sind ausbalanciert (Tabelle unten).
> - 🏎️ **Kart-Rennen in 2D** mit richtiger Rennstrecke: Haarnadelkurve, S-Kurven, Turbo-Pfeile.
>   Abkürzen durchs Gras zählt nicht. Auch ⚽ Kicker, ☃️ Schneeballschlacht, ☄️ Meteoritenregen und
>   🏍️ Lichtrenner sind wieder 2D – übersichtlicher und schneller. In 3D bleiben die Spiele, bei denen
>   3D wirklich etwas bringt (Plattform-Panik, Bowling, Kanonen-Chaos, Eisscholle, König des Hügels, Turmbau).
> - ⚖️ **Faires Online-Spiel:** Bei „Schnellster Finger“ und „Mathe-Blitz“ misst jetzt **jedes Gerät selbst**,
>   wie schnell sein Spieler reagiert hat – die Internet-Verzögerung zählt nicht mehr. Bei Timing-Spielen
>   (Rhythmus-Held, Seilspringen, Turmbau, Angeln, Flatter-Flucht, Hürdenlauf) wird ein Tastendruck so
>   gewertet, als wäre er ohne Verzögerung angekommen. Die Gäste sind dadurch nicht mehr im Nachteil.
> - 🖱️ **Keine verlorenen Klicks mehr:** Früher wurde die Anzeige bei jeder Änderung komplett neu aufgebaut.
>   Klickte man genau in diesem Moment (besonders der Gastgeber, bei dem am meisten passiert), ging der
>   Klick verloren. Jetzt werden nur noch die geänderten Teile ausgetauscht; zusätzlich holt die Seite
>   einen „verschluckten“ Klick automatisch nach.
> - 🌊 **3D-Brett repariert:** Trat beim Zeichnen ein Fehler auf, blieb das Bild stehen und man sah nur
>   noch das Meer. Jetzt fängt sich die Ansicht selbst wieder; verworfene Zwischenbilder (z. B. nach
>   App-Wechsel am Handy) werden neu gemalt.
> - ⚡ **Minispiele flüssiger:** Emojis, Schrift und Leuchteffekte werden einmal vorbereitet und dann nur
>   noch kopiert (vorher hat der Browser sie in jedem Bild neu gerechnet – besonders unter Windows teuer).
>   Kommt ein Gerät trotzdem nicht hinterher, rechnet es automatisch mit etwas kleinerer Auflösung.
>   Online bewegen sich Figuren bei den Gästen jetzt weich statt ruckelig.
> - 🐞 Fehler behoben: Das Minispiel-Roulette spielte manchmal ein anderes Spiel als angezeigt ·
>   bei Mathe-Blitz sah man vorher, was die anderen gewählt hatten (abgucken) · „1 Punkte“ → „1 Punkt“ ·
>   alle 29 Minispiele wurden automatisch mit 2, 4 und 8 Spielern und mit Online-Daten durchgespielt.

Es gibt zwei Arten zu spielen:

| | **Lokal** (ein Gerät) | **🌐 Online** (jeder an seinem Gerät) |
|---|---|---|
| Wer? | Alle sitzen zusammen an einem PC/Handy | Freunde sind woanders (z. B. im Discord) |
| Wie verbinden? | gar nicht | Lobby-Code oder Einladungslink |
| Steuerung | Spieler 1–4 haben eigene Tastenblöcke | Jeder: **WASD oder Pfeiltasten** + Leertaste/Enter, am Handy Touch |
| Braucht Firebase? | nein | ja (kostenloser Spark-Plan) |

Alle Spiele gibt es lokal (ein Gerät) **und** online (jeder an seinem Gerät):

| Bereich | Spiele |
|---|---|
| 🧠 **Quiz** | Wer knackt die Million? · Wer ist schlauer? (+ Voting) · Heiße Kartoffel · Silbensalat · **NEU:** 📏 Schätz mal! · ⚖️ Wahr oder Falsch? (Blitzrunde) |
| 🎉 **Party-Spiele (NEU)** | 🎨 Montagsmaler (zeichnen & raten, online live) · 🕵️ Spion (wer kennt den Begriff nicht?) · 🏙️ Stadt, Land, Fluss (KI prüft die Antworten) · 🤔 Wer würde eher …? |
| 🕹️ **Arcade (34 Minispiele, 6 davon in 3D)** | **NEU:** 💣 Bomben-Labyrinth · 🐔 Hühnerjagd · ☁️ Wolkenhüpfer · 🪂 Fallschirm-Landung · 🥜 Hütchenspiel – **In 3D:** 🌋 Plattform-Panik · 🎳 Bowling · 🏴‍☠️ Kanonen-Chaos · 🧊 Eisscholle · 👑 König des Hügels · 🏗️ Turmbau – **in 2D:** 🏎️ Kart-Rennen (neue Strecke) · ⚽ Kicker · ☃️ Schneeballschlacht · ☄️ Meteoritenregen · 🏍️ Lichtrenner · Seilspringen, Tauziehen, Rhythmus-Held, Angeln, Mathe-Blitz, Schlangen-Arena, Farbklecks, Bomben-Fangen, Flatter-Flucht, Zielscheiben, Hürdenlauf, Ballon-Poker, Pfeil-Gedächtnis, Ping-Pong, Block-Duell, Münzjagd, Schnellster Finger, Tasten-Sprint |
| 🎲 **Party-Brett in 3D** | Mario-Party-Stil mit **3 Karten** (Insel, Vulkan, Dschungel) und Weggabelungen: Charaktere mit eigenem Würfel, Kamera folgt dem Spieler, Figuren hüpfen Feld für Feld, Münz- und Stern-Animationen. Alle Arcade-Spiele kommen als Minispiele vor. Knopf 🎥 = Übersicht/Folgen, Knopf 2D/3D = umschalten (2D für sehr alte Geräte). |

In der Arcade-Auswahl helfen Filter: 🧊 3D · 💥 Action · 🎯 Geschick · 🧠 Köpfchen · 👥 5–8 Spieler · 🆕 Neu.

**Extras:**
- 🎡 **Glücksrad „Was spielen wir?“** – auf der Startseite (unter der 3D-Insel) und online in der Lobby
  (Knopf „🎡 Glücksrad“ beim Gastgeber – alle sehen das Rad gleichzeitig drehen).
- 🏃 **Minispiel-Marathon** – in der Arcade: 5 zufällige Minispiele am Stück, dazwischen Zwischenstand mit
  Siegertreppchen, am Ende die Gesamtsieger. Lokal und online.
- 😀 **Emoji-Reaktionen (online)** – Knopf unten rechts: 👏 😂 🔥 😱 🎉 👀 💀 ❤️ fliegen bei allen über den
  Bildschirm, auch während Minispielen. Klappt nach ein paar Sekunden von selbst wieder zu.
- 🏆 Siegertreppchen bei jeder Siegerehrung · 🎵 Hintergrundmusik (Knopf unten links, selbst erzeugt –
  keine Musikdateien) · 📱 als App installierbar (siehe unten) · 🏝️ kleine 3D-Insel auf der Startseite.

**Zur 3D-Grafik:** Die 3D-Ansicht nutzt eine eigene kleine 3D-Engine, die direkt im Browser rechnet
(keine Zusatz-Downloads). Sie zeichnet nur, was gerade im Bild ist, und läuft in Ruhephasen sparsamer.
Ruckelt es auf einem alten Handy, verringert sie automatisch die Auflösung; beim Party-Brett kannst du
zusätzlich auf 2D umschalten.

**Als App aufs Handy:** Seite im Browser öffnen → iPhone (Safari): Teilen-Knopf → „Zum Home-Bildschirm“ ·
Android (Chrome): ⋮-Menü → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“. Dann startet PARTY-HUB
im Vollbild mit eigenem Symbol.

**So laufen die Party-Spiele lokal (ein Gerät):** Wo etwas geheim ist (Schätzung, Stimme, Spion-Karte,
Zeichenbegriff), erscheint „📱 Gib das Gerät an …“ – die anderen schauen kurz weg. Bei Wahr oder Falsch
antworten alle gleichzeitig mit ihren Tasten (links = wahr, rechts = falsch).
**Online** sieht jeder seine geheimen Infos nur auf seinem eigenen Gerät. Für Spion und Montagsmaler
am besten nebenbei im Sprach-Chat (z. B. Discord) sein.

**KI-Fragen:** Bei jedem Quiz kannst du ein **Thema** (z. B. „Fußball“, „Harry Potter“, „Geografie“)
und eine **Schwierigkeit** eintragen – die KI erstellt beim Start passende neue Fragen.
Bei „Wer ist schlauer?“ und „Heiße Kartoffel“ tippt oder spricht (🎤) man die Antwort,
und die KI bewertet sie. Der Gastgeber kann jede Bewertung mit einem Klick überstimmen.
Ist die KI mal nicht erreichbar, nimmt das Spiel automatisch den eingebauten Fragenpool.

---

## 0. UPDATE einspielen (wenn die Seite schon online ist)

### ⭐ Am einfachsten: das kleine Update-Paket (Version 15)
Wenn bei dir **Version 13 schon online** war, musst du nur **15 Dateien** hochladen statt über 100:
1. `partyspiele-UPDATE-v15.zip` entpacken → Ordner `UPDATE-v15` öffnen.
2. Auf GitHub in dein Repo → **Add file → Upload files**.
3. **Alles aus dem Ordner `UPDATE-v15` markieren** (Strg + A: die Ordner `api`, `css`, `data`, `js` und die Dateien
   `index.html`, `version.json`, `ANLEITUNG.md`) und ins GitHub-Fenster ziehen → **Commit changes**.
   Das dauert normalerweise unter einer Minute. Die Ordner landen automatisch an der richtigen Stelle.
4. Nach ca. 1 Minute hat Vercel neu veröffentlicht → Seite mit **Strg + F5** laden.
   Fehlt doch noch etwas, zeigt die Seite selbst an, welche Datei (Selbst-Check).

### 🐢 GitHub hängt bei „Processing your files“?
Das passiert, wenn man sehr viele Dateien auf einmal hochlädt – GitHub verarbeitet sie dann manchmal endlos.
- **Nicht länger als 3 Minuten warten.** Tab schließen, Repo neu öffnen. Es wurde dann **nichts** geändert
  (GitHub speichert entweder alles oder nichts) – du kannst gefahrlos neu anfangen.
- **In kleinen Portionen hochladen** (höchstens ca. 30 Dateien pro „Commit changes“). Trick: Auf GitHub erst in
  den passenden Ordner klicken (z. B. `js`), **dann** „Add file → Upload files“ – dann landen die Dateien in
  diesem Ordner. So z. B.: ① in `js` den Ordner `arcade` hochladen, ② in `js` alle übrigen Ordner und Dateien,
  ③ im Hauptordner `api`, `css`, `data`, `icons` und die einzelnen Dateien.
- Bei hartnäckigem Hängen: anderer Browser (Chrome statt Edge) oder vorher **Strg + Shift + Entf** (Cache leeren).

### Komplettes Hochladen (nur bei einem neuen Repo oder wenn du unsicher bist, was online ist)

> GitHub nimmt im Browser **höchstens 100 Dateien pro Hochladen**. Das Spiel hat über 100 Dateien.
> Deshalb **zwei Durchgänge**, jeweils mit eigenem „Commit changes“.

1. ZIP entpacken und den Ordner `partyspiele` öffnen.
2. **Microsoft Edge** öffnen → github.com → dein Repo `partyspiele` → **Add file → Upload files**.
3. **Durchgang 1:** nur den Ordner **`js`** ins GitHub-Fenster ziehen → warten, bis alle Dateien aufgelistet
   sind → unten **Commit changes**.
   **Durchgang 2:** wieder **Add file → Upload files** → jetzt **alles andere** hineinziehen: die Ordner `api`, `css`,
   `data`, `icons` und die Dateien `index.html`, `version.json`, `manifest.json`, `vercel.json`, `ANLEITUNG.md`,
   `database.rules.json` → **Commit changes**.
   (GitHub ersetzt gleichnamige Dateien automatisch und fügt neue hinzu.)
4. Nach dem zweiten Commit veröffentlicht Vercel nach ca. 1 Minute automatisch neu.
5. **Sehr empfohlen:** zusätzlich einen kostenlosen **Groq-Schlüssel** eintragen (Schritt 3.4 + 4 unten,
   Key `GROQ_API_KEY`) und danach **Redeploy** machen. Dann springt Groq ein, wenn das Gemini-Tageslimit
   aufgebraucht ist.
6. Prüfen: `https://DEINE-ADRESSE.vercel.app/api/ai?test=1` öffnen (siehe Abschnitt 2 „KI-Testseite“).
7. Im Browser einmal **Strg + F5** drücken, damit die neuen Dateien geladen werden
   (am Handy: Seite neu laden; als App installiert: App schließen und neu öffnen).

**Kontrolle:** Öffne auf GitHub den Ordner `js/board` – dort müssen `maps.js` und `mappick.js` liegen. Fehlt danach
trotzdem etwas, zeigt dir die Webseite selbst an, welche Datei es ist.

**Neu in Version 14** sind die Dateien `js/quiz/wortbombe.js`, `js/quiz/wortbombe-core.js`,
`js/online/quiz/wortbombe.js` (Durchgang 1, Ordner `js`) und das Wörterbuch `data/woerter.txt` (Durchgang 2, Ordner `data`).
Geändert wurde auch `api/ai.js` (KI-Prüfung) – also im Durchgang 2 den Ordner `api` unbedingt mit hochladen.

**⚠️ Wichtig bei einem NEUEN Vercel-Projekt (KI-Probleme!):** Die Schlüssel werden **nicht** aus dem alten Projekt
übernommen. Vercel → neues Projekt → **Settings → Environment Variables** → `GEMINI_API_KEY` (und gern
`GROQ_API_KEY`) neu eintragen → danach **Deployments → ⋯ → Redeploy**. Ohne Redeploy sieht die Seite den Schlüssel nicht.

**So testest du Version 14**
1. `https://DEINE-ADRESSE.vercel.app/api/ai?test=1` öffnen → oben muss „✅ Die KI funktioniert“ stehen.
   Sonst steht dort genau, was fehlt (z. B. „Kein KI-Schlüssel gefunden“ → Schlüssel eintragen + Redeploy).
2. Lokal oder online → 🎉 Party → **💣 Wortbombe** mit 2–3 Spielern. Wort mit der Silbe tippen + Enter.
   Online: Beim anderen Gerät erscheint jeder Buchstabe live über dem Spieler.
3. Arcade → 🏎️ Kart-Rennen: gegen eine Leitplanke fahren (abprallen), in der Kurve mit 🌊 zu weit
   rausfahren („Platsch!“, kurz warten, zurück auf die Strecke).
4. Online-Lobby mit zwei Geräten: Der Gastgeber klickt Reiter und Spiele an – der Gast sieht dasselbe,
   kann aber nichts anklicken.

**Neu in Version 13** ist die Datei `js/online/predict.js` (sie muss danach im Ordner `js/online` auf GitHub liegen).
Geändert wurden u. a. `js/online/net-arcade.js`, `js/online/online.js`, `js/online/smooth.js`, `js/gfx/mini3d.js`,
`js/gfx/sprites.js` und mehrere Minispiele in `js/arcade/` – deshalb wie immer den **ganzen** `js`-Ordner hochladen.

**So testest du Version 13**
1. Seite öffnen, **Strg + F5**. Unten im Selbst-Check / in `version.json` muss `"version": "13"` stehen.
2. **Online mit zwei Geräten** (oder zwei Browsern, z. B. Edge + Chrome) → Lobby → Arcade → 🏎️ **Kart-Rennen**:
   Auf dem Gerät des **Gastes** Gas geben und lenken – das eigene Kart muss **sofort** reagieren, nicht erst
   kurz danach. Die anderen Karts fahren flüssig.
3. Online → 🏗️ **Turmbau** mit allen Spielern bis zum Schluss spielen – auch mit hohen Türmen kein Ruckeln.
4. Während eines Minispiels auf 😀 tippen und ein Emoji schicken – es erscheint bei allen, ohne dass das Spiel hakt.
5. Online → ⚡ **Schnellster Finger** – die Messung ist weiterhin fair (jedes Gerät misst selbst).

Neu seit Version 11 sind u. a. `js/board/maps.js`, `js/board/mappick.js` und fünf
Minispiele in `js/arcade/` (`bomben.js`, `huehner.js`, `wolken.js`, `fallschirm.js`, `huetchen.js`).
Die alte Datei `js/board/map.js` wird nicht mehr gebraucht (kann im Repo bleiben oder gelöscht werden).

**So testest du die Neuerungen aus Version 11**
0. Party-Brett → Karte **🌋 Vulkaninsel** wählen → an der ersten 🪧 Weggabelung den **Lavapfad** nehmen;
   in Runde 3 bricht der Vulkan aus. Arcade → Filter „🆕 Neu“ zeigt die 5 neuen Minispiele.
1. Party-Brett mit 2–3 Spielern → nach „Los geht's“ wählt jeder einen Charakter → im Zug zwei Würfel-Knöpfe.
   Der Würfelblock zeigt die gewürfelte Zahl groß an, dieselbe Zahl steht über der Figur.
2. Arcade → 🏎️ Kart-Rennen: kurvige Strecke, gelbe Turbo-Pfeile, „⟲ falsch!“ wenn man verkehrt herum fährt.
3. Online mit zwei Geräten → Arcade → ⚡ Schnellster Finger: Unter dem Namen steht nach jeder Runde die
   gemessene Reaktionszeit in ms – auf jedem Gerät selbst gemessen.

---

## 1. Veröffentlichen – Schritt für Schritt (einmalig, ca. 20 Minuten)

### Schritt 1: Firebase-Regeln (für den Online-Modus)
1. https://console.firebase.google.com → Projekt **duemmer-game** öffnen.
2. Unten links muss **Spark** stehen (= kostenlos). ⚠️ Nie auf „Upgrade“ / „Blaze“ klicken.
3. **Build → Realtime Database → Regeln** → alles löschen → Inhalt von `database.rules.json`
   einfügen → **Veröffentlichen**. (Dein altes Spiel unter `rooms/` läuft damit weiter.)
4. Die Firebase-Daten stehen schon in `js/config.js`. Dieser apiKey darf öffentlich sein.

### Schritt 2: Code auf GitHub
1. https://github.com → **New repository** → Name z. B. `partyspiele` → **Private** geht auch → Create.
2. **„uploading an existing file“** anklicken → den **Inhalt** des Ordners `partyspiele`
   hineinziehen (also `index.html`, `api`, `js`, `css`, `data` … – nicht den Ordner selbst) → **Commit changes**.
3. Kontrolle: Auf GitHub muss `index.html` direkt auf der ersten Seite stehen und es muss
   einen Ordner `api` mit `ai.js` geben.

### Schritt 3: KI-Schlüssel holen (kostenlos)
1. https://aistudio.google.com → mit Google-Konto anmelden → **Get API key** → **Create API key**.
2. Den Schlüssel (beginnt meist mit `AIza…`) kopieren. **Nirgendwo in den Code schreiben!**
3. ⚠️ **Kein Abrechnungskonto / keine Karte hinterlegen** („Set up billing“ ignorieren).
   Ohne Abrechnung bleibt es kostenlos – wird das Tageslimit erreicht, kommt einfach eine
   Fehlermeldung und das Spiel nimmt den Fragenpool. Es kann nichts kosten.
4. *(Optional, als Ersatz-KI)* https://console.groq.com → **API Keys** → **Create API Key** → kopieren.
   Ebenfalls kostenlos, ebenfalls keine Karte hinterlegen.

### Schritt 4: Auf Vercel veröffentlichen
1. https://vercel.com → mit GitHub anmelden → Plan **Hobby** (kostenlos).
2. **Add New… → Project** → dein Repo **Import**.
3. Framework Preset: **Other**. Nichts weiter ändern.
4. Den Bereich **Environment Variables** aufklappen und eintragen:

   | Key (Name) | Value (Wert) |
   |---|---|
   | `GEMINI_API_KEY` | dein Schlüssel aus Google AI Studio |
   | `GROQ_API_KEY` | *(optional)* dein Groq-Schlüssel |

5. **Deploy** → nach ca. 1 Minute bekommst du deine Adresse, z. B. `https://partyspiele-xyz.vercel.app`.

> Schlüssel vergessen oder später geändert? Vercel → dein Projekt → **Settings → Environment
> Variables** → eintragen → dann **Deployments** → beim obersten auf **⋯ → Redeploy**.
> Erst nach dem Redeploy kennt die Seite den neuen Schlüssel.

### Schritt 5: Prüfen, ob alles läuft
1. Deine Vercel-Adresse öffnen → **🧠 Quiz** → ein Spiel auswählen.
2. Über den Einstellungen steht:
   - **🤖 KI bereit (Gemini)** → alles richtig ✅
   - **⚠️ KI nicht eingerichtet** → Schlüssel fehlt oder kein Redeploy gemacht (siehe Kasten oben)
3. Thema eintragen (z. B. „Fußball“) → Start → kurz „🤖 …“ Ladeanzeige → Fragen zum Thema.
4. Zusätzlich direkt prüfen: `https://DEINE-ADRESSE.vercel.app/api/ai` aufrufen →
   es muss `{"ready":true,"gemini":true,…}` erscheinen.

Danach gilt: Jede Änderung, die du auf GitHub hochlädst, veröffentlicht Vercel automatisch neu.

**Lokal am PC testen:** VS Code + „Live Server“ (Doppelklick auf index.html geht nicht).
Dort gibt es **keine KI** (die läuft nur auf Vercel) – die Spiele nehmen dann den Fragenpool.

---

## 2. Die KI im Spiel

**Einstellungen bei jedem Quiz**
| Einstellung | Bedeutung |
|---|---|
| Fragen von | **🤖 KI** (neue Fragen) oder **📚 Fragenpool** (eingebaut, ohne Internet-KI) |
| Thema | beliebig, z. B. „90er Musik“, „Tiere“, „Mathe Klasse 10“ |
| Schwierigkeit | leicht / mittel / schwer |
| Antworten (Schlauer, Kartoffel) | **⌨️/🎤 eintippen oder sprechen, KI bewertet** oder **🗣️ mündlich, Gastgeber bewertet** |
| Eigene Fragen | Wenn du hier etwas einträgst, werden **deine** Fragen benutzt (Format: `Frage | Antwort`) |

**Warum kamen vorher immer Allgemeinwissen-Fragen?** Google hat die kostenlose Stufe gekürzt: Die großen
„Flash“-Modelle erlauben nur noch ca. 20 Anfragen pro Tag, die „Flash-Lite“-Modelle ca. 500. Die alte Version
hat das große Modell benutzt und es lange „nachdenken“ lassen – nach wenigen Spielen war das Limit weg oder
die Antwort kam zu spät, und das Spiel nahm still den Fragenpool. Jetzt:
- Es werden zuerst die **Lite-Modelle** benutzt, „Nachdenken“ ist aus → schnell, viel mehr Anfragen pro Tag.
- Große Fragenpakete werden aufgeteilt und gleichzeitig angefragt.
- Thema und Schwierigkeit werden der KI viel strenger vorgegeben (mit Beispielen pro Stufe).
- Gegen Wiederholungen: Schon gestellte Fragen zum gleichen Thema werden mitgeschickt („nicht wiederholen“),
  dazu zufällige Schwerpunkte pro Anfrage.
- **Fehler werden angezeigt:** In den Quiz-Einstellungen steht unter „🤖 KI bereit“, ob die letzte Anfrage
  geklappt hat und falls nicht, warum (z. B. „Tageslimit erreicht“).
- Tippfehler erkennt das Spiel jetzt selbst – die KI wird beim Bewerten seltener gebraucht (spart Kontingent).

**KI-Testseite:** `https://DEINE-ADRESSE.vercel.app/api/ai?test=1` – prüft jeden eingetragenen Schlüssel mit
einer echten Mini-Anfrage und erklärt das Ergebnis auf Deutsch (✅/❌ pro Anbieter, mit Lösungsvorschlag).
Für Technik-Fans: `?test=1&json=1` zeigt dasselbe als JSON. Typische Meldungen:
- `"ok":true` + Modellname + Beispielfrage → alles funktioniert ✅
- `"ok":false` + `"fehler"` → dort steht der Grund. Häufig: `429` / „Limit“ = Kontingent für heute leer
  (setzt sich um ca. 9 Uhr deutscher Zeit zurück) → Groq-Schlüssel als Ersatz eintragen.
  `API key not valid` = Schlüssel falsch kopiert → in Vercel neu eintragen + Redeploy.

**Bewertung von Antworten**
- Exakt gleiche Antworten erkennt das Spiel selbst (sofort, ohne KI). „goethe“ = „Goethe“.
- Sonst fragt es die KI, ob die Antwort sinngemäß stimmt (Tippfehler, Nachname reicht usw.).
  Grund steht klein daneben, z. B. „(Nachname reicht)“.
- **Überstimmen:** Der Gastgeber (lokal: jeder) hat einen Knopf **👍 doch richtig / 👎 doch falsch**.
- 🎤 **Sprechen** funktioniert in Chrome, Edge und Safari (nicht in Firefox). Beim ersten Mal fragt
  der Browser nach dem Mikrofon → „Zulassen“. Danach einfach sprechen, der Text wird abgeschickt.
- ⚠️ bedeutet: KI nicht erreichbar, eine einfache Regel hat entschieden → ggf. überstimmen.

**Gut zu wissen**
- Das Erstellen von Fragen dauert ca. 3–15 Sekunden. Online sehen alle solange „⏳ …“.
- Die KI kann sich wie jedes KI-Modell mal irren. Deshalb gibt es den Überstimmen-Knopf.
- Bereits benutzte KI-Fragen merkt sich dein Browser und schickt sie beim nächsten Mal als
  „bitte nicht wiederholen“ mit.

---

## 3. Online spielen – so geht's

1. Du: Menü → **🌐 Online spielen** → Name + Figur → **Lobby erstellen**. Du bist **Gastgeber 👑**.
2. Freunde: deine Adresse öffnen → Online → Code eingeben → Beitreten.
   Oder **🔗 Einladungslink kopieren** und schicken – dann ist der Code schon eingetragen.
3. Du wählst **Quiz / Arcade / Party-Brett**, das Spiel und die Einstellungen → Start.
4. Alle sehen das Spiel auf ihrem eigenen Bildschirm und spielen dort mit.

**Wichtig für den Gastgeber**
- Dein Browser „rechnet“ das Spiel und fragt die KI. **Lass das Fenster offen und im Vordergrund**
  (nicht minimieren, nicht in einen anderen Tab wechseln). Sonst friert das Spiel bei allen ein.
- **Nur zur Info (du musst nichts ändern):** Die Online-Daten laufen über deine Firebase-Datenbank. Liegt
  sie in den USA (Standard „us-central1“), dauert jede Übertragung aus Deutschland etwas länger. Falls du
  irgendwann ein neues Firebase-Projekt anlegst, wähle als Standort **„europe-west1 (Belgien)“**. Bei
  Reaktions- und Timing-Spielen gleicht das Spiel die Verzögerung inzwischen selbst aus.
- Lädst du die Seite neu, bist du automatisch wieder drin. Im Party-Brett erscheint
  dann **▶ Fortsetzen**.
- Im KI-Modus tippt/spricht bei „Wer ist schlauer?“ und „Heiße Kartoffel“ der, der dran ist,
  auf seinem Gerät. Im mündlichen Modus bewertest du (Sprach-Chat).
  Willst du nur moderieren: Häkchen **„Ich moderiere nur“** in der Lobby → du siehst Lösungen immer.

**Steuerung**
| Spiel | Tasten |
|---|---|
| Action-Spiele | WASD oder Pfeiltasten, Aktion = Leertaste oder Enter. Handy: Kreuz links, Knopf rechts |
| Party-Brett | Wer dran ist: Leertaste/Enter = würfeln, sonst Knöpfe anklicken |
| Millionär | Tasten 1–4 = A–D |
| Silbensalat | Tasten 1–9 = Silben, Rücktaste = zurück, Enter = abschicken |
| Schlauer / Kartoffel (KI) | Antwort tippen + Enter, oder 🎤 drücken und sprechen |
| Schlauer / Kartoffel (mündlich) | Gastgeber: Enter = aufdecken/richtig, 1 = richtig, 2 = falsch · Kartoffel: Leertaste = Joker |

**Die Charakter-Würfel** (Zahl = Felder · 🪙+5 = fünf Münzen statt laufen · 0 = stehen bleiben)

| Charakter | Seiten | Im Schnitt | Wofür gut? |
|---|---|---|---|
| 🎲 Normaler Würfel (alle) | 1–10 | 5,5 Felder | immer verfügbar |
| 🦉 Eule – gleichmäßig | 4 4 5 5 6 6 | 5 Felder | sicher planen |
| 🐇 Hase – alles oder nichts | 1 1 1 9 10 11 | 5,5 Felder | aufholen mit Glück |
| 🐻 Bär – Münzsammler | 🪙+5 🪙+5 🪙+5 8 8 8 | 4 Felder + 2,5 🪙 | Münzen für Sterne/Items |
| 🦁 Löwe – mutig | 🪙−3 6 6 6 7 7 | 5,3 Felder − 0,5 🪙 | meist weit, kleines Risiko |
| 🐷 Schwein – sparsam | 🪙+3 2 4 6 8 9 | 4,8 Felder + 0,5 🪙 | vielseitig |
| 🐙 Krake – Chaos | 0 0 3 7 10 12 | 5,3 Felder | großes Risiko |
| 🦊 Fuchs – präzise | 🪙+3 3 4 5 6 7 | 4,2 Felder + 0,5 🪙 | Stern in 3–7 Feldern Entfernung |
| 🐸 Frosch – Springer | 2 2 2 8 8 8 | 5 Felder | genau 2 oder 8 Felder |

Gewertet mit „1 Münze ≈ ½ Feld“ liegen alle zwischen 4,5 und 5,5 – keiner ist klar besser, jeder hat
seine Situationen. Mit Doppel-/Dreifachwürfel (Laden) würfelt man immer mit normalen Würfeln.

---

## 4. Test-Checkliste nach dem Veröffentlichen

| Test | Erwartung |
|---|---|
| `/api/ai` aufrufen | `{"ready":true,…}` |
| Quiz → Millionär, Thema „Fußball“ | Ladeanzeige, dann Fußball-Fragen |
| Wer ist schlauer? (KI-Modus) | Antwort tippen → grünes/rotes Banner mit 🤖 und Grund; „doch richtig“ dreht es um |
| 🎤 am Handy (Chrome/Safari) | Mikrofon erlauben, sprechen → Text erscheint und wird bewertet |
| Online: 2. Fenster tritt mit Code bei | Spieler erscheint sofort; wer dran ist, sieht das Antwortfeld, die anderen „⏳ … antwortet“ |
| Arcade → Ping-Pong online | Jeder bewegt seinen Schläger mit W/S oder ↑/↓ |
| Party-Brett online | Würfeln auf dem eigenen Gerät; nach jeder Runde ein Minispiel |
| Party-Brett: Stern kaufen | Stern saust in die Figur, „+1 ⭐“, neuer Stern fliegt im Bogen (Kamera fliegt mit) |
| Party-Brett nach einem Minispiel | Banner „RUNDE 2“ fliegt durchs Bild |
| Party-Brett: Charakter-Würfel | Würfelblock zeigt z. B. „🪙 +5“ (Bär) oder „0 – bleibt stehen“ (Krake) |
| Online: Schnellster Finger | Gast und Gastgeber haben gleiche Chancen; Reaktionszeit in ms wird angezeigt |
| Party-Brett, Vulkaninsel | 🪧 Weggabelung fragt nach dem Weg; Runde 3: „AUSBRUCH!“, drei Felder glühen rot |
| Party-Brett, Dschungel | Tempelpfad kostet 5 Münzen (mit zu wenig Münzen ausgegraut) |

Tipp zum Alleine-Testen: Mehrere Fenster im selben Browser – jedes Fenster ist ein eigener Spieler.

---

## 5. Kosten & Sicherheit – was du wissen solltest

- **Firebase Spark:** kostenlos, keine Karte. Grenze u. a. 100 gleichzeitige Verbindungen.
  Wird ein Limit erreicht, stoppt es nur – es kostet nichts. Verbrauch: Realtime Database → Usage.
  Weniger Datenverbrauch: in `js/config.js` `NET_RATE` z. B. auf 15 setzen.
  Seit Version 13 bekommt jeder Mitspieler nur noch den Spielstand – nicht mehr zusätzlich alle Tastendrücke der
  anderen. Das spart Datenvolumen (kostenlos sind 10 GB Download pro Monat; ein Minispiel mit 4 Leuten braucht
  grob 5–10 MB). In der Datenbank entstehen pro Lobby zwei kleine Zusatz-Einträge (`…LV`, `…EM`, wenige KB) –
  das ist unbedenklich (1 GB Speicher frei).
- **Vercel Hobby:** kostenlos, aber nur für private / nicht-kommerzielle Projekte
  (keine Werbung, kein Geld verlangen). Die KI-Funktion ist darin enthalten.
- **Google Gemini (kostenlose Stufe):** kostet nichts, solange **kein Abrechnungskonto** verknüpft ist.
  Es gibt Tageslimits (Flash-Lite ca. 500 Anfragen/Tag, große Flash-Modelle ca. 20 – Google ändert das
  manchmal). Ein Quiz-Start braucht 1–3 Anfragen, jede KI-Bewertung einer Antwort 1. Hinweis: In der kostenlosen Stufe darf
  Google die Anfragen (also Thema + Fragen/Antworten) zur Verbesserung nutzen.
  Gebt deshalb **keine persönlichen Daten** als Thema oder Antwort ein.
- **Groq (optional):** ebenfalls kostenlos ohne Karte, mit Limits.
- **Schlüssel geheim halten:** Der KI-Schlüssel steht nur bei Vercel (Environment Variables),
  nie im Code auf GitHub. Falls er doch mal irgendwo öffentlich landet: in AI Studio löschen,
  neuen erstellen, bei Vercel eintragen, Redeploy.
- **Missbrauchsschutz:** Die KI-Funktion antwortet nur deiner eigenen Seite und höchstens
  40 Anfragen pro Minute und Gerät. Selbst wenn jemand sie zuspammt: ohne Abrechnung → keine Kosten.
- **Alte Lobbys** bleiben in der Datenbank liegen (winzig). Ab und zu in der Firebase-Konsole
  den Ordner `parties2` löschen, wenn gerade niemand spielt.

---

## 6. Ordner & Dateien

```
partyspiele/
├── index.html · ANLEITUNG.md · database.rules.json · manifest.json (App-Installation)
├── icons/                      App-Symbole
├── vercel.json                 Einstellung für die KI-Funktion (Zeitlimit)
├── api/
│   └── ai.js                   ⭐ KI-Serverfunktion (läuft bei Vercel, kennt den Schlüssel)
├── css/style.css               Design (Farben ganz oben)
├── data/                       Fragenpools (Ersatz, wenn die KI nicht kann): millionaer, wissen, silben,
│                               schaetzen, wahrfalsch, eher, begriffe (.json)
└── js/
    ├── config.js               ⭐ Name, Tasten, Punkte, Firebase-Daten
    ├── gfx/mini3d.js           eigene 3D-Engine (für Brett und 3D-Minispiele), hero3d.js = 3D-Startseite,
    │                           sprites.js = Zwischenspeicher für Emojis/Schrift (macht alles flüssiger)
    ├── music.js                Hintergrundmusik
    ├── app.js                  Menü + lokale Modi
    ├── ai.js                   spricht mit /api/ai, Antwort-Bewertung
    ├── speech.js               Spracheingabe 🎤
    ├── state.js · forms.js     Spieler/Teams/Wertung, Einstellungs-Formulare
    ├── input.js · ui.js · sound.js
    ├── arcade/                 34 Minispiele (lokal UND online), engine.js = 2D-Helfer, stage3d.js = 3D-Helfer,
    │                           quality.js = passt die Auflösung an langsame Geräte an
    ├── board/                  Party-Brett (Logik, Anzeige 2D + view3d.js in 3D, dice.js = Würfelblock,
    │                           chars.js = Charaktere und ihre Würfel, maps.js = die 3 Karten mit Abzweigungen,
    │                           mappick.js = Karten-Auswahl)
    ├── quiz/                   Quiz- & Party-Spiele lokal, helpers.js (Fragen holen: eigene → KI → Pool),
    │                           draw.js (Zeichenfläche für Montagsmaler)
    └── online/                 Lobby, Raum, Firebase, Arcade/Brett/Quiz übers Internet,
                                smooth.js = weiche Bewegungen bei den Gästen,
                                predict.js = eigene Figur sofort bewegen (Vorhersage)
                                (Wortbombe: js/quiz/wortbombe*.js + js/online/quiz/wortbombe.js, Wörterbuch data/woerter.txt)
```

**Neues Action-Minispiel:** `js/arcade/sprint.js` kopieren (kürzestes Beispiel, kommentiert),
anpassen, in `js/arcade/index.js` eintragen → läuft lokal, online und auf dem Party-Brett.
Schöne Beispiele mit den neuen Zeichen-Helfern (`token`, `hud`, `glow`, `banner`): `snake.js`, `ballon.js`.
Bewegt sich jeder Spieler frei über das Feld (Figuren in `s.me`), zusätzlich `predict: true` eintragen – dann
reagiert online die eigene Figur sofort (Beispiel: `kart.js`; liegen die Figuren woanders, z. B. `s.run`, dazu `self: 'run'`).

**Fragenpool erweitern:** `data/wissen.json`, `data/millionaer.json`, `data/silben.json` – einfach
weitere Einträge im gleichen Format dazuschreiben (auf Kommas achten).
