"""Klicktest der App gegen eine nachgebaute GitHub-API (kein echter Zugriff).

    python tests/oberflaeche.test.py

Die Uhr des Browsers steht auf 2026-11-10 09:00 (Berlin), dazu passen die Zeitpunkte in tests/fixtures/lage.
Bildschirmfotos landen in /tmp (app-*.png).
"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nachbau import Nachbau, seite_ausliefern

HIER = Path(__file__).resolve().parent.parent
FIX = HIER / "tests" / "fixtures"
JETZT = "2026-11-10T09:00:00+01:00"
OBEN = ("PROJEKTE.md", "WERKZEUGE.md", "GERAETE.md")


def daten():
    dateien = {n: (FIX / n).read_text(encoding="utf-8") for n in OBEN}
    for f in FIX.glob("*.md"):
        if f.name not in dateien:
            dateien["projekte/" + f.name] = f.read_text(encoding="utf-8")
    lage = {f.name: f.read_text(encoding="utf-8") for f in (FIX / "lage").glob("*.json")}
    issues = [
        {"number": 5, "title": "[3dmoll] Mem-Connector trennen", "labels": [{"name": "daniel"}], "html_url": "https://x/5", "created_at": "2026-11-01T10:00:00Z", "updated_at": "2026-11-02T10:00:00Z"},
        {"number": 9, "title": "[zaehlanlage] Inbetriebnahme Schritt 1", "labels": [{"name": "claude"}], "html_url": "https://x/9", "created_at": "2026-11-02T10:00:00Z", "updated_at": "2026-11-02T10:00:00Z"},
        {"number": 10, "title": "Setup", "labels": [], "html_url": "https://x/10", "created_at": "2026-11-02T10:00:00Z", "pull_request": {}},
    ]
    eintrag = lambda text, zeit: {"sha": "x", "commit": {"message": text, "committer": {"date": zeit}, "author": {"name": "Claude", "date": zeit}}}
    commits = [
        eintrag("zaehlanlage: Board getestet\n\nLange Beschreibung, die nicht gezeigt wird", "2026-11-10T07:30:00Z"),
        eintrag("lage: shop, laeufe (Lage-Lauf)", "2026-11-10T05:41:00Z"),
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


def seite(browser, nachbau, adr, breite=390):
    k = browser.new_context(viewport={"width": breite, "height": 800}, timezone_id="Europe/Berlin", locale="de-DE", device_scale_factor=2)
    s = k.new_page()
    s.clock.set_fixed_time(JETZT)
    js_fehler = []
    s.on("pageerror", lambda e: js_fehler.append(str(e)))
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
    pruef("Lage in Sätzen", all(t in zeilen for t in ["1 Bestellung wartet auf Versand.", "Heute 16:45 Turnen.", "1 Aufgabe wartet auf dich."]), zeilen)
    pruef("Stand mit Uhrzeit", s.inner_text("#lage-stand") == "Stand 09:00", s.inner_text("#lage-stand"))
    pruef("Jetzt: Versand zuerst", s.inner_text("#jetzt-kopf") == "Heute raus" and "1 Bestellung wartet auf Versand" in s.inner_text("#jetzt-titel")
          and "gestern" in s.inner_text("#jetzt-weil"), s.inner_text("#jetzt"))
    felder = {m.get_attribute("data-melder"): (" ".join(m.inner_text().split()), m.get_attribute("data-stufe")) for m in s.locator("#tableau .melder").all()}
    pruef("Tableau hat acht Felder", list(felder) == ["verkauf", "aufgaben", "werkstatt", "automatik", "projekte", "familie", "programme", "geraete"], list(felder))
    pruef("Feld Verkauf: Wochenumsatz, Achtung", felder["verkauf"] == ("412 € Verkauf", "achtung"), felder["verkauf"])
    pruef("Feld Aufgaben: eine für mich", felder["aufgaben"][0] == "1 Aufgaben", felder["aufgaben"])
    pruef("Feld Läufe: 1 von 2", felder["automatik"][0] == "1/2 Läufe", felder["automatik"])
    pruef("Feld Projekte: 4 aktiv", felder["projekte"][0] == "4 aktiv Projekte", felder["projekte"])
    pruef("Feld Familie: nächster Termin heute", felder["familie"][0] == "16:45 Familie", felder["familie"])
    pruef("Wartet auf dich: die Aufgabe für mich", s.locator("#wartet-liste li").count() == 1 and "Mem-Connector" in s.inner_text("#wartet-liste"))
    k = lambda name: " ".join(s.inner_text(f".kachel[data-kachel='{name}']").split())
    pruef("Kachel Verkauf: Etsy-Woche und Shopify", all(t in k("verkauf") for t in ["Etsy, Woche bis 9.11.", "412 €", "Vorwoche 350 €", "1,7 % kaufen", "Shopify, 30 Tage", "480 € · 9 Bestellungen", "1 offen", "Testbrett Eiche", "noch 2", "Stand 06:41"]), k("verkauf"))
    pruef("Kachel Läufe: nächster Lauf aus dem Sender", all(t in k("automatik") for t in ["Montagslauf", "zuletzt gestern 19:00 gelaufen", "Mo 16.11. 19:00"]), k("automatik"))
    pruef("Kachel Familie: Termine der Reihe nach", all(t in k("familie") for t in ["Ferien", "läuft", "Turnen", "heute 16:45", "Geburtstag", "morgen"]), k("familie"))
    pruef("Kachel Logbuch: ohne Lage-Commits und Merges", "Board getestet" in k("logbuch") and "Regeln ergänzt" in k("logbuch") and "Merge" not in k("logbuch") and "Lage-Lauf" not in k("logbuch")
          and "3 Änderungen in 7 Tagen" in k("logbuch"), k("logbuch"))
    pruef("Kachel Werkstatt: Maschinen aus GERAETE.md", all(t in k("werkstatt") for t in ["Portalfräse", "Testdrucker P1", "Laser A5"]), k("werkstatt"))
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
    pruef("keine Skriptfehler (mit Sendern)", not js_fehler, js_fehler)
    pruef("nur api.github.com gefragt", all(p.startswith("/repos/MagellBinell/3DMOLL") for _, p in n.anfragen))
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
          and "Noch kein Sender für Termine" in s.inner_text(".kachel[data-kachel='familie']") and s.locator(".melder[data-stufe='fehler'], .melder[data-stufe='achtung']").count() == 0)
    pruef("ohne Sender: Läufe aus WERKZEUGE.md mit nächstem Termin", "Montagslauf" in s.inner_text(".kachel[data-kachel='automatik']") and "Mo 16.11. 19:00" in s.inner_text(".kachel[data-kachel='automatik']"), s.inner_text(".kachel[data-kachel='automatik']"))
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
    n.aus = False

    # Schlüssel entfernen räumt alles weg
    s.click("#zu-einstellungen"); s.click("#e-loeschen")
    pruef("Schlüssel entfernen leert den Zwischenspeicher", s.evaluate("Object.keys(localStorage).filter(k => k.startsWith('3dmoll-')).length") == 0)
    pruef("keine Skriptfehler (ohne Sender)", not js_fehler, js_fehler)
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
        pruef(f"passt in {breite} px", ok and not js_fehler, js_fehler)
        if breite == 1280: s.screenshot(path="/tmp/app-zentrale-breit.png", full_page=True)
        s.context.close()
    b.close()
srv.shutdown()
print("\n" + ("ALLES GRÜN" if not fehler else f"{len(fehler)} Fehler"))
sys.exit(1 if fehler else 0)
