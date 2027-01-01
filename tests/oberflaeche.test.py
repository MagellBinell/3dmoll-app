"""Klicktest der App gegen eine nachgebaute GitHub-API (kein echter Zugriff).

    python tests/oberflaeche.test.py

Die Uhr des Browsers steht auf 2026-11-10 09:00 (Berlin), dazu passen die Zeitpunkte in tests/fixtures/lage.
Bildschirmfotos landen in /tmp (app-*.png).
"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nachbau import Nachbau, seite_ausliefern, sha

HIER = Path(__file__).resolve().parent.parent
FIX = HIER / "tests" / "fixtures"
JETZT = "2026-11-10T09:00:00+01:00"
OBEN = ("PROJEKTE.md", "WERKZEUGE.md", "GERAETE.md")
LAGER = (FIX / "lager" / "bestand.md").read_text(encoding="utf-8")


def daten():
    dateien = {n: (FIX / n).read_text(encoding="utf-8") for n in OBEN}
    for f in FIX.glob("*.md"):
        if f.name not in dateien:
            dateien["projekte/" + f.name] = f.read_text(encoding="utf-8")
    dateien["lager/bestand.md"] = LAGER
    lage = {f.name: f.read_text(encoding="utf-8") for f in (FIX / "lage").glob("*.json")}
    issues = [
        {"number": 5, "title": "[3dmoll] Mem-Connector trennen", "labels": [{"name": "daniel"}], "html_url": "https://x/5", "created_at": "2026-11-01T10:00:00Z", "updated_at": "2026-11-02T10:00:00Z"},
        {"number": 9, "title": "[zaehlanlage] Inbetriebnahme Schritt 1", "labels": [{"name": "claude"}], "html_url": "https://x/9", "created_at": "2026-11-02T10:00:00Z", "updated_at": "2026-11-02T10:00:00Z"},
        {"number": 10, "title": "Setup", "labels": [], "html_url": "https://x/10", "created_at": "2026-11-02T10:00:00Z", "pull_request": {}},
    ]
    eintrag = lambda text, zeit: {"sha": "x", "commit": {"message": text, "committer": {"date": zeit}, "author": {"name": "Claude", "date": zeit}}}
    commits = [
        eintrag("zaehlanlage: Board getestet\n\nLange Beschreibung, die nicht gezeigt wird", "2026-11-10T07:30:00Z"),
        eintrag("Film dritte Fassung: angenommen", "2026-11-10T05:41:00Z"),
        eintrag("3dmoll: Regeln ergänzt", "2026-11-09T20:10:00Z"),
        eintrag("Merge pull request #3 from x/y", "2026-11-09T12:00:00Z"),
        eintrag("zaehlanlage: Status ruht (App)", "2026-11-08T10:00:00Z"),
    ]
    geschlossene = [
        {"number": 4, "title": "[3dmoll] Alte Seite abschalten", "labels": [{"name": "claude"}], "html_url": "https://x/4", "created_at": "2026-11-01T10:00:00Z",
         "closed_at": "2026-11-09T18:00:00Z", "state_reason": "completed"},
        {"number": 3, "title": "[3dmoll] Verworfen", "labels": [], "html_url": "https://x/3", "closed_at": "2026-11-09T18:00:00Z", "state_reason": "not_planned"},
        {"number": 2, "title": "[3dmoll] Uralt", "labels": [], "html_url": "https://x/2", "closed_at": "2026-10-01T18:00:00Z", "state_reason": "completed"},
    ]
    return dateien, issues, lage, commits, geschlossene


fehler = []
def pruef(name, ok, info=""):
    print(("ok   " if ok else "FEHL ") + name + ("" if ok else "  -> " + str(info)))
    if not ok: fehler.append(name)


fremde = []   # jede Anfrage des Browsers, die weder an die App selbst noch an api.github.com geht

def seite(browser, nachbau, adr, breite=390, jetzt=JETZT):
    k = browser.new_context(viewport={"width": breite, "height": 800}, timezone_id="Europe/Berlin", locale="de-DE", device_scale_factor=2)
    s = k.new_page()
    s.clock.set_fixed_time(jetzt)
    js_fehler = []
    s.on("pageerror", lambda e: js_fehler.append(str(e)))
    s.on("request", lambda q: None if q.url.startswith(("http://127.0.0.1:", "https://api.github.com/", "data:")) else fremde.append(q.url))
    s.route("https://api.github.com/**", nachbau.route)
    s.goto(adr)
    return s, js_fehler


def anmelden(s):
    s.fill("#e-token", "test-token"); s.click("#e-speichern")
    s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')")


def passt_in_die_breite(s):
    return s.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")


srv, adr = seite_ausliefern(HIER)
with sync_playwright() as p:
    b = p.chromium.launch()

    # ------------------------------------------------------------ Zentrale mit Sendern
    dateien, issues, lage, commits, geschlossene = daten()
    n = Nachbau(dateien, issues, lage, commits, geschlossene)
    s, js_fehler = seite(b, n, adr)
    pruef("ohne Schlüssel: Einstellungen offen", s.is_visible("#ansicht-einstellungen"))
    anmelden(s)
    pruef("nach dem Verbinden: Zentrale offen", s.is_visible("#ansicht-zentrale") and s.get_attribute(".leiste button[data-ansicht='zentrale']", "aria-current") == "page")
    pruef("Sammelmeldung: Versand wartet", s.inner_text("#lage-text") == "Versand wartet" and s.get_attribute("#sicht", "data-stufe") == "achtung", s.inner_text("#lage-text"))
    zeilen = s.inner_text("#lage-zeilen")
    pruef("Lage in Sätzen, Shopify beim Namen", all(t in zeilen for t in ["1 Bestellung bei Shopify wartet auf Versand.", "Heute 16:45 Turnen.", "1 Aufgabe wartet auf dich."]) and "Letzte Meldung" not in zeilen, zeilen)
    pruef("Stand mit Uhrzeit", s.inner_text("#lage-stand") == "Stand 09:00", s.inner_text("#lage-stand"))
    pruef("Jetzt: Versand zuerst", s.inner_text("#jetzt-kopf") == "Heute raus" and "1 Bestellung bei Shopify wartet auf Versand" in s.inner_text("#jetzt-titel")
          and "gestern" in s.inner_text("#jetzt-weil"), s.inner_text("#jetzt"))
    felder = {m.get_attribute("data-melder"): (" ".join(m.inner_text().split()), m.get_attribute("data-stufe")) for m in s.locator("#tableau .melder").all()}
    pruef("Tableau hat acht Felder", list(felder) == ["verkauf", "aufgaben", "werkstatt", "automatik", "projekte", "familie", "programme", "geraete"], list(felder))
    pruef("Feld Verkauf: Wochenumsatz, Achtung", felder["verkauf"] == ("412 € Verkauf", "achtung"), felder["verkauf"])
    pruef("Feld Aufgaben: eine für mich", felder["aufgaben"][0] == "1 Aufgaben", felder["aufgaben"])
    pruef("Feld Läufe: nur was der Sender gesehen hat", felder["automatik"] == ("1 ok Läufe", "ok"), felder["automatik"])
    pruef("Feld Projekte: 4 aktiv", felder["projekte"][0] == "4 aktiv Projekte", felder["projekte"])
    pruef("Feld Familie: nächster Termin heute", felder["familie"][0] == "16:45 Familie", felder["familie"])
    pruef("Wartet auf dich: die Aufgabe für mich", s.locator("#wartet-liste li").count() == 1 and "Mem-Connector" in s.inner_text("#wartet-liste"))
    k = lambda name: " ".join(s.inner_text(f".kachel[data-kachel='{name}']").split())
    pruef("Kachel Verkauf: Etsy-Woche und Shopify", all(t in k("verkauf") for t in ["Etsy, Woche bis 9.11.", "412 €", "Vorwoche 350 €", "1,7 % kaufen", "Shopify, 30 Tage", "480 € · 9 Bestellungen", "1 offen", "Testbrett Eiche", "noch 2", "Stand 06:41"]), k("verkauf"))
    pruef("Kachel Läufe: nächster Lauf aus dem Sender", all(t in k("automatik") for t in ["Montagslauf", "zuletzt gestern 19:00 gelaufen", "Mo 16.11. 19:00", "1 Lauf hat sich gemeldet"]), k("automatik"))
    pruef("Kachel Familie: Termine der Reihe nach", all(t in k("familie") for t in ["Ferien", "läuft", "Turnen", "heute 16:45", "Geburtstag", "morgen"]), k("familie"))
    pruef("Kachel Logbuch: ohne Merges", "Board getestet" in k("logbuch") and "Regeln ergänzt" in k("logbuch") and "Merge" not in k("logbuch")
          and "4 Änderungen in 7 Tagen" in k("logbuch"), k("logbuch"))
    pruef("Kachel Werkstatt: Maschinen aus GERAETE.md", all(t in k("werkstatt") for t in ["Portalfräse", "Testdrucker P1", "Laser A5"]), k("werkstatt"))
    pruef("Kachel Werkstatt: Zeile Lager mit Zahlen", "Lager 3 Boxen · 6 Teile 2 knapp" in k("werkstatt"), k("werkstatt"))
    pruef("Zentrale passt in 390 px", passt_in_die_breite(s))
    s.screenshot(path="/tmp/app-zentrale.png", full_page=True)

    # Bereich Verkauf über die Karte „Jetzt“
    s.click("#jetzt-tun")
    pruef("Jetzt → Ansehen öffnet den Bereich Verkauf", s.is_visible("#ansicht-bereich") and "Verkauf" in s.inner_text("#bereich-titel"))
    inhalt = " ".join(s.inner_text("#bereich-inhalt").split())
    pruef("Bereich Verkauf: offene Bestellung ohne Kundendaten", all(t in inhalt for t in ["2 × Testbrett Eiche", "#T1001 · DE · gestern", "49,50 €", "Bestand", "Testhaken", "14"]), inhalt)
    pruef("Bereich Verkauf: Schnell hin mit https-Link", s.locator("#bereich-inhalt .start").evaluate_all("l => l.map(a => a.href)") == ["https://example.org/shop"])
    pruef("Bereich Verkauf: Projekt des Bereichs", "geschaeft" in s.inner_text("#bereich-inhalt .karten"))
    pruef("Bereich passt in 390 px", passt_in_die_breite(s))
    s.screenshot(path="/tmp/app-bereich-verkauf.png", full_page=True)
    s.go_back()
    pruef("Zurück-Geste führt zur Zentrale", s.is_visible("#ansicht-zentrale"))
    s.click("#tableau .melder[data-melder='verkauf']"); s.click("#bereich-zurueck")
    s.click(".leiste button[data-ansicht='zentrale']"); s.click(".leiste button[data-ansicht='zentrale']")
    s.go_back()
    pruef("„‹ Zentrale“ und derselbe Reiter legen keinen neuen Schritt an", s.is_visible("#ansicht-zentrale") and not s.is_visible("#ansicht-bereich"))
    s.go_forward()

    # Bereich Läufe mit Sendern
    s.click("#tableau .melder[data-melder='automatik']")
    inhalt = " ".join(s.inner_text("#bereich-inhalt").split())
    pruef("Bereich Läufe: Sender mit Alter", all(t in inhalt for t in ["Sender 4", "Shopify Lage-Lauf vor 2 h", "Etsy Montagslauf vor 13 h", "Termine Lage-Lauf"]), inhalt)
    pruef("Bereich Läufe: nicht eingerichteter Lauf ist kein Alarm", s.locator("#bereich-inhalt .leuchte.fehler").count() == 0)
    s.click("#bereich-zurueck")
    s.click("#tableau .melder[data-melder='werkstatt']")
    pruef("Bereich Werkstatt: Maschine führt zum Projekt", "Als Nächstes" in s.inner_text("#bereich-inhalt"), s.inner_text("#bereich-inhalt")[:300])
    s.click("#bereich-inhalt .reihe.tippbar")
    pruef("Maschine antippen öffnet das Projekt", s.is_visible("#ansicht-projekt") and s.inner_text("#p-titel") == "zaehlanlage" and "Werkstatt" in s.inner_text("#zurueck"), s.inner_text("#zurueck"))
    pruef("Projekt zeigt die letzten Änderungen", "Board getestet" in s.inner_text("#p-logbuch") or s.locator("#p-logbuch li").count() == 2)
    s.click("#zurueck")
    pruef("Zurück aus dem Projekt in den Bereich", s.is_visible("#ansicht-bereich") and "Werkstatt" in s.inner_text("#bereich-titel"))
    s.click("#bereich-zurueck")

    # Sender in den Einstellungen
    s.click("#zu-einstellungen")
    pruef("Einstellungen zeigen die Sender", s.locator("#e-sender .reihe").count() == 4)
    s.click(".leiste button[data-ansicht='zentrale']")

    # Zweites Laden holt nichts doppelt
    s.wait_for_timeout(1700)
    pruef("keine laufende Animation nach dem Start", s.evaluate("document.getAnimations().length") == 0, s.evaluate("document.getAnimations().map(a => a.animationName || a.constructor.name)"))
    ab = len(n.anfragen)
    s.click("#neu-laden")
    s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')")
    s.wait_for_timeout(200)
    pruef("zweites Laden: keine Datei erneut geholt", n.zahl("/git/blobs/", ab) == 0 and n.zahl("/git/trees/", ab) == 2, n.anfragen[ab:])
    pruef("jeder Start: fünf Anfragen", len(n.anfragen) - ab == 5, n.anfragen[ab:])

    # Scheitert ein Teil des Ladens, springt „Stand“ nicht vor
    s.clock.set_fixed_time("2026-11-10T09:20:00+01:00")
    n.kaputt = "/issues"
    s.click("#neu-laden"); s.wait_for_selector("#band:not([hidden])")
    pruef("Teilfehler: Stand bleibt beim letzten vollständigen Laden", s.inner_text("#lage-stand") == "Stand 09:00" and "Ein Teil ist noch von 09:00" in s.inner_text("#band"), (s.inner_text("#lage-stand"), s.inner_text("#band")))
    n.kaputt = None
    s.click("#neu-laden"); s.wait_for_function("document.querySelector('#lage-stand').textContent === 'Stand 09:20'")
    pruef("danach wieder vollständig", not s.is_visible("#band"))
    s.clock.set_fixed_time(JETZT)
    s.click("#neu-laden"); s.wait_for_function("document.querySelector('#lage-stand').textContent === 'Stand 09:00'")

    # ------------------------------------------------------------ bekannte Wege: Aufgaben, Projekte, Neu, Werkzeuge
    s.click(".leiste button[data-ansicht='aufgaben']")
    s.wait_for_selector("#aufgaben-liste li")
    pruef("Aufgaben für mich: genau Mem-Connector", s.locator("#aufgaben-liste li").count() == 1 and "Mem-Connector" in s.inner_text("#aufgaben-liste"), s.inner_text("#aufgaben-liste"))
    pruef("Erledigt in 7 Tagen: nur Abgeschlossenes der Woche", s.inner_text("#erledigt-zahl") == "1")
    s.click("#ansicht-aufgaben .segmente button[data-fuer='']")
    pruef("Alle: ohne Pull Request", s.locator("#aufgaben-liste li").count() == 2)
    s.locator("#aufgaben-liste input[type=checkbox]").first.check()
    s.wait_for_selector(".meldung-knopf")
    s.wait_for_timeout(300)
    pruef("Abhaken schließt das Issue", n.geschlossen == [5], n.geschlossen)
    s.click(".meldung-knopf"); s.wait_for_timeout(300)
    pruef("Rückgängig öffnet das Issue wieder", n.geoeffnet == [5], n.geoeffnet)
    pruef("Aufgabe wieder in der Liste", "Mem-Connector" in s.inner_text("#aufgaben-liste"))

    s.click(".leiste button[data-ansicht='projekte']")
    s.wait_for_selector("#projekt-liste .karte")
    pruef("Projekte aktiv sichtbar", s.locator("#projekt-liste .karte").count() == 4)
    pruef("Nächste Schritte nachgeladen", s.locator("#projekt-liste .schritt").count() >= 1)
    s.fill("#projekt-suche", "zaehlanlage")
    s.click("#projekt-liste .karte")
    s.wait_for_function("document.querySelector('#p-ziel').textContent.length > 5")
    pruef("Detail zeigt Ziel", len(s.inner_text("#p-ziel")) > 5)
    pruef("Detail zeigt offene Aufgabe #9", "Inbetriebnahme" in s.inner_text("#p-aufgaben"))
    pruef("Detail: zurück heißt Projekte", s.inner_text("#zurueck") == "‹ Projekte")
    s.fill("#p-naechster", "Board per USB testen\nServo einstellen")
    s.click("#p-speichern"); s.wait_for_timeout(500)
    pruef("Speichern schreibt Projektdatei", "projekte/zaehlanlage.md" in n.geschrieben, n.geschrieben)
    pruef("Speichern schreibt PROJEKTE.md", "PROJEKTE.md" in n.geschrieben, n.geschrieben)
    pruef("Schritt steht in der Datei", "- Board per USB testen\n- Servo einstellen" in n.dateien["projekte/zaehlanlage.md"])
    s.select_option("#p-status", "ruht"); s.wait_for_timeout(500)
    zeile = [z for z in n.dateien["PROJEKTE.md"].splitlines() if "[zaehlanlage]" in z][0]
    pruef("Status ruht in PROJEKTE.md", "| ruht |" in zeile, zeile)
    pruef("Status ruht im Kopf der Datei", "Status: ruht ·" in n.dateien["projekte/zaehlanlage.md"])
    s.fill("#p-auftrag", "Pinbelegung gegen Board-Doku prüfen"); s.click("#p-an-claude"); s.wait_for_timeout(300)
    pruef("Auftrag an Claude angelegt", n.angelegt and n.angelegt[-1]["title"] == "[zaehlanlage] Pinbelegung gegen Board-Doku prüfen" and n.angelegt[-1]["labels"][0] == "claude" and "elektronik" in n.angelegt[-1]["labels"], n.angelegt)
    s.screenshot(path="/tmp/app-detail.png", full_page=True)

    s.click(".leiste button[data-ansicht='neu']")
    s.fill("#n-text", "Lasermodell prüfen"); s.select_option("#n-projekt", "3dmoll"); s.click("#n-fuer-mich"); s.wait_for_timeout(300)
    pruef("Neue Aufgabe für mich", n.angelegt[-1]["title"] == "[3dmoll] Lasermodell prüfen" and n.angelegt[-1]["labels"] == ["daniel", "zentrale"], n.angelegt[-1])
    pruef("Übrige Zeilen von PROJEKTE.md unverändert", len(n.dateien["PROJEKTE.md"].splitlines()) == len((FIX / "PROJEKTE.md").read_text(encoding="utf-8").splitlines()))

    s.click(".leiste button[data-ansicht='werkzeuge']")
    s.wait_for_selector("#werkzeug-bereiche .bereich")
    namen = s.locator("#werkzeug-bereiche .bereich > summary .name").all_inner_texts()
    pruef("Werkzeuge: Feste Läufe zuerst", namen[:1] == ["Feste Läufe"] and len(namen) == 3, namen)
    pruef("Feste Läufe offen, Rest zu", s.locator("#werkzeug-bereiche .bereich[open]").count() == 1)
    pruef("Zu klären sichtbar", s.is_visible("#klaeren") and s.locator("#klaeren-liste li").count() == 2)
    s.locator("#werkzeug-bereiche .bereich > summary").nth(1).click()
    s.locator("#werkzeug-bereiche .werkzeug > summary").filter(has_text="Testshop").click()
    pruef("Antippen zeigt Nutzung und Stand", s.locator(".werkzeug[open]").filter(has_text="So nutzt du es: Admin im Browser").count() == 1)
    links = sorted(s.locator("#werkzeug-bereiche a").evaluate_all("l => l.map(a => a.href)"))
    pruef("Links nur mit https", links == ["https://example.org/rechner/", "https://example.org/shop"], links)
    s.fill("#werkzeug-suche", "montag")
    pruef("Suche findet den Lauf", s.locator("#werkzeug-bereiche .werkzeug").count() == 1 and "Montagslauf" in s.inner_text("#werkzeug-bereiche"))
    pruef("Suche blendet Zu klären aus", not s.is_visible("#klaeren"))
    s.fill("#werkzeug-suche", "gibtsnicht")
    pruef("Suche ohne Treffer", s.is_visible("#werkzeuge-leer"))
    s.fill("#werkzeug-suche", "")
    pruef("Nach der Suche bleibt der geöffnete Bereich offen", s.locator("#werkzeug-bereiche .bereich[open]").count() == 2)
    pruef("Leiste markiert Werkzeuge", s.get_attribute(".leiste button[data-ansicht='werkzeuge']", "aria-current") == "page")
    pruef("Werkzeuge passen in 390 px", passt_in_die_breite(s))
    s.screenshot(path="/tmp/app-werkzeuge.png", full_page=True)

    # ------------------------------------------------------------ Lager
    eins = lambda t: " ".join(t.split())
    s.click(".leiste button[data-ansicht='lager']")
    s.wait_for_selector("#lager-boxen .box")
    koepfe = [eins(t) for t in s.locator("#lager-boxen .box > summary").all_inner_texts()]
    pruef("Lager: Boxen der Reihe nach, mit Platz und Zahl", koepfe == ["B001 R1-2 3", "B002 Platz offen 2", "B010 S1-1 1"], koepfe)
    pruef("Lager: Überblick in einer Zeile", s.inner_text("#lager-stand") == "3 Boxen · 6 Teile · 1 ohne Platz", s.inner_text("#lager-stand"))
    pruef("Lager: kleines Lager steht offen", s.locator("#lager-boxen .box[open]").count() == 3 and s.locator("#lager-boxen .teil[open]").count() == 0)
    chips = s.locator("#lager-boxen .teil .chip").all_inner_texts()
    pruef("Lager: Menge als Wort oder Stückzahl", chips == ["2 Stück", "viel", "1 Stück", "wenig", "leer", "3 Stück"], chips)
    hoch = s.locator("#lager-boxen .teil > summary").evaluate_all("l => l.map(x => Math.round(x.getBoundingClientRect().height))")
    pruef("Lager: alle Zeilen gleich hoch, auch die leere", len(set(hoch)) == 1, hoch)
    pruef("Lager: wenig oder leer steht oben", s.is_visible("#lager-knapp") and s.inner_text("#lager-knapp-zahl") == "2")
    s.click("#lager-knapp > summary")
    pruef("Lager: Nachkaufliste nennt Box und Menge", s.locator("#lager-knapp-liste li").all_inner_texts() == ["Testwinkel (B002): wenig", "Testspray (B002): leer"], s.locator("#lager-knapp-liste li").all_inner_texts())
    s.fill("#lager-suche", "c20")
    pruef("Lager: Suche „c20“ findet „C 20“", s.locator("#lager-boxen .teil").count() == 1 and "Testschalter" in s.inner_text("#lager-boxen")
          and s.inner_text("#lager-stand") == "1 Treffer in 1 Box" and not s.is_visible("#lager-knapp"), s.inner_text("#lager-stand"))
    s.fill("#lager-suche", "gibtsnicht")
    pruef("Lager: Suche ohne Treffer", s.is_visible("#lager-leer") and s.inner_text("#lager-leer") == "Nichts gefunden.")
    s.fill("#lager-suche", "")
    s.locator("#lager-boxen .teil > summary").filter(has_text="Testzange").click()
    zange = eins(s.locator("#lager-boxen .teil[open]").inner_text())
    pruef("Lager: Antippen zeigt Platz, Zone und was unsicher ist", all(t in zange for t in ["Wo: B001 · R1-2 · Werkzeug", "Nicht sicher erkannt: Marke nicht lesbar", "Zuletzt gesehen: 1.11.2026"]), zange)
    s.locator("#lager-boxen .teil > summary").filter(has_text="Testzange").click()
    s.locator("#lager-boxen .teil > summary").filter(has_text="Testspray").click()
    spray = s.locator("#lager-boxen .teil[open]")
    pruef("Lager: Platz offen wird gesagt, Stufe ist markiert", "Wo: B002 · Platz offen · Verbrauch" in eins(spray.inner_text())
          and spray.locator(".mengen button[aria-pressed='true']").all_inner_texts() == ["leer"], eins(spray.inner_text()))
    s.screenshot(path="/tmp/app-lager.png", full_page=True)
    ab = len(n.anfragen)
    spray.locator(".mengen button[data-menge='viel']").click()
    s.wait_for_selector(".meldung-knopf")
    neu = n.dateien["lager/bestand.md"].splitlines()
    anders = [i for i, z in enumerate(LAGER.splitlines()) if z != neu[i]]
    pruef("Lager: Menge antippen schreibt genau eine Zeile", len(neu) == len(LAGER.splitlines()) and len(anders) == 1
          and neu[anders[0]] == "| B002 | – | Verbrauch | Testspray | 400 ml | viel | – | 2026-11-03 | – |", [neu[i] for i in anders])
    pruef("Lager: Eintrag fürs Logbuch", n.geschrieben.get("lager/bestand.md") == "lager: Testspray in B002, Menge jetzt viel (App)", n.geschrieben)
    pruef("Lager: Anzeige zieht nach, das Teil bleibt offen", s.locator("#lager-boxen .teil[open] .chip").inner_text() == "viel" and s.inner_text("#lager-knapp-zahl") == "1"
          and s.locator("#lager-boxen .teil[open] .mengen button[aria-pressed='true']").all_inner_texts() == ["viel"])
    pruef("Lager: nur diese Datei geholt und geschrieben", [(m, p.split("?")[0]) for m, p in n.anfragen[ab:]] == [("GET", "/repos/MagellBinell/3DMOLL/contents/lager/bestand.md"), ("PUT", "/repos/MagellBinell/3DMOLL/contents/lager/bestand.md")], n.anfragen[ab:])
    s.click(".meldung-knopf"); s.wait_for_function("document.querySelector('#lager-boxen .teil[open] .chip').textContent === 'leer'")
    pruef("Lager: Rückgängig stellt die Datei wieder her", n.dateien["lager/bestand.md"] == LAGER and s.inner_text("#lager-knapp-zahl") == "2")
    ab = len(n.anfragen)
    s.click("#neu-laden"); s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')"); s.wait_for_timeout(200)
    pruef("Lager: Laden nach dem Schreiben holt die Liste nicht noch einmal", n.zahl("/git/blobs/" + sha(LAGER), ab) == 0 and n.zahl("contents/lager", ab) == 0, n.anfragen[ab:])
    pruef("Leiste markiert Lager", s.get_attribute(".leiste button[data-ansicht='lager']", "aria-current") == "page")
    pruef("Lager passt in 390 px", passt_in_die_breite(s))
    s.click(".leiste button[data-ansicht='zentrale']")
    s.locator("#kacheln .kachel[data-kachel='werkstatt'] .reihe.tippbar").filter(has_text="Lager").click()
    pruef("Zeile Lager in der Werkstatt führt in den Reiter", s.is_visible("#ansicht-lager"))
    s.go_back()
    pruef("Zurück-Geste aus dem Lager führt zur Zentrale", s.is_visible("#ansicht-zentrale"))

    # ------------------------------------------------------------ Lager: selbst hinzufügen, ändern, entfernen, Platz
    lager = lambda: n.dateien["lager/bestand.md"]
    feld = lambda k: s.input_value("#lt-" + k)
    def fuelle(**werte):
        for k, v in werte.items(): s.fill("#lt-" + k, v)
    def fertig(text):
        s.wait_for_function("(t) => { const m = document.querySelector('#meldung'); return !m.hidden && m.textContent.includes(t); }", arg=text)
        s.wait_for_function("!document.querySelector('#lt-speichern').disabled")
    s.click(".leiste button[data-ansicht='lager']")
    s.click("#lager-neu")
    pruef("Lager: „Teil hinzufügen“ öffnet das Formular", s.is_visible("#ansicht-lagerteil") and s.inner_text("#lt-titel") == "Teil hinzufügen"
          and s.is_visible("#lt-weiter") and not s.is_visible("#lt-entfernen") and feld("menge") == "1" and feld("box") == "")
    pruef("Formular: Leiste bleibt beim Lager", s.get_attribute(".leiste button[data-ansicht='lager']", "aria-current") == "page")
    pruef("Formular: nennt die nächste freie Box und schlägt Boxen vor", "Nächste freie Box: B011" in s.inner_text("#lt-hinweis")
          and s.locator("#lt-boxen option").evaluate_all("l => l.map(o => o.value)") == ["B001", "B002", "B010", "B011"])
    ab = len(n.anfragen)
    s.click("#lt-speichern")
    s.wait_for_selector(".meldung.fehler")
    pruef("Formular: ohne Namen wird nichts geschrieben", "Name fehlt" in s.inner_text("#meldung") and len(n.anfragen) == ab and s.is_visible("#ansicht-lagerteil"), s.inner_text("#meldung"))
    fuelle(was="Testdraht", kenndaten="1,5 mm²", box="b1", menge="5", zone="Elektro")
    pruef("Formular: die Box bringt ihren Platz mit", feld("platz") == "R1-2", feld("platz"))
    s.press("#lt-box", "Tab")
    pruef("Formular: „b1“ wird beim Verlassen des Felds „B001“", feld("box") == "B001", feld("box"))
    s.click("#lt-speichern"); fertig("Testdraht in B001 eingetragen.")
    zeilen = lager().splitlines()
    nr = next(i for i, z in enumerate(zeilen) if "Testdraht" in z)
    pruef("Hinzufügen: eine neue Zeile bei ihrer Box, sonst nichts", zeilen[nr] == "| B001 | R1-2 | Elektro | Testdraht | 1,5 mm² | 5 | – | 2026-11-10 | – |"
          and zeilen[:nr] + zeilen[nr + 1:] == LAGER.splitlines() and "Testzange" in zeilen[nr - 1], zeilen[nr])
    pruef("Hinzufügen: Eintrag fürs Logbuch", n.geschrieben.get("lager/bestand.md") == "lager: Testdraht in B001 aufgenommen (App)", n.geschrieben)
    pruef("Hinzufügen: zurück im Lager, das Teil steht offen da", s.is_visible("#ansicht-lager") and s.inner_text("#lager-stand") == "3 Boxen · 7 Teile · 1 ohne Platz"
          and s.locator("#lager-boxen .teil[open]").filter(has_text="Testdraht").locator(".chip").inner_text() == "5 Stück")
    s.click(".meldung-knopf"); fertig("Zurückgenommen.")
    pruef("Hinzufügen: Rückgängig stellt die Datei wieder her", lager() == LAGER and s.inner_text("#lager-stand") == "3 Boxen · 6 Teile · 1 ohne Platz"
          and n.geschrieben.get("lager/bestand.md") == "lager: letzte Änderung zurückgenommen (App)")

    # Aus der Box heraus, mehrere nacheinander, und ein Platz für die ganze Box
    s.locator("#lager-boxen .box[data-box='B002'] .teil-neu").click()
    pruef("„+ Teil in B002“ gibt die Box vor", feld("box") == "B002" and feld("platz") == "" and s.inner_text("#lager-boxen .box[data-box='B002'] .teil-neu") == "+ Teil in B002")
    fuelle(was="Testmuffe", kenndaten="3/4 Zoll")
    s.click("#lt-weiter"); fertig("Testmuffe in B002 eingetragen.")
    pruef("„Speichern und noch eins“ bleibt im Formular, Box bleibt, Name ist leer", s.is_visible("#ansicht-lagerteil") and feld("box") == "B002" and feld("was") == "" and feld("kenndaten") == "" and feld("menge") == "1")
    fuelle(was="Testnippel", platz="R2-1", menge="wenig")
    s.click("#lt-speichern"); fertig("Testnippel in B002 eingetragen.")
    b2 = [z for z in lager().splitlines() if z.startswith("| B002")]
    pruef("Platz im Formular gilt für die ganze Box", b2 == ["| B002 | R2-1 | Sanitär | Testwinkel | 1/2 Zoll, Messing | wenig | zaehlanlage | 2026-11-03 | – |", "| B002 | R2-1 | Verbrauch | Testspray | 400 ml | leer | – | 2026-11-03 | – |",
          "| B002 | R2-1 | – | Testmuffe | 3/4 Zoll | 1 | – | 2026-11-10 | – |", "| B002 | R2-1 | – | Testnippel | – | wenig | – | 2026-11-10 | – |"], b2)
    pruef("Box zeigt den neuen Platz, knappes Teil steht in der Nachkaufliste", eins(s.inner_text("#lager-boxen .box[data-box='B002'] > summary")) == "B002 R2-1 4" and s.inner_text("#lager-knapp-zahl") == "3"
          and s.inner_text("#lager-stand") == "3 Boxen · 8 Teile", s.inner_text("#lager-stand"))
    s.click("#lager-neu")
    pruef("nächstes Teil: die zuletzt benutzte Box ist vorgegeben", feld("box") == "B002" and feld("platz") == "R2-1")
    fuelle(box="B011", was="Testrohr")
    pruef("neue Box: kein Platz vorgegeben", feld("platz") == "")
    fuelle(platz="R3-1")
    s.click("#lt-speichern"); fertig("Testrohr in B011 eingetragen.")
    pruef("neue Box steht am Ende der Liste und in der Reihe", lager().splitlines()[-1] == "| B011 | R3-1 | – | Testrohr | – | 1 | – | 2026-11-10 | – |"
          and [eins(t) for t in s.locator("#lager-boxen .box > summary").all_inner_texts()] == ["B001 R1-2 3", "B002 R2-1 4", "B010 S1-1 1", "B011 R3-1 1"])

    # Ändern
    stand = lager()
    def aendern(name):   # das Teil aufklappen, falls es zu ist, dann „Ändern“
        t = s.locator("#lager-boxen .teil").filter(has_text=name)
        if t.get_attribute("open") is None: t.locator("summary").click()
        t.locator(".aendern").click()
    aendern("Testzange")
    pruef("Ändern: Formular ist vorbelegt", s.inner_text("#lt-titel") == "Teil ändern" and [feld(k) for k in ("was", "kenndaten", "box", "platz", "menge", "zone", "fuer", "notiz")]
          == ["Testzange", "klein", "B001", "R1-2", "1", "Werkzeug", "", "Marke nicht lesbar"] and s.is_visible("#lt-entfernen") and not s.is_visible("#lt-weiter")
          and "nicht sicher erkannt" in s.inner_text("#lt-hinweis"), [feld(k) for k in ("was", "kenndaten", "box", "platz", "menge", "zone", "fuer", "notiz")])
    fuelle(kenndaten="klein, Marke Y", notiz="Marke stand innen")
    s.click("#lt-speichern"); fertig("Testzange geändert.")
    anders = [z for z in lager().splitlines() if z not in stand.splitlines()]
    pruef("Ändern: genau diese Zeile, mit heutigem Tag und ohne „?“", anders == ["| B001 | R1-2 | Werkzeug | Testzange | klein, Marke Y | 1 | – | 2026-11-10 | Marke stand innen |"]
          and len(lager().splitlines()) == len(stand.splitlines()) and n.geschrieben.get("lager/bestand.md") == "lager: Testzange in B001 geändert (App)", anders)
    zange = eins(s.locator("#lager-boxen .teil[open]").filter(has_text="Testzange").inner_text())
    pruef("Ändern: Anzeige zieht nach, das Teil gilt als geprüft", s.is_visible("#ansicht-lager") and "Notiz: Marke stand innen" in zange and "Nicht sicher" not in zange and "klein, Marke Y" in zange, zange)
    s.click(".meldung-knopf"); fertig("Zurückgenommen.")
    pruef("Ändern: Rückgängig stellt die Datei wieder her", lager() == stand)

    # Entfernen
    aendern("Testspray")
    s.click("#lt-entfernen"); fertig("Testspray entfernt.")
    pruef("Entfernen: genau diese Zeile fehlt", lager() == stand.replace("| B002 | R2-1 | Verbrauch | Testspray | 400 ml | leer | – | 2026-11-03 | – |\n", "")
          and n.geschrieben.get("lager/bestand.md") == "lager: Testspray aus B002 entfernt (App)" and s.is_visible("#ansicht-lager") and "Testspray" not in s.inner_text("#lager-boxen"))
    s.click(".meldung-knopf"); fertig("Zurückgenommen.")
    pruef("Entfernen: Rückgängig stellt die Datei wieder her", lager() == stand and "Testspray" in s.inner_text("#lager-boxen"))

    # Platz einer Box
    b10 = "#lager-boxen .box[data-box='B010']"
    s.locator(b10 + " .platz-aendern").click()
    pruef("Platz: Feld steht in der Box, vorbelegt und im Fokus", s.input_value("#lager-platz-feld") == "S1-1" and s.evaluate("document.activeElement.id") == "lager-platz-feld"
          and s.locator("#lager-platz-feld").count() == 1)
    s.fill("#lager-platz-feld", "S2-2")
    s.evaluate("zeichneLager()")
    pruef("Platz: Neuzeichnen verliert weder Text noch Fokus", s.input_value("#lager-platz-feld") == "S2-2" and s.evaluate("document.activeElement.id") == "lager-platz-feld")
    s.press("#lager-platz-feld", "Enter"); fertig("B010: Platz S2-2")
    pruef("Platz: nur die Zelle Platz dieser Box", lager() == stand.replace("| B010 | S1-1 |", "| B010 | S2-2 |") and n.geschrieben.get("lager/bestand.md") == "lager: B010 steht jetzt auf S2-2 (App)"
          and eins(s.inner_text(b10 + " > summary")) == "B010 S2-2 1" and s.locator("#lager-platz-feld").count() == 0)
    s.click(".meldung-knopf"); fertig("Zurückgenommen.")
    pruef("Platz: Rückgängig stellt die Datei wieder her", lager() == stand)
    s.locator(b10 + " .platz-aendern").click(); s.fill("#lager-platz-feld", "Irgendwo")
    s.locator(b10 + " .platz-form .knopf.zweit").click()
    pruef("Platz: Abbrechen schreibt nichts", s.locator("#lager-platz-feld").count() == 0 and lager() == stand and eins(s.inner_text(b10 + " > summary")) == "B010 S1-1 1")

    # Rückgängig verweigert sich, wenn die Datei inzwischen anders aussieht
    s.locator(b10 + " .platz-aendern").click(); s.fill("#lager-platz-feld", "S3-3"); s.press("#lager-platz-feld", "Enter"); fertig("B010: Platz S3-3")
    n.dateien["lager/bestand.md"] += "| B012 | – | – | Von Claude eingetragen | – | 1 | – | 2026-11-10 | – |\n"
    fremd = lager()
    s.click(".meldung-knopf"); s.wait_for_selector(".meldung.fehler")
    pruef("Rückgängig überschreibt keine fremde Änderung", "inzwischen geändert" in s.inner_text("#meldung") and lager() == fremd, s.inner_text("#meldung"))
    s.wait_for_function("!document.querySelector('#lt-speichern').disabled")

    # Eingaben mit Strich und Markup landen als Text in genau einer Zelle
    s.click("#lager-neu")
    fuelle(box="B001", was="Test|teil <img src=x onerror=window.boese=1>", kenndaten="`a` | b", notiz="? eine\nZeile")
    s.click("#lt-speichern"); fertig("eingetragen.")
    zeile = next(z for z in lager().splitlines() if "Test/teil" in z)
    pruef("Eingabe mit Strich, Markup und Umbruch: eine Zeile, eine Zelle je Feld", zeile == "| B001 | R1-2 | – | Test/teil <img src=x onerror=window.boese=1> | a / b | 1 | – | 2026-11-10 | eine Zeile |", zeile)
    pruef("Eingabe mit Markup steht als Text da", s.locator("#lager-boxen img").count() == 0 and s.evaluate("window.boese") is None and "Test/teil <img" in s.inner_text("#lager-boxen"))
    s.screenshot(path="/tmp/app-lager-bearbeitet.png", full_page=True)

    # Zurück-Geste aus dem Formular
    s.click("#lager-neu"); s.fill("#lt-was", "nicht gespeichert")
    s.go_back()
    pruef("Zurück-Geste aus dem Formular führt ins Lager, ohne zu schreiben", s.is_visible("#ansicht-lager") and "nicht gespeichert" not in lager())
    s.click("#lager-neu"); s.screenshot(path="/tmp/app-lagerteil.png", full_page=True)
    pruef("Formular passt in 390 px", passt_in_die_breite(s))
    s.click("#lt-zurueck")
    pruef("„‹ Lager“ führt zurück", s.is_visible("#ansicht-lager"))
    pruef("keine Skriptfehler (mit Sendern)", not js_fehler, js_fehler)
    pruef("nur api.github.com gefragt", all(p.startswith("/repos/MagellBinell/3DMOLL") for _, p in n.anfragen) and not fremde, fremde)
    s.context.close()

    # ------------------------------------------------------------ Zentrale ohne Sender: nichts wirkt kaputt
    dateien, issues, lage, commits, geschlossene = daten()
    n = Nachbau(dateien, issues, None, commits, geschlossene)
    s, js_fehler = seite(b, n, adr)
    anmelden(s)
    pruef("ohne Sender: Nichts gemeldet statt Alles läuft", s.inner_text("#lage-text") == "Nichts gemeldet" and s.get_attribute("#sicht", "data-stufe") == "ok"
          and "ruht" in s.get_attribute("#lage-leuchte", "class"), s.inner_text("#lage-text"))
    pruef("ohne Sender: Jetzt zeigt die Aufgabe", s.inner_text("#jetzt-kopf") == "Jetzt dran" and "Mem-Connector trennen" in s.inner_text("#jetzt-titel") and "#5" in s.inner_text("#jetzt-weil"), s.inner_text("#jetzt"))
    pruef("ohne Sender: ruhige Sätze statt Zahlen", "Noch kein Sender für Verkaufszahlen" in s.inner_text(".kachel[data-kachel='verkauf']")
          and "Noch kein Sender für Termine" in s.inner_text(".kachel[data-kachel='familie']") and s.locator(".melder[data-stufe='fehler'], .melder[data-stufe='achtung']").count() == 0
          and "Letzte Meldung" not in s.inner_text("#lage-zeilen"))
    lauf = " ".join(s.inner_text(".kachel[data-kachel='automatik']").split())
    pruef("ohne Sender: Läufe stehen laut Liste da, nicht grün", all(t in lauf for t in ["Montagslauf", "Mo 16.11. 19:00", "1 steht nur in der Liste", "meldet erst der Lage-Lauf"])
          and s.locator(".kachel[data-kachel='automatik'] .leuchte.ok").count() == 0, lauf)
    feld = s.locator("#tableau .melder[data-melder='automatik']")
    pruef("ohne Sender: Feld Läufe ohne Zahl", " ".join(feld.inner_text().split()) == "– Läufe" and feld.get_attribute("data-stufe") == "still", feld.inner_text())
    pruef("ohne Sender: Wartet-Liste leer, weil die Aufgabe oben steht", s.locator("#wartet-liste li").count() == 0 and s.inner_text("#wartet-zahl") == "1")
    s.screenshot(path="/tmp/app-zentrale-ohne-sender.png", full_page=True)
    s.click("#jetzt-spaeter"); s.wait_for_timeout(200)
    pruef("Nicht jetzt: Karte verschwindet, Aufgabe bleibt offen", not s.is_visible("#jetzt") and n.geschlossen == [] and s.locator("#wartet-liste li").count() == 0 and s.inner_text("#wartet-zahl") == "1")
    s.reload(); s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')")
    pruef("Nicht jetzt gilt nach dem Neuladen weiter", not s.is_visible("#jetzt"))
    s.evaluate("localStorage.removeItem('3dmoll-verschoben')"); s.reload()
    s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')")
    s.click("#jetzt-tun"); s.wait_for_selector(".meldung-knopf")
    pruef("Jetzt → Erledigt schließt das Issue", n.geschlossen == [5], n.geschlossen)
    s.wait_for_timeout(200)
    pruef("danach ist nichts mehr dran", not s.is_visible("#jetzt") and s.is_visible("#wartet-leer"))
    s.click(".meldung-knopf"); s.wait_for_timeout(300)
    pruef("Rückgängig bringt die Karte zurück", n.geoeffnet == [5] and s.is_visible("#jetzt"))

    # ohne Netz: Stand aus dem Zwischenspeicher
    n.aus = True
    s.reload(); s.wait_for_selector("#band:not([hidden])")
    pruef("ohne Netz: Zentrale aus dem Zwischenspeicher", "Mem-Connector" in s.inner_text("#jetzt-titel") and s.locator("#tableau .melder").count() == 8)
    pruef("ohne Netz: Hinweisband nennt den Stand", "Keine Verbindung" in s.inner_text("#band") and "Stand von 09:00" in s.inner_text("#band"), s.inner_text("#band"))
    s.click(".leiste button[data-ansicht='lager']")
    pruef("ohne Netz: Lager aus dem Zwischenspeicher", s.locator("#lager-boxen .box").count() == 3 and s.inner_text("#lager-stand") == "3 Boxen · 6 Teile · 1 ohne Platz")
    s.locator("#lager-boxen .teil > summary").filter(has_text="Testspray").click()
    s.evaluate("document.querySelector('#meldung').hidden = true")   # die Meldung vom Laden ohne Netz steht sonst noch da
    s.locator("#lager-boxen .teil[open] .mengen button[data-menge='viel']").click()
    s.wait_for_selector(".meldung.fehler")
    s.wait_for_function("document.querySelectorAll('#lager-boxen .teil[open] .mengen button:disabled').length === 0")
    pruef("ohne Netz: Menge bleibt, Meldung sagt warum", "Keine Verbindung" in s.inner_text("#meldung") and s.locator("#lager-boxen .teil[open] .chip").inner_text() == "leer"
          and s.locator("#lager-boxen .teil[open] .mengen button:disabled").count() == 0, s.inner_text("#meldung"))
    s.evaluate("document.querySelector('#meldung').hidden = true")
    s.click("#lager-neu"); s.fill("#lt-was", "Ohne Netz"); s.fill("#lt-box", "B001")
    s.click("#lt-speichern"); s.wait_for_selector(".meldung.fehler")
    s.wait_for_function("!document.querySelector('#lt-speichern').disabled")
    pruef("ohne Netz: Formular bleibt mit den Eingaben stehen", "Keine Verbindung" in s.inner_text("#meldung") and s.is_visible("#ansicht-lagerteil")
          and s.input_value("#lt-was") == "Ohne Netz" and s.input_value("#lt-box") == "B001", s.inner_text("#meldung"))
    s.click(".leiste button[data-ansicht='zentrale']")
    n.aus = False

    # Schlüssel entfernen räumt alles weg
    s.click("#zu-einstellungen"); s.click("#e-loeschen")
    pruef("Schlüssel entfernen leert den Zwischenspeicher", s.evaluate("Object.keys(localStorage).filter(k => k.startsWith('3dmoll-')).length") == 0)
    pruef("keine Skriptfehler (ohne Sender)", not js_fehler, js_fehler)
    s.context.close()

    # ------------------------------------------------------------ Sender still: nichts sieht frisch aus
    dateien, issues, lage, commits, geschlossene = daten()
    n = Nachbau(dateien, issues, lage, commits, geschlossene)
    s, js_fehler = seite(b, n, adr, jetzt="2026-11-12T09:00:00+01:00")   # zwei Tage später: nur die Etsy-Woche gilt noch
    anmelden(s)
    zeilen = s.inner_text("#lage-zeilen")
    pruef("stille Sender: nicht „Alles läuft“", s.inner_text("#lage-text") == "Nichts gemeldet" and "Letzte Meldung der Sender vor 2 Tagen." in zeilen and "Versand" not in zeilen, (s.inner_text("#lage-text"), zeilen))
    verkauf = " ".join(s.inner_text(".kachel[data-kachel='verkauf']").split())
    pruef("stille Sender: kein Signal statt alter Zahl", "Shopify: kein Signal seit 2 Tagen." in verkauf and "480 €" not in verkauf and "412 €" in verkauf, verkauf)
    pruef("stille Sender: Termine und Läufe ohne alte Werte", "Kein Signal seit 2 Tagen." in s.inner_text(".kachel[data-kachel='familie']") and "Turnen" not in s.inner_text(".kachel[data-kachel='familie']")
          and s.locator(".kachel[data-kachel='automatik'] .leuchte.ok").count() == 0 and not s.is_visible("#jetzt[data-art='versand']"))
    pruef("keine Skriptfehler (stille Sender)", not js_fehler, js_fehler)
    s.context.close()

    # ------------------------------------------------------------ Doppeltipp und feindliche Daten
    dateien, issues, lage, commits, geschlossene = daten()
    boese = "<img src=x onerror=window.boese=1>"
    issues += [
        {"number": 6, "title": "[3dmoll] Zweite Aufgabe " + boese, "labels": [{"name": "daniel"}], "html_url": "javascript:window.boese=1", "created_at": "2026-11-01T09:00:00Z", "updated_at": "2026-11-01T09:00:00Z"},
        {"number": 7, "title": "[geschaeft] " + "Donaudampfschifffahrtsgesellschaftskapitaensmuetze" * 3, "labels": [{"name": "daniel"}], "html_url": "https://x/7", "created_at": "2026-11-01T08:00:00Z", "updated_at": "2026-11-01T08:00:00Z"},
    ]
    dateien["WERKZEUGE.md"] += "\n## Haus\n\n| Werkzeug | Wofür | So nutzt du es | Status | Stand |\n| --- | --- | --- | --- | --- |\n| [" + boese + "](javascript:window.boese=1) | " + boese + " | – | läuft | – |\n"
    commits.insert(0, {"commit": {"message": "zaehlanlage: " + boese, "committer": {"date": "2026-11-10T07:50:00Z"}, "author": {"name": "x"}}})
    lang = "Donaudampfschifffahrtsgesellschaftskapitaensmuetze" * 3
    dateien["lager/bestand.md"] += f"| {boese} | {boese} | {boese} | {boese} | {lang} | {boese} | {boese} | 2026-11-01 | ? [{boese}](javascript:window.boese=1) |\n"
    dateien["lager/boese.md"] = "| Box | Was | Menge |\n| --- | --- | --- |\n| B777 | " + lang + " | " + lang + " |\n"
    lage["shop.json"] = lage["shop.json"].replace("Testbrett Eiche", boese).replace('"umsatz_eur": 480', '"umsatz_eur": 123456789.5')
    n = Nachbau(dateien, issues, None, commits, geschlossene)
    s, js_fehler = seite(b, n, adr, 360)
    anmelden(s)
    erste = s.inner_text("#jetzt-titel")
    s.evaluate("() => { const k = document.querySelector('#jetzt-tun'); k.click(); k.click(); }")
    s.wait_for_selector(".meldung-knopf"); s.wait_for_timeout(500)
    s.evaluate("document.querySelector('#jetzt-tun').click()")
    s.wait_for_timeout(400)
    pruef("Doppeltipp auf „Erledigt“ schließt nur eine Aufgabe", len(n.geschlossen) == 1 and s.inner_text("#jetzt-titel") != erste, n.geschlossen)
    s.wait_for_timeout(1400)
    pruef("danach sind die Knöpfe wieder frei", s.is_enabled("#jetzt-tun") and s.is_enabled("#jetzt-spaeter"))
    n.lage = lage
    s.click("#neu-laden"); s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')")
    for feld in ("verkauf", "familie", "geraete"):
        s.click(f"#tableau .melder[data-melder='{feld}']"); s.wait_for_timeout(100)
        pruef(f"feindliche Daten: Bereich {feld} passt in 360 px", passt_in_die_breite(s), s.evaluate("document.documentElement.scrollWidth"))
        s.click("#bereich-zurueck")
    s.click(".leiste button[data-ansicht='lager']"); s.wait_for_selector("#lager-boxen .box")
    pruef("größeres Lager: Boxen stehen erst zu", s.locator("#lager-boxen .box[open]").count() == 0)
    s.evaluate("document.querySelectorAll('#lager-boxen details').forEach((d) => { d.open = true; })")
    pruef("feindliche Daten: Lager zeigt sie als Text und passt in 360 px", boese in s.inner_text("#lager-boxen") and s.locator("#lager-boxen .box").count() == 5
          and s.locator("#lager-boxen img, #lager-boxen a").count() == 0 and passt_in_die_breite(s), s.evaluate("document.documentElement.scrollWidth"))
    s.screenshot(path="/tmp/app-lager-feindlich.png", full_page=True)
    s.click(".leiste button[data-ansicht='aufgaben']"); s.wait_for_selector("#aufgaben-liste li")
    pruef("feindliche Daten: kein Skript, kein Bild, kein javascript:-Link", s.evaluate("window.boese") is None and s.locator("main img").count() == 0
          and s.locator("a[href^='javascript']").count() == 0 and boese in s.inner_text("#aufgaben-liste") and passt_in_die_breite(s) and not js_fehler, js_fehler)
    s.context.close()

    # ------------------------------------------------------------ Lager an mehreren Orten: Kürzel vorn im Platz, Filter
    dateien, issues, lage, commits, geschlossene = daten()
    n = Nachbau(dateien, issues, lage, commits, geschlossene)
    s, js_fehler = seite(b, n, adr, 360)
    anmelden(s)
    s.click(".leiste button[data-ansicht='lager']"); s.wait_for_selector("#lager-boxen .box")
    eins = lambda t: " ".join(t.split())
    orte = lambda: s.locator("#lager-orte button").all_inner_texts()
    gedrueckt = lambda: s.locator("#lager-orte button[aria-pressed='true']").all_inner_texts()
    boxen = lambda: s.locator("#lager-boxen .box").evaluate_all("l => l.map(b => b.dataset.box)")
    def platz(box, text, meldung):
        s.locator(f"#lager-boxen .box[data-box='{box}'] .platz-aendern").click()
        s.fill("#lager-platz-feld", text); s.press("#lager-platz-feld", "Enter")
        s.wait_for_function("(t) => { const m = document.querySelector('#meldung'); return !m.hidden && m.textContent.includes(t); }", arg=meldung)
        s.wait_for_function("!document.querySelector('#lt-speichern').disabled")
    pruef("Orte: ohne Kürzel im Platz gibt es keinen Filter", not s.is_visible("#lager-orte") and orte() == [])
    platz("B001", "UL R1-2", "B001: Platz UL R1-2")
    pruef("Orte: das erste Kürzel bringt den Filter", s.is_visible("#lager-orte") and orte() == ["Alle", "UL", "ohne Ort"] and gedrueckt() == ["Alle"], orte())
    platz("B010", "NU R3-1", "B010: Platz NU R3-1")
    # Das Wort „Rückgängig“ selbst messen: ein gequetschter Knopf lässt es über den Rand des Kastens ragen.
    kasten = s.evaluate("""() => { const m = document.querySelector('#meldung').getBoundingClientRect(), k = document.querySelector('.meldung-knopf');
        const r = document.createRange(); r.selectNodeContents(k); const w = r.getBoundingClientRect();
        return [Math.round(m.left), Math.round(m.right), Math.round(w.right), window.innerWidth]; }""")
    pruef("Meldung mit „Rückgängig“ bleibt bei 360 px in ihrem Kasten und im Bild", kasten[2] <= kasten[1] and kasten[0] >= 0 and kasten[1] <= kasten[3], kasten)
    pruef("Orte: zweiter Ort, nach dem Alphabet", orte() == ["Alle", "NU", "UL", "ohne Ort"], orte())
    s.click("#lager-orte button[data-ort='UL']")
    pruef("Filter UL: nur die Boxen dort, Zahlen dazu", boxen() == ["B001"] and s.inner_text("#lager-stand") == "1 Box · 3 Teile" and gedrueckt() == ["UL"] and not s.is_visible("#lager-knapp"), (boxen(), s.inner_text("#lager-stand")))
    s.fill("#lager-suche", "test")
    pruef("Filter und Suche zusammen", boxen() == ["B001"] and s.inner_text("#lager-stand") == "3 Treffer in 1 Box", s.inner_text("#lager-stand"))
    s.fill("#lager-suche", "")
    s.click("#lager-orte button[data-ort='–']")
    pruef("Filter „ohne Ort“: Boxen ohne Kürzel", boxen() == ["B002"] and s.inner_text("#lager-stand") == "1 Box · 2 Teile · 1 ohne Platz" and s.inner_text("#lager-knapp-zahl") == "2", (boxen(), s.inner_text("#lager-stand")))
    pruef("Filter passt in 360 px", passt_in_die_breite(s))
    s.screenshot(path="/tmp/app-lager-orte.png")
    platz("B002", "nu 4", "B002: Platz NU 4")
    pruef("Orte: bekanntes Kürzel wird groß geschrieben", "| B002 | NU 4 | Sanitär | Testwinkel |" in n.dateien["lager/bestand.md"] and n.geschrieben.get("lager/bestand.md") == "lager: B002 steht jetzt auf NU 4 (App)")
    pruef("Orte: gibt es keine Box ohne Ort mehr, fällt der Filter auf „Alle“", orte() == ["Alle", "NU", "UL"] and gedrueckt() == ["Alle"] and boxen() == ["B001", "B002", "B010"], (orte(), gedrueckt()))
    s.click("#lager-orte button[data-ort='NU']")
    pruef("Filter NU", boxen() == ["B002", "B010"] and s.inner_text("#lager-stand") == "2 Boxen · 3 Teile")
    s.reload(); s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')")
    s.click(".leiste button[data-ansicht='lager']")
    pruef("Filter bleibt nach dem Neustart", gedrueckt() == ["NU"] and boxen() == ["B002", "B010"], (gedrueckt(), boxen()))
    s.click("#lager-neu"); s.fill("#lt-box", "B020")
    pruef("Neue Box bei gefiltertem Ort: der Ort ist vorgegeben", s.input_value("#lt-platz") == "NU ", repr(s.input_value("#lt-platz")))
    s.fill("#lt-box", "B001")
    pruef("Bekannte Box: ihr eigener Platz, nicht der gefilterte Ort", s.input_value("#lt-platz") == "UL R1-2")
    s.fill("#lt-box", "B020"); s.fill("#lt-was", "Testkiste")
    s.click("#lt-speichern"); s.wait_for_function("document.querySelector('#meldung').textContent.includes('Testkiste in B020 eingetragen.')")
    pruef("Neue Box steht am gefilterten Ort, Regal offen", n.dateien["lager/bestand.md"].endswith("| B020 | NU | – | Testkiste | – | 1 | – | 2026-11-10 | – |\n")
          and boxen() == ["B002", "B010", "B020"] and gedrueckt() == ["NU"] and eins(s.inner_text("#lager-boxen .box[data-box='B020'] > summary")) == "B020 NU 1", boxen())
    s.wait_for_function("!document.querySelector('#lt-speichern').disabled")
    s.click("#lager-neu"); s.fill("#lt-box", "B001"); s.fill("#lt-was", "Testanderswo")
    s.click("#lt-speichern"); s.wait_for_function("document.querySelector('#meldung').textContent.includes('Testanderswo in B001 eingetragen.')")
    pruef("Teil in eine Box an einem anderen Ort: Filter geht auf „Alle“, das Teil ist zu sehen", gedrueckt() == ["Alle"] and "Testanderswo" in s.inner_text("#lager-boxen") and not js_fehler, (gedrueckt(), js_fehler))
    s.context.close()

    # ------------------------------------------------------------ Lager ohne Liste: das erste Teil legt sie an
    dateien, issues, lage, commits, geschlossene = daten()
    del dateien["lager/bestand.md"]
    n = Nachbau(dateien, issues, lage, commits, geschlossene)
    s, js_fehler = seite(b, n, adr)
    anmelden(s)
    pruef("ohne Lagerliste: Werkstatt hat keine Zeile Lager", "Lager" not in s.inner_text(".kachel[data-kachel='werkstatt']"))
    s.click(".leiste button[data-ansicht='lager']")
    pruef("ohne Lagerliste: ruhiger Satz und der Knopf zum Eintragen", s.inner_text("#lager-leer") == "Noch nichts aufgenommen." and s.is_visible("#lager-neu") and s.inner_text("#lager-stand") == "")
    s.click("#lager-neu")
    pruef("ohne Lagerliste: erste Box ist B001", "Nächste freie Box: B001" in s.inner_text("#lt-hinweis"))
    s.fill("#lt-was", "Erstes Teil"); s.fill("#lt-box", "b1"); s.fill("#lt-platz", "R1-1")
    s.click("#lt-speichern"); s.wait_for_selector("#lager-boxen .box")
    neu = n.dateien.get("lager/bestand.md", "")
    pruef("ohne Lagerliste: die Datei entsteht mit Kopf und der einen Zeile", neu.startswith("# Lagerbestand\n") and "| Box | Platz | Zone | Was | Kenndaten | Menge | Für | Gesehen | Notiz |" in neu
          and neu.endswith("| B001 | R1-1 | – | Erstes Teil | – | 1 | – | 2026-11-10 | – |\n") and n.geschrieben.get("lager/bestand.md") == "lager: Erstes Teil in B001 aufgenommen (App)", neu)
    pruef("ohne Lagerliste: danach steht die Box da", s.inner_text("#lager-stand") == "1 Box · 1 Teil" and not js_fehler, (s.inner_text("#lager-stand"), js_fehler))
    s.context.close()

    # ------------------------------------------------------------ Breiten und großer Bildschirm
    for breite in (360, 412, 1280):
        dateien, issues, lage, commits, geschlossene = daten()
        n = Nachbau(dateien, issues, lage, commits, geschlossene)
        s, js_fehler = seite(b, n, adr, breite)
        anmelden(s)
        ok = passt_in_die_breite(s)
        s.click("#tableau .melder[data-melder='verkauf']"); ok = ok and passt_in_die_breite(s)
        s.click("#bereich-zurueck")
        s.click(".leiste button[data-ansicht='lager']"); s.wait_for_selector("#lager-boxen .box")
        s.locator("#lager-boxen .teil > summary").first.click(); ok = ok and passt_in_die_breite(s)
        # Ein langer Name bricht um, die Menge daneben bleibt in einer Zeile.
        hoehen = s.evaluate("""() => { const t = document.querySelector('#lager-boxen .teil .name'); t.textContent = 'Winkelschlüssel Innensechskant mit Kugelkopf und langem Schaft';
            const c = t.parentElement.querySelector('.chip'); return [c.getBoundingClientRect().height, parseFloat(getComputedStyle(c).lineHeight) || 20]; }""")
        pruef(f"Lager: langer Name zerdrückt die Menge nicht bei {breite} px", hoehen[0] <= hoehen[1] * 1.5, hoehen)
        # Breite des Wortes selbst messen: ein zu langes Wort ragt über sein Feld hinaus, ohne dass das Feld breiter wird.
        schrift = s.evaluate("""document.fonts.load('500 10px "Chakra Petch"').then((f) => f.length + ' Schrift geladen, ' + getComputedStyle(document.querySelector('.leiste button')).fontSize)""")
        leiste = s.evaluate("""[...document.querySelectorAll('.leiste button')].map((b) => {
            const t = [...b.childNodes].find((k) => k.nodeType === 3);
            if (!t) return [0, b.clientWidth];
            const r = document.createRange(); r.selectNodeContents(t);
            return [Math.ceil(r.getBoundingClientRect().width), b.clientWidth];
        })""")
        pruef(f"Leiste mit sechs Feldern: jedes Wort passt in sein Feld bei {breite} px", len(leiste) == 6 and all(w + 2 <= c for w, c in leiste), (leiste, schrift))
        s.screenshot(path=f"/tmp/app-lager-{breite}.png")
        s.locator("#lager-boxen .box[data-box='B001'] .platz-aendern").click(); ok = ok and passt_in_die_breite(s)
        s.screenshot(path=f"/tmp/app-lager-platz-{breite}.png")
        s.locator("#lager-boxen .platz-form .knopf.zweit").click()
        s.locator("#lager-boxen .teil[open] .aendern").first.click(); ok = ok and passt_in_die_breite(s)
        s.screenshot(path=f"/tmp/app-lagerteil-{breite}.png", full_page=True)
        s.click("#lt-zurueck")
        pruef(f"passt in {breite} px", ok and not js_fehler, js_fehler)
        if breite == 1280: s.screenshot(path="/tmp/app-zentrale-breit.png", full_page=True)
        s.context.close()
    b.close()
srv.shutdown()
print("\n" + ("ALLES GRÜN" if not fehler else f"{len(fehler)} Fehler"))
sys.exit(1 if fehler else 0)
