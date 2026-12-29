# Stand

## Aktuell

- **Stand:** Fassung 8: neues App-Symbol (Schriftzug über der Lichtkante eines Planeten, wie das Sichtfenster; Daniel 2026-12-29: „Kannst du das Symbol der App noch ändern“, Motiv von Claude gewählt). Inhalt wie Fassung 7, die Kommandozentrale (Daniel 2026-12-29: „mach daraus meine Kommandozentrale, wo alles
  zusammenläuft … richtig spacig“). Neue Startansicht „Zentrale“: Sichtfenster mit Sammelmeldung (Lichtkante in der
  Farbe der Lage), „Jetzt dran“ nach fester Leiter, Meldetableau mit acht Feldern, „Wartet auf dich“, Kacheln
  Verkauf, Werkstatt, Läuft von selbst, Familie, Logbuch. Je Bereich eine Detailansicht. Aufgaben, Projekte,
  Werkzeuge, Neu wie bisher, in neuer Optik (nur dunkel, Chakra Petch, Zustand als Form).
  Neu gelesen: `GERAETE.md`, die letzten 100 Commits (Logbuch), in 7 Tagen Erledigtes, Zweig `lage` (Sender).
- **Ehrlichkeit der Anzeige** (aus der unabhängigen Prüfung, eingearbeitet): „Alles läuft“ gibt es nur, wenn der
  Sender `laeufe` frisch ist, sonst „Nichts gemeldet“ mit dem Alter der letzten Meldung. Ein Lauf ist nur grün, wenn
  der Sender ihn gesehen hat; was nur in `WERKZEUGE.md` steht, heißt „laut Liste“. Ohne Sender `versand` steht
  „Shopify: kein Versand offen“, nie „kein Versand offen“. Lädt nur ein Teil, bleibt der Stand alt und das Band sagt es.
- **Offen:** Auf dem echten Handy noch nicht gesehen. Gegen das echte GitHub nicht geklickt (nur die Lesewege
  `git/trees`, `git/blobs`, `commits` mit `gh api` gegen 3DMOLL geprüft).
- **Bekannte Lücken:** Zeitpläne mit verschiedenen Uhrzeiten je Tag („Di 08:00 und Fr 16:00“) liest `laufPlanLesen`
  nicht, der Lauf steht dann ohne nächsten Termin. Scheitert eine einzelne Projektdatei, fehlt der Hinweis, welche.
  Aufgaben ohne `daniel` oder `claude` stehen in keinem Bereich. Das Logbuch holt 100 Commits; reichen sie keine
  7 Tage zurück, sind die Tage davor gestrichelt (unbekannt, nicht null).
- **Nächster Schritt:** Melder am Mini-PC für die Sender `versand` (Etsy und Shopify, „bereit“) und `maschinen`
  (Drucker). Die App liest beide schon.

## Verlauf

| Datum | Was |
| --- | --- |
| 2026-12-29 | Fassung 8: neues App-Symbol passend zur Zentrale, dazu eine randlose Fassung für Android. Bau mit `werkzeuge/symbol.py`. Nachgezogen: Prüfsumme hinter jeder Symbol-Adresse, weil Chrome (seit 144) eine Symbol-Adresse als unveränderlich behandelt. Ein installiertes Symbol tauscht Chrome frühestens beim nächsten Prüfen (höchstens einmal in 24 Stunden, beim Öffnen) und erst, wenn die App zu ist, das Handy lädt und im WLAN ist; bei deutlich anderem Bild fragt es vorher |
| 2026-12-29 | Fassung 7: Kommandozentrale. Entwurf mit drei Agenten (Datenfluss, Optik, Daniels Sicht), unabhängige Prüfung vor dem Merge |
| 2026-12-21 | Fassung 6: echtes Logo (weiß auf Schwarz wie auf 3dmoll.de) im Kopf und im App-Symbol, Kopf schwarz |
| 2026-12-21 | Fassung 5: neue Optik statt Beige (Daniel), Status als Meldeleuchte, dunkler Kopf, neues Symbol; Projektkarten brechen lange Texte um und kürzen den nächsten Schritt auf 3 Zeilen |
| 2026-12-20 | Fassung 4: Reiter „Werkzeuge“ liest `WERKZEUGE.md` (nur lesen), Links nur https |
| 2026-11-07 | Erste Fassung |
