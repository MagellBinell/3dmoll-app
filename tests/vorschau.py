"""Vorschau der App mit dem echten Stand aus einem lokalen Klon von 3DMOLL: Bildschirmfotos, kein Zugriff auf GitHub.

    python tests/vorschau.py ~/Projekte/3dmoll [--lage ORDNER] [--aufgaben issues.json] [--logbuch commits.json]
                             [--jetzt 2026-12-29T09:30:00+01:00] [--breite 390] [--nach /tmp/vorschau]

- ``--lage``: Ordner mit den Dateien des Zweigs lage (z. B. aus ``werkzeuge/lage.py pruefen … --nach ORDNER``).
- ``--aufgaben``: offene Issues als JSON (``gh api 'repos/MagellBinell/3DMOLL/issues?state=open&per_page=100'``).
- ``--logbuch``: Commits als JSON (``gh api 'repos/MagellBinell/3DMOLL/commits?per_page=100'``).

Die Bilder enthalten echte Projektdaten: nie in dieses (öffentliche) Repo legen.
"""
import argparse, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nachbau import Nachbau, seite_ausliefern

HIER = Path(__file__).resolve().parent.parent
p = argparse.ArgumentParser()
p.add_argument("klon"); p.add_argument("--lage"); p.add_argument("--aufgaben"); p.add_argument("--logbuch")
p.add_argument("--jetzt"); p.add_argument("--breite", type=int, default=390); p.add_argument("--hoehe", type=int, default=844)
p.add_argument("--nach", default="/tmp/vorschau")
a = p.parse_args()

klon = Path(a.klon).expanduser()
dateien = {n: (klon / n).read_text(encoding="utf-8") for n in ("PROJEKTE.md", "WERKZEUGE.md", "GERAETE.md") if (klon / n).exists()}
for f in (klon / "projekte").glob("*.md"):
    dateien["projekte/" + f.name] = f.read_text(encoding="utf-8")
for f in (klon / "lager").glob("*.md"):
    dateien["lager/" + f.name] = f.read_text(encoding="utf-8")
lage = {f.name: f.read_text(encoding="utf-8") for f in Path(a.lage).glob("*.json")} if a.lage else None
lies = lambda pfad: json.loads(Path(pfad).read_text(encoding="utf-8")) if pfad else []
n = Nachbau(dateien, lies(a.aufgaben), lage, lies(a.logbuch), [])
aus = Path(a.nach); aus.mkdir(parents=True, exist_ok=True)

srv, adr = seite_ausliefern(HIER)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    k = b.new_context(viewport={"width": a.breite, "height": a.hoehe}, timezone_id="Europe/Berlin", locale="de-DE", device_scale_factor=2)
    s = k.new_page()
    if a.jetzt: s.clock.set_fixed_time(a.jetzt)
    fehler = []; s.on("pageerror", lambda e: fehler.append(str(e)))
    s.route("https://api.github.com/**", n.route)
    s.goto(adr)
    s.fill("#e-token", "test-token"); s.click("#e-speichern")
    s.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')")
    s.wait_for_timeout(3200)   # Meldung und Lampentest sind dann vorbei
    bild = lambda name, ganz=False: s.screenshot(path=str(aus / f"{name}.png"), full_page=ganz)
    bild("zentrale");
    s.evaluate("document.querySelector('.leiste').style.position = 'static'")   # für das lange Bild die Leiste ans Ende
    bild("zentrale-ganz", True)
    s.evaluate("document.querySelector('.leiste').style.position = ''")
    for feld in ("verkauf", "werkstatt", "automatik", "familie", "programme", "geraete"):
        s.click(f"#tableau .melder[data-melder='{feld}']"); s.wait_for_timeout(150)
        bild("bereich-" + feld, True)
        s.click("#bereich-zurueck")
    s.click(".kachel[data-kachel='logbuch'] .kachel-kopf"); bild("bereich-logbuch"); s.click("#bereich-zurueck")
    for reiter in ("aufgaben", "projekte", "lager", "werkzeuge", "neu"):
        s.click(f".leiste button[data-ansicht='{reiter}']"); s.wait_for_timeout(150); bild("reiter-" + reiter)
    s.click("#zu-einstellungen"); bild("einstellungen", True)
    breit = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Europe/Berlin", locale="de-DE")
    t = breit.new_page()
    if a.jetzt: t.clock.set_fixed_time(a.jetzt)
    t.route("https://api.github.com/**", n.route); t.goto(adr)
    t.fill("#e-token", "test-token"); t.click("#e-speichern")
    t.wait_for_function("document.querySelector('#lage-stand').textContent.startsWith('Stand')"); t.wait_for_timeout(3200)
    t.screenshot(path=str(aus / "zentrale-breit.png"))
    b.close()
srv.shutdown()
print("Bilder in", aus, "| Skriptfehler:", fehler or "keine", "| Anfragen:", len(n.anfragen))
