# StowMate – Stow it. Find it.

Beim Einräumen des Proviants notieren, was wo verstaut ist, und es später sofort wiederfinden.
Web-App fürs Handy, funktioniert nach dem ersten Laden komplett offline. Kein Server, kein Konto, kein Tracking.

**Live:** https://stowmate.github.io/

---

## Auf dem Handy ausprobieren

Eine Web-App mit Offline-Funktion (Service Worker) läuft nur über **HTTPS**. Dazu muss der Ordner einmal
auf einen statischen Hoster. Beide Wege unten sind kostenlos. Die App funktioniert dort auch in einem
Unterverzeichnis, weil alle Pfade relativ sind.

**Hochladen müssen nur diese Dateien:** `index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll`
sowie die Ordner `css/`, `js/` und `icons/`. Die Ordner `tools/`, `.claude/` und diese README stören
nicht, gebraucht werden sie aber nicht.

### Weg A: GitHub Pages

1. Auf github.com ein neues Repository anlegen, z. B. `stowmate`, Sichtbarkeit **Public**.
   Bei kostenlosen Konten gibt es Pages nur für öffentliche Repositories. Öffentlich ist dabei nur der
   Programmcode. Deine Törn-Daten bleiben immer auf dem Handy.
2. Im Repository auf **Add file → Upload files** gehen, die oben genannten Dateien und Ordner
   hineinziehen und **Commit changes** wählen.
3. Unter **Settings → Pages** bei „Source“ **Deploy from a branch** wählen, Branch `main` und
   Ordner `/ (root)` einstellen, dann **Save**.
4. Nach 1–2 Minuten ist die App erreichbar unter `https://<dein-name>.github.io/stowmate/`.

So läuft auch die offizielle Adresse: Das Repository `stowmate.github.io` gehört der kostenlosen
GitHub-Organisation `stowmate`. Ein Repository mit genau diesem Namen veröffentlicht GitHub direkt unter
`https://stowmate.github.io/`, ohne Unterverzeichnis. Eine eigene Domain (`CNAME`) ist nicht eingetragen.

### Weg B: Cloudflare Pages (Direct Upload, ohne Git)

1. Bei Cloudflare anmelden und **Workers & Pages → Create → Pages → Upload assets** wählen.
   Die Menünamen ändern sich bei Cloudflare gelegentlich.
2. Einen Projektnamen vergeben und den Ordner (oder ein ZIP davon) hochladen.
3. Die App ist erreichbar unter `https://<projektname>.pages.dev`.

### Auf dem Handy installieren

- **iPhone (Safari):** Adresse öffnen, auf das Teilen-Symbol tippen, dann **„Zum Home-Bildschirm“**.
  **Wichtig:** Safari löscht die Daten normaler Webseiten, wenn sie 7 Tage nicht benutzt wurden.
  Für Apps auf dem Home-Bildschirm gilt das nicht. Deshalb StowMate auf dem iPhone immer installieren.
- **Android (Chrome):** Adresse öffnen, dann im Menü ⋮ **„App installieren“** bzw.
  **„Zum Startbildschirm hinzufügen“**.
- Die App einmal mit Netz öffnen und warten, bis **„StowMate funktioniert jetzt auch offline.“**
  erscheint. Danach geht alles auch im Flugmodus.

### Bitte auf dem echten Handy prüfen

Folgendes ließ sich am Rechner nur nachstellen, nicht echt testen:

- [ ] Plan mit zwei Fingern zoomen; einen Punkt lange drücken und verschieben
- [ ] Plan und Stauplatz-Foto direkt mit der Kamera aufnehmen (auch Hochformat und Drehung)
- [ ] Törn exportieren → **Teilen** → WhatsApp; auf dem zweiten Handy die Datei speichern →
      „Törn importieren“
- [ ] Suchfeld unten: Ist es bei offener Tastatur sichtbar (besonders iPhone)?
- [ ] Druckansicht → Drucken. Auf dem iPhone über das Druckmenü auch „Als PDF sichern“ möglich
- [ ] Flugmodus: App starten, suchen, Sachen hinzufügen

---

## Kurzanleitung

1. **Neuer Törn**: den Bootsnamen eingeben.
2. **Plan hinzufügen**: ein Foto des Grundrisses (z. B. aus dem Bootshandbuch) oder den gezeichneten
   Beispielplan (Deck + Unterdeck). Weitere Ebenen gibt es über das Ebenen-Symbol neben den Reitern.
3. **Auf den Plan tippen**: Das setzt einen nummerierten Stauplatz. Namen wählen oder eintippen.
4. Im Stauplatz **Kacheln antippen** (nach Kategorien) oder Eigenes eingeben. Das Fenster bleibt
   offen, so kommen mehrere Sachen nacheinander hinein.
5. **Suchen** (unten): Treffer erscheinen beim Tippen, der Platz blinkt, die richtige Ebene wird gezeigt.
6. **„Leer“** antippen: Die Sache landet auf der **Einkaufsliste** (Einkaufswagen unten rechts).
   Die Liste lässt sich als Text teilen.
7. **Sicherheitsausrüstung**: Feuerlöscher, Rettungswesten, Rettungsinsel usw. über die Kacheln
   **🛟 Sicherheit** eintragen oder bei einer eigenen Sache auf **🛟** tippen. Der rote 🛟-Knopf oben
   zeigt die Liste, ein Tipp lässt den Platz auf dem Plan blinken. Auf dem Plan haben diese Plätze
   einen roten Ring, und die Druckansicht beginnt mit einer Seite „Sicherheitsausrüstung – wo ist was?“.
8. **Menü ⋮**: Ebenen verwalten, Export/Teilen, Druckansicht, Umbenennen, Löschen.

Weitere Gesten und Funktionen:

- Punkte verschieben: Punkt **lange drücken und ziehen** oder im Stauplatz **Verschieben** tippen.
  Mit „Verschieben“ geht es auch auf eine andere Ebene: vorher den Reiter wechseln.
- Zoomen: zwei Finger oder die Knöpfe **+ / −**. **[ ]** zeigt den ganzen Plan, das **Etikett**
  blendet die Namen ein und aus.
- Android-Zurück-Taste: Sie schließt offene Fenster zuerst.

---

## Daten und Datenschutz

- Alles liegt in **IndexedDB** auf dem Gerät. Es gibt keinen Server und keine Konten.
- Die App lädt nichts von fremden Servern: keine CDNs, keine Webfonts, keine Analyse. Eine
  Content-Security-Policy in `index.html` erzwingt das zusätzlich.
- Bilder werden vor dem Speichern verkleinert: Pläne auf höchstens 2000 px, Stauplatz-Fotos auf
  1000 px (JPEG).
- **Backup und Weitergabe** laufen über **Export**: eine einzige Datei mit allen Bildern.
  - Beim Teilen heißt sie `….stowmate.json`. Kann der Browser JSON nicht teilen (Chrome auf Android),
    heißt sie `….stowmate.txt`. Der Inhalt ist derselbe, der Import nimmt beides.
  - Gibt es den Törn auf dem Zielgerät schon, fragt StowMate nach: **Überschreiben**,
    **Als Kopie behalten** oder **Abbrechen**.
- Die Stauplatz-Nummern laufen über den ganzen Törn, damit „Platz 7“ auf dem Ausdruck eindeutig ist.

---

## Technik und warum so

| Entscheidung | Begründung |
|---|---|
| **Reines JavaScript, CSS, HTML – kein Framework, kein Build-Schritt** | Rund 170 KB inkl. Icons, startet sofort, null Abhängigkeiten, die veralten oder angreifbar werden. Hochladen und fertig, auch im Unterverzeichnis. |
| **ES-Module** | Laufen nativ in Safari (iOS) und Chrome (Android), daher ist kein Bundler nötig. |
| **IndexedDB mit eigener Mini-Schicht** (`js/db.js`, ca. 130 Zeilen) | Speichert auch Bilder zuverlässig. Eine Bibliothek wie `idb` würde kaum Code sparen. |
| **Eigene Gesten** (`js/planview.js`, Pointer Events) | Zoom, Verschieben und langes Drücken in ca. 400 Zeilen, ohne Hammer.js o. Ä. |
| **Hash-Routing** (`#/t/<id>`) | Funktioniert auf jedem statischen Hoster und in jedem Unterverzeichnis, ohne Server-Regeln. |
| **Service Worker „Cache zuerst“** | Nach dem ersten Besuch ist die App vollständig offline nutzbar. |
| **Export als JSON mit eingebetteten Bildern** | Eine Datei, ohne ZIP-Bibliothek, mit jedem Texteditor prüfbar. |
| **Systemschrift, eigene SVG-Icons, Emojis auf den Kacheln** | Keine Webfonts, keine Icon-Bibliothek. |

### Dateien

```
index.html             Einstieg (mit Content-Security-Policy)
manifest.webmanifest   PWA-Manifest (relative Pfade)
sw.js                  Service Worker (Offline-Cache)
css/app.css            Gestaltung inkl. Druck-Layout
js/app.js              Start: Sprache, Routen, Service Worker
js/i18n/de.js          ALLE Texte der Oberfläche + Proviant-Kacheln
js/i18n/index.js       t('schlüssel') – Textzugriff, Sprachwahl
js/db.js               IndexedDB
js/model.js            Datenmodell eines Törns
js/planview.js         Zoom-/verschiebbarer Plan mit Punkten
js/samples.js          Gezeichneter Beispielplan (SVG)
js/images.js           Bilder verkleinern
js/transfer.js         Export / Import / Teilen
js/search.js           Suche
js/views/*.js          Bildschirme (Start, Törn, Stauplatz, Ebenen, Einkaufsliste, Druck)
icons/                 App-Icons (erzeugt mit tools/make-icons.mjs)
tools/                 Nur für die Entwicklung (lokaler Server, Prüfskripte)
```

---

## Weiterentwickeln

Für lokale Tests braucht es nur Node.js, keine Pakete:

```
node tools/serve.mjs
```

Dann `http://localhost:8080/` öffnen. Das entspricht der Live-Adresse `https://stowmate.github.io/`.
Mit `BASE=/stowmate node tools/serve.mjs` liegt die App unter `http://localhost:8080/stowmate/`.
So lässt sich prüfen, dass sie auch im Unterverzeichnis läuft (alle Pfade sind relativ).

- **Nach jeder Änderung an App-Dateien** `node tools/bump-version.mjs` ausführen. Das setzt in
  `sw.js` die Zeile `const VERSION = '…'` auf Datum und Uhrzeit jetzt (deutsche Zeit). Sonst behalten
  installierte Handys die alte Version. Beim nächsten Start bietet die App dann „Neu laden“ an.
  Dieselbe Angabe steht auf der Startseite unten als „Version vom 15.12.2026, 10:27 Uhr“.
- `node tools/check-sw.mjs` prüft das Format von VERSION und ob jede Datei in der Offline-Liste
  von `sw.js` steht.
- `node tools/make-icons.mjs` erzeugt die Icons neu.
- **Englisch ergänzen:**
  1. `js/i18n/de.js` nach `js/i18n/en.js` kopieren und übersetzen, auch die Kacheln unter `catalog`.
  2. In `js/i18n/index.js` `import en from './en.js'` ergänzen und `const DICTS = { de, en }` setzen.
  3. `en.js` in `sw.js` eintragen.
  4. Danach fehlt nur noch ein Sprachschalter, zum Beispiel nach der Sprache des Handys. Die
     Sprache wird schon in `localStorage` unter `stowmate.lang` gespeichert.

## Bekannte Grenzen des Prototyps

- Kein automatischer Abgleich zwischen mehreren Handys (bewusst ohne Backend). Weitergabe per
  Export und Import.
- Mit vielen Fotos wird die Exportdatei einige MB groß. Sie lässt sich trotzdem per WhatsApp teilen.
- Ersetzt man das Bild einer Ebene, bleiben die Punkte an ihrer relativen Position. Bei einem
  anderen Bildausschnitt müssen sie neu gesetzt werden.
- Kein Dunkelmodus: Das helle Schema ist für Sonnenlicht an Deck optimiert.
