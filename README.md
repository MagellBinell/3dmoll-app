# 3DMOLL Zentrale

Daniels Kommandozentrale fürs Handy: Lage auf einen Blick, das Eine, was als Nächstes dran ist, Aufgaben, Projekte,
Verkauf, Werkstatt, Lager, Programme, Familie, Läufe und Geräte. Alles kommt aus dem Repo `MagellBinell/3DMOLL`; die App
liest und schreibt dort direkt und hält selbst keine Daten.

## Was die Zentrale zeigt

| Teil | Woher | Wie frisch |
| --- | --- | --- |
| Sammelmeldung, „Jetzt dran“ | feste Leiter aus Lage und Aufgaben (`jetztLeiter` in `logik.js`) | wie die Quellen |
| Aufgaben | offene Issues in 3DMOLL. „Für mich“ = Label `daniel`, „Für Claude“ = `claude` | live |
| Projekte | `PROJEKTE.md`, nächster Schritt aus `projekte/<name>.md` | live |
| Werkzeuge, feste Läufe (Soll) | `WERKZEUGE.md` | live |
| Maschinen, Geräte | `GERAETE.md` | live |
| Lager (Reiter): was in welcher Box liegt und wo sie steht, mit Suche und Filter je Lagerort (Kürzel vorn im Platz, „UL R1-2“) | jede Datei `lager/*.md` | live |
| Logbuch | die letzten 100 Commits auf `main` („`<projekt>: was passiert ist`“) | live |
| Verkauf, Termine, Läufe (Ist) | **Sender** im Zweig `lage` von 3DMOLL: `shop.json`, `etsy.json`, `laeufe.json`, `termine.json` | so alt wie der letzte Lauf, steht immer dabei |

**Sender:** Die App kann nur GitHub lesen. Shops, Kalender und der Zustand der Läufe kommen deshalb nicht live, sondern
über kleine JSON-Dateien, die Läufe und Melder in den Zweig `lage` schreiben (Werkzeug `werkzeuge/lage.py` und Format
`LAGE.md` in 3DMOLL). Jede Datei trägt ihren Zeitpunkt und ihre Gültigkeit: frisch, alt (Zahl bleibt, mit Alter) oder
still (kein Signal, keine Zahl). Fehlt ein Sender, steht dort ein ruhiger Satz, kein Alarm.

**Bereiche:** Jedes Projekt und jede Aufgabe gehört über ihr Bereichs-Label zu genau einem Bereich:
Verkauf (`gewerbe`, `kunden`), Werkstatt (`werkstatt`, `elektronik`, `steuerung`), Programme (`software`),
Familie (`haus`), Geräte (`zentrale`); dazu „Läuft von selbst“ (feste Läufe und Sender).

**„Jetzt dran“** rät nicht. Der erste Treffer gewinnt: 1 Versand wartet, 2 ein Lauf ist fehlgeschlagen, 3 Bestand von
2 oder weniger, 4 Claude wartet nur auf ein Ja (Label `marketing` oder `belege`), 5 Geld zuerst (Bereich Verkauf oder
SolarSketch), 6 der Rest. In 4 bis 6 zuerst das zuletzt bewegte Projekt. „Nicht jetzt“ legt eine Aufgabe für heute weg.

## Was sie ändern kann

- Aufgabe abhaken (schließt das Issue, mit „Rückgängig“), Aufgabe für dich oder Auftrag an Claude anlegen.
- Status und nächsten Schritt eines Projekts; die App schreibt dann `PROJEKTE.md` und die Projektdatei zusammen.
- Im Lager: Teil hinzufügen, ändern und entfernen, den Platz einer Box setzen, die Menge antippen (viel, einige, wenig,
  leer). Alles mit „Rückgängig“. Die App fasst dabei nur die betroffenen Zeilen der Lagerliste an.
- Sonst nichts. In den Zweig `lage` schreibt die App nie.

## Datenschutz und Sicherheit

- Kein Server: nur HTML/JS auf GitHub Pages. Der Browser spricht ausschließlich mit `api.github.com`.
- Der GitHub-Schlüssel bleibt im Browser des Geräts (`localStorage`) und geht nur an GitHub. Wer das Handy entsperrt
  in der Hand hat, kommt an ihn heran; deshalb darf er nur das Repo 3DMOLL und nur Contents und Issues.
- Keine Fremdskripte, keine fremden Schriften: Chakra Petch liegt als Datei in `schrift/` (SIL Open Font License).
- In diesem Repo stehen keine Projektdaten. Die Testdaten in `tests/fixtures` sind erfunden.

## Einrichten (einmal)

1. App öffnen: https://magellbinell.github.io/3dmoll-app/ und im Browser „Zum Startbildschirm hinzufügen“.
2. Auf github.com einen **Fine-grained token** anlegen: nur Repo **3DMOLL**, Permissions **Contents** und
   **Issues** je *Read and write*, Ablauf 1 Jahr.
3. In der App unter Einstellungen (Regler oben rechts) einfügen. Fertig.

Läuft der Schlüssel ab, meldet die App das; dann einen neuen anlegen und eintragen.

## Grenzen

- Live-Zustand von Fräse, Drucker und Laser gibt es noch nicht: Dafür braucht es einen Melder in der Werkstatt, der die
  Sender `maschinen` und `versand` schreibt. Lesen kann die App beide schon.
- Etsy-Bestellungen kommen erst mit dem Sender `versand`; bis dahin zählt „Versand“ nur Shopify.
- Zwei Änderungen gleichzeitig an derselben Datei (App und Claude) werden erkannt: die App meldet es, neu laden, noch
  einmal speichern.
- Ohne Netz zeigt die Zentrale den letzten Stand aus dem Zwischenspeicher und sagt, von wann er ist.

## Anfragen an GitHub

Je Start fünf Anfragen (Issues offen, Issues erledigt, Dateibaum `main`, Dateibaum `lage`, Commits). Dateien holt die
App nur, wenn sich ihre Prüfsumme geändert hat; beim allerersten Start sind das rund 45.

## Prüfen

```
node --test tests/logik.test.mjs
python3 tests/oberflaeche.test.py     # braucht: pip install playwright && playwright install chromium
python3 tests/vorschau.py ~/Projekte/3dmoll --lage <ordner> --aufgaben issues.json --logbuch commits.json
```

`vorschau.py` macht Bildschirmfotos mit dem echten Stand aus einem lokalen Klon von 3DMOLL (nichts davon ins Repo).
