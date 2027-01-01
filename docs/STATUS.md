# Stand

## Aktuell

- **Stand:** Fassung 11: Filter je Lagerort (Daniel 2027-01-01: zweites Lager an einem anderen Ort, „Ja“ zum Filter). Der
  Ort steht vorn im Platz als zwei oder drei Großbuchstaben („UL R1-2“). Sobald eine Box so ein Kürzel trägt, stehen
  über der Liste Knöpfe: Alle, je Ort einer, „ohne Ort“. Die Wahl bleibt über den Neustart. Eine neue Box bekommt den
  gefilterten Ort vorgegeben. Ein bekannter Ort wird beim Speichern groß geschrieben. Dazu: die Meldung mit
  „Rückgängig“ quetschte auf schmalen Handys ihren Knopf über den Rand, behoben.
  Davor Fassung 10: im Lager selbst eintragen (Daniel 2027-01-01: „Ich brauche in der App die Möglichkeit selbst noch
  Dinge hinzuzufügen etc.“). „Teil hinzufügen“ oben und „+ Teil in B001“ in jeder Box öffnen ein Formular (Was,
  Kenndaten, Box, Menge, Platz der Box, Zone, Für, Notiz), „Speichern und noch eins“ für mehrere Teile hintereinander.
  „Ändern“ an jedem Teil öffnet dasselbe Formular vorbelegt, dort auch „Entfernen“. „Platz eintragen“ an der Box setzt
  den Platz für alle ihre Teile. Die nächste freie Box wird vorgeschlagen, „b3“ wird „B003“. Alles mit „Rückgängig“.
  Gibt es noch keine Lagerliste, legt das erste Teil `lager/bestand.md` an.
  Davor Fassung 9: Reiter „Lager“ (Daniel 2026-12-31: „Kannst du das in meiner App hinzufügen“). Liest jede Datei
  `lager/*.md` aus 3DMOLL: Boxen der Reihe nach mit Platz und Zahl, Suche über alle Felder („c20“ findet „C 20“),
  je Teil Platz, Zone, Notiz (was auf dem Foto nicht sicher war, steht dabei), zuletzt gesehen. Menge mit einem Tipp
  auf viel, einige, wenig, leer, samt „Rückgängig“: geschrieben wird genau diese Zelle. „Wenig oder leer“ steht oben
  als Liste. In der Werkstatt (Kachel und Bereich) führt die Zeile „Lager“ in den Reiter. Die Leiste hat jetzt sechs
  Felder, auf schmalen Handys mit kleinerer Schrift.
  Davor Fassung 8: neues App-Symbol (Schriftzug über der Lichtkante eines Planeten, wie das Sichtfenster; Daniel 2026-12-29: „Kannst du das Symbol der App noch ändern“, Motiv von Claude gewählt). Inhalt wie Fassung 7, die Kommandozentrale (Daniel 2026-12-29: „mach daraus meine Kommandozentrale, wo alles
  zusammenläuft … richtig spacig“). Neue Startansicht „Zentrale“: Sichtfenster mit Sammelmeldung (Lichtkante in der
  Farbe der Lage), „Jetzt dran“ nach fester Leiter, Meldetableau mit acht Feldern, „Wartet auf dich“, Kacheln
  Verkauf, Werkstatt, Läuft von selbst, Familie, Logbuch. Je Bereich eine Detailansicht. Aufgaben, Projekte,
  Werkzeuge, Neu wie bisher, in neuer Optik (nur dunkel, Chakra Petch, Zustand als Form).
  Neu gelesen: `GERAETE.md`, die letzten 100 Commits (Logbuch), in 7 Tagen Erledigtes, Zweig `lage` (Sender).
- **Ehrlichkeit der Anzeige** (aus der unabhängigen Prüfung, eingearbeitet): „Alles läuft“ gibt es nur, wenn der
  Sender `laeufe` frisch ist, sonst „Nichts gemeldet“ mit dem Alter der letzten Meldung. Ein Lauf ist nur grün, wenn
  der Sender ihn gesehen hat; was nur in `WERKZEUGE.md` steht, heißt „laut Liste“. Ohne Sender `versand` steht
  „Shopify: kein Versand offen“, nie „kein Versand offen“. Lädt nur ein Teil, bleibt der Stand alt und das Band sagt es.
- **Offen:** Auf dem echten Handy noch nicht gesehen, auch der Reiter „Lager“ nicht; ins echte GitHub hat das Lager noch
  nicht geschrieben (Menge, Hinzufügen, Ändern, Entfernen, Platz: alles nur gegen die nachgebaute API geprüft). Gegen das echte GitHub nicht geklickt (nur die Lesewege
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
| 2027-01-01 | Fassung 11: Filter je Lagerort (Kürzel vorn im Platz); Meldung mit „Rückgängig“ auf schmalen Handys berichtigt |
| 2027-01-01 | Fassung 10: im Lager selbst Teile hinzufügen, ändern, entfernen und den Platz einer Box setzen |
| 2026-12-31 | Fassung 9: Reiter „Lager“ mit Suche, Ansicht je Box und Menge zum Antippen; Zeile „Lager“ in der Werkstatt; sechs Felder in der Leiste |
| 2026-12-29 | Fassung 8: neues App-Symbol passend zur Zentrale, dazu eine randlose Fassung für Android. Bau mit `werkzeuge/symbol.py`. Nachgezogen: Prüfsumme hinter jeder Symbol-Adresse, weil Chrome (seit 144) eine Symbol-Adresse als unveränderlich behandelt. Ein installiertes Symbol tauscht Chrome frühestens beim nächsten Prüfen (höchstens einmal in 24 Stunden, beim Öffnen) und erst, wenn die App zu ist, das Handy lädt und im WLAN ist; bei deutlich anderem Bild fragt es vorher |
| 2026-12-29 | Fassung 7: Kommandozentrale. Entwurf mit drei Agenten (Datenfluss, Optik, Daniels Sicht), unabhängige Prüfung vor dem Merge |
| 2026-12-21 | Fassung 6: echtes Logo (weiß auf Schwarz wie auf 3dmoll.de) im Kopf und im App-Symbol, Kopf schwarz |
| 2026-12-21 | Fassung 5: neue Optik statt Beige (Daniel), Status als Meldeleuchte, dunkler Kopf, neues Symbol; Projektkarten brechen lange Texte um und kürzen den nächsten Schritt auf 3 Zeilen |
| 2026-12-20 | Fassung 4: Reiter „Werkzeuge“ liest `WERKZEUGE.md` (nur lesen), Links nur https |
| 2026-11-07 | Erste Fassung |
