# 3DMOLL-App

## Allgemeine Regeln (aus 3DMOLL)

- Gesamte Regeln: `REGELN.md` im Repo `MagellBinell/3DMOLL`, am PC unter `~/Projekte/3dmoll/`. Alle Projekte und ihr Stand: `PROJEKTE.md` dort.
- Deutsch, per du, knapp und technisch. Ergebnis zuerst, Ungetestetes offen nennen.
- Lauffähiger Code ohne Platzhalter, Tests nach jedem Abschnitt.
- Eigener Branch, Pull Request mit: was geändert, was getestet, was live geht. Mergen nur bei grünen Prüfungen und wenn nichts Gelbes oder Rotes aus `REGELN.md` betroffen ist (Hosting-Einstellungen, Live-Datenbanken, Löschen, Zugangsdaten).
- Nie: Zugangsdaten anfassen oder committen, Sicherheitsfunktionen aufweichen.
- Sitzungsende: Stand, offene Punkte und nächsten Schritt in `docs/STATUS.md` nachtragen, dazu die Zeile in `PROJEKTE.md` im Repo `3DMOLL`.

## Was das Projekt ist

Daniels Kommandozentrale (PWA, nur HTML/JS, GitHub Pages) für alles, was in `MagellBinell/3DMOLL` steht: Lage,
Aufgaben, Projekte, Werkzeuge, Läufe, Geräte, Lager, dazu die Sender im Zweig `lage` (Shops, Termine, Zustand der Läufe).
Kein eigener Server, keine eigene Datenhaltung: 3DMOLL bleibt die einzige Wahrheit. Seit 2026-12-20 Daniels einzige
Startseite am Handy.

## Regeln für dieses Repo

- **Das Repo ist öffentlich** (GitHub Pages kostenlos nur so). Nie Projektdaten, Namen von Kunden, Schlüssel oder
  echte Inhalte aus 3DMOLL hier ablegen. Testdaten sind erfunden. Bilder aus `tests/vorschau.py` gehören nicht hierher.
- Der Schlüssel steht nur im `localStorage` des Geräts und geht nur an `api.github.com`. Keine weitere Adresse
  anfragen, keine Analyse, keine Fremdskripte, keine fremden Schriften (Chakra Petch liegt in `schrift/`).
- Alles, was aus GitHub kommt, über `textContent` ins DOM, nie über `innerHTML`. Zeichen sind feste SVGs aus `zeichen.js`.
- Änderungen an Projekten schreiben `PROJEKTE.md` und die Projektdatei zusammen; nur die betroffene Zeile ändern
  (`logik.js`, geprüft in `tests/logik.test.mjs`).
- Die App schreibt nie in den Zweig `lage`. Was ein Sender liefert, liest `lageLesen` streng: Unbekanntes fällt weg.
  Neues Feld oder neuer Sender: erst in `werkzeuge/lage.py` und `LAGE.md` in 3DMOLL, dann hier in `SENDER` (`logik.js`).
- Keine Zahl ohne Zeitpunkt. Alte Sender werden grau und sagen ihr Alter, fehlende bekommen einen ruhigen Satz, nie Rot.
  Rot ist nur eine echte Störung (ein Lauf ist fehlgeschlagen).
- „Jetzt dran“ folgt der festen Leiter in `jetztLeiter` (`logik.js`). Nichts raten, keine neuen Stufen ohne Daniels Wort.
- Was heute geht, darf nicht schlechter werden: Abhaken mit einem Tipp samt „Rückgängig“, „+“ mit „An Claude“ und
  „Für mich“, Start aus dem Zwischenspeicher ohne Netz, der vorhandene Schlüssel (`3dmoll-token`) gilt weiter.
- Nur dunkel. Zustand nie nur über Farbe: Kreis läuft, Dreieck Achtung, Quadrat Störung, Ring ruht, gestrichelt kein Signal.
- Bewegung nur als Antwort (Laden, Start). Zwei Sekunden nach dem Start läuft keine Animation mehr (Test).
- **Lager** (Reiter, seit Fassung 9): gelesen wird jede Datei `lager/*.md` aus 3DMOLL (`lagerLesen`, Spalten am Kopf erkannt).
  Seit Fassung 10 trägt Daniel dort selbst ein (2027-01-01: „Ich brauche in der App die Möglichkeit selbst noch Dinge
  hinzuzufügen“): Teil hinzufügen, ändern, entfernen, Platz einer Box, Menge. Jede Änderung holt die Datei frisch und
  fasst nur die betroffenen Zeilen an (`lagerHinzufuegen`, `lagerAendern`, `lagerEntfernen`, `lagerPlatzSetzen`,
  `lagerMengeSetzen`); eine Zeile wird an Box, Was und Kenndaten erkannt, bei keinem oder mehreren Treffern gibt es eine
  Meldung statt eines geratenen Treffers. Der Platz gehört zur Box. Eingaben werden in `lagerEintrag` gesäubert (kein
  senkrechter Strich, eine Zeile). „Rückgängig“ schreibt den Text von vorher zurück, aber nur, wenn die Datei noch so
  dasteht, wie die App sie hinterlassen hat. Die echte Lagerliste gehört nicht in dieses Repo: `tests/fixtures/lager/`
  ist erfunden. „Wenig oder leer“ ist keine Stufe von „Jetzt dran“.
- **Lagerorte** (seit Fassung 11): Der Ort steht vorn im Platz, als zwei oder drei Großbuchstaben, danach ein Leerzeichen oder
  nichts („UL R1-2“, „UL“). Kein eigenes Feld, keine eigene Spalte: `lagerOrt` liest ihn aus dem Platz, `lagerOrte` und
  `lagerNachOrt` machen daraus den Filter über den Boxen. Gefiltert wird nach der Box. Ein bekannter Ort wird beim Speichern
  groß geschrieben (`lagerPlatzSchreibweise`), Unbekanntes bleibt, wie es getippt wurde. Die Wahl steht in `3dmoll-lager-ort`.
- Die Leiste unten hat sechs Felder. Ein siebtes passt bei 360 px nicht mehr (Test „jedes Wort passt in sein Feld“).
- Neuer Stand der App: `STAND` in `sw.js` hochzählen, neue Dateien dort in `DATEIEN` eintragen, sonst hängt das Handy am alten.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html`, `app.css` | Oberfläche (mobil zuerst, nur dunkel): Zentrale, Bereich, Aufgaben, Projekte, Lager, Werkzeuge, Neu, Einstellungen |
| `logik.js` | Alles ohne Browser Testbare: `PROJEKTE.md`, Projektdateien, `WERKZEUGE.md`, `GERAETE.md` lesen und ändern, Zeitpläne der Läufe, Lage (`lageLesen`, `lageStufe`), Bereiche, Logbuch, `jetztLeiter`, Lager lesen (`lagerLesen`, `lagerSuchen`, `lagerBoxen`, Orte: `lagerOrt`, `lagerOrte`, `lagerNachOrt`) und ändern (`lagerEintrag`, `lagerHinzufuegen`, `lagerAendern`, `lagerEntfernen`, `lagerPlatzSetzen`, `lagerMengeSetzen`) |
| `zeichen.js` | Zeichen als feste Inline-SVGs |
| `app.js` | GitHub-Zugriffe, Zwischenspeicher, Zeichnen, Verdrahtung, Verlauf (Zurück-Geste) |
| `schrift/` | Chakra Petch 400–700 (OFL, `OFL.txt`) |
| `sw.js`, `manifest.webmanifest`, `icon*`, `logo.png` | Installierbar, startet ohne Netz. Das Symbol baut `werkzeuge/symbol.py` aus `logo.png` (Schriftzug über der Lichtkante): `icon-*.png` mit runden Ecken, `icon-randlos-*.png` volle Fläche für Android („maskable“, alles Wichtige im inneren Kreis). Nie von Hand ändern. Hinter jeder Symbol-Adresse in Manifest und `index.html` steht die Prüfsumme der Datei (`?v=…`, trägt das Skript ein, der Test prüft sie): Chrome tauscht ein installiertes Symbol nur bei neuer Adresse |
| `tests/` | `logik.test.mjs` (Node), `oberflaeche.test.py` (Playwright gegen `nachbau.py`, die nachgebaute GitHub-API), `vorschau.py` (Bildschirmfotos mit echtem Stand aus einem lokalen Klon), `fixtures/` (erfunden, `lage/` = Dateien wie im Zweig `lage`) |

## Lesen und Schreiben bei GitHub

- Lesen: `git/trees/main?recursive=1` und `git/trees/lage?recursive=1` nennen alle Dateien mit Prüfsumme; geholt wird
  per `git/blobs/<sha>` nur, was sich geändert hat (Merkliste `3dmoll-shas`). Dazu `issues` (offen, erledigt) und `commits`.
- Schreiben: nur Contents-API auf `main` (Projektdatei, `PROJEKTE.md`, Zeilen in `lager/*.md`; gibt es noch keine Lagerliste, entsteht `lager/bestand.md`) und Issues.
- Alles im `localStorage` beginnt mit `3dmoll-`; „Schlüssel entfernen“ löscht nach diesem Anfang.

## Prüfen

```
node --test tests/logik.test.mjs
python3 tests/oberflaeche.test.py
```

Nach Änderungen an der Oberfläche die Bilder ansehen (`/tmp/app-*.png`), am besten auch `tests/vorschau.py` mit dem
echten Klon von 3DMOLL: echte Titel sind länger als die Testdaten.
