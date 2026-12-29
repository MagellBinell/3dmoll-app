#!/usr/bin/env python3
"""Baut das App-Symbol der Zentrale aus logo.png.

Motiv: der 3DMOLL-Schriftzug über der Lichtkante eines Planeten, wie das Sichtfenster der Zentrale.

    python3 werkzeuge/symbol.py            # schreibt icon.svg und die PNGs neu
    python3 werkzeuge/symbol.py --nur-svg  # nur icon.svg (braucht kein Playwright)

Zwei Formen:
  frei     (icon-192.png, icon-512.png, icon.svg): abgerundetes Quadrat, Ecken durchsichtig.
  randlos  (icon-randlos-192.png, icon-randlos-512.png): volle Fläche, alles Wichtige im inneren Kreis
           (80 % Durchmesser). Android schneidet daraus seine eigene Form (im Manifest „maskable“).

Das Skript trägt hinter jede Symbol-Adresse in manifest.webmanifest und index.html die Prüfsumme der Datei ein
(icon-192.png?v=1a2b3c4d). Grund: Chrome behandelt eine Symbol-Adresse seit Fassung 144 als unveränderlich und
tauscht ein installiertes Symbol nur, wenn sich die Adresse ändert. Ändert sich das Bild nicht, bleibt die Adresse
gleich und Chrome baut die App nicht unnötig neu. `--adressen` trägt nur die Prüfsummen nach, ohne neu zu zeichnen.
"""
import base64
import hashlib
import io
import json
import re
import sys
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
KANTE = "#dce8ff"      # wie --kante in app.css
SCHEIN = "#7fb2ff"     # wie --akzent / --schein

# Feste Sterne (x, y, Radius, Deckkraft) auf 512 × 512. Fest, damit das Symbol bei jedem Bau gleich ist.
STERNE = [(58, 74, 1.6, .75), (118, 138, 1.1, .5), (176, 52, 1.3, .6), (243, 96, 1.0, .45), (322, 61, 1.7, .8),
          (391, 118, 1.2, .55), (447, 70, 1.4, .65), (484, 128, 1.0, .45), (30, 132, 1.0, .4), (452, 262, 1.1, .45),
          (44, 282, 1.3, .5), (486, 318, 1.1, .45), (150, 296, 0.9, .35), (232, 272, 0.8, .3)]


def svg(randlos):
    logo = base64.b64encode((WURZEL / "logo.png").read_bytes()).decode()
    # Schriftzug: 402 × 72. Randlos schmaler, damit er im sicheren Kreis bleibt.
    breite = 330 if randlos else 388
    hoehe = breite * 72 / 402
    lx, ly = (512 - breite) / 2, (196 if randlos else 190) - hoehe / 2
    # Planet: großer Kreis, dessen Scheitel knapp unter dem Schriftzug liegt.
    r = 640
    scheitel = 322 if randlos else 330
    cy = scheitel + r
    sx = 352                                    # hier geht das Licht auf
    sy = cy - (r * r - (sx - 256) ** 2) ** .5
    sterne = "".join(f'<circle cx="{x}" cy="{y}" r="{rad}" fill="#fff" opacity="{o}"/>' for x, y, rad, o in STERNE)
    rahmen = '' if randlos else '<clipPath id="form"><rect width="512" height="512" rx="112"/></clipPath>'
    gruppe = '<g>' if randlos else '<g clip-path="url(#form)">'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
{rahmen}
<radialGradient id="dunst" gradientUnits="userSpaceOnUse" cx="256" cy="{cy}" r="{r + 150}">
<stop offset="{r / (r + 150):.4f}" stop-color="{SCHEIN}" stop-opacity=".46"/>
<stop offset="{(r + 46) / (r + 150):.4f}" stop-color="{SCHEIN}" stop-opacity=".13"/>
<stop offset="1" stop-color="{SCHEIN}" stop-opacity="0"/>
</radialGradient>
<radialGradient id="kugel" gradientUnits="userSpaceOnUse" cx="256" cy="{cy}" r="{r}">
<stop offset=".80" stop-color="#03060a"/><stop offset=".975" stop-color="#0a1422"/><stop offset="1" stop-color="#16263c"/>
</radialGradient>
<radialGradient id="aufgang" gradientUnits="userSpaceOnUse" cx="{sx}" cy="{sy:.1f}" r="120">
<stop offset="0" stop-color="#fff"/><stop offset=".07" stop-color="{KANTE}" stop-opacity=".95"/>
<stop offset=".2" stop-color="{SCHEIN}" stop-opacity=".5"/><stop offset=".4" stop-color="{SCHEIN}" stop-opacity=".2"/>
<stop offset=".65" stop-color="{SCHEIN}" stop-opacity=".06"/><stop offset="1" stop-color="{SCHEIN}" stop-opacity="0"/>
</radialGradient>
<linearGradient id="kante" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="0">
<stop offset="0" stop-color="{SCHEIN}" stop-opacity=".55"/><stop offset=".45" stop-color="{KANTE}"/>
<stop offset="{sx / 512:.3f}" stop-color="#fff"/><stop offset="1" stop-color="{SCHEIN}" stop-opacity=".7"/>
</linearGradient>
<linearGradient id="strahl" gradientUnits="userSpaceOnUse" x1="{sx - 64}" y1="0" x2="{sx + 64}" y2="0">
<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/>
<stop offset="1" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
<linearGradient id="strahl2" gradientUnits="userSpaceOnUse" x1="0" y1="{sy - 30:.1f}" x2="0" y2="{sy + 30:.1f}">
<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/>
<stop offset="1" stop-color="#fff" stop-opacity="0"/>
</linearGradient>
<filter id="weich" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>
{gruppe}
<rect width="512" height="512" fill="#000"/>
{sterne}
<circle cx="256" cy="{cy}" r="{r + 150}" fill="url(#dunst)"/>
<circle cx="{sx}" cy="{sy:.1f}" r="120" fill="url(#aufgang)"/>
<circle cx="256" cy="{cy}" r="{r}" fill="url(#kugel)"/>
<circle cx="256" cy="{cy}" r="{r}" fill="none" stroke="{SCHEIN}" stroke-width="18" opacity=".6" filter="url(#weich)"/>
<circle cx="256" cy="{cy}" r="{r}" fill="none" stroke="url(#kante)" stroke-width="5.5"/>
<rect x="{sx - 64}" y="{sy - 1.3:.1f}" width="128" height="2.6" rx="1.3" fill="url(#strahl)"/>
<rect x="{sx - 1.1:.1f}" y="{sy - 30:.1f}" width="2.2" height="60" rx="1.1" fill="url(#strahl2)"/>
<circle cx="{sx}" cy="{sy:.1f}" r="7.5" fill="#fff"/>
<image x="{lx:.1f}" y="{ly:.1f}" width="{breite}" height="{hoehe:.1f}" href="data:image/png;base64,{logo}"/>
</g>
</svg>
'''


def png(quelle, kante):
    """SVG im Browser zeichnen (doppelte Größe) und sauber verkleinern."""
    from playwright.sync_api import sync_playwright
    from PIL import Image
    with sync_playwright() as p:
        b = p.chromium.launch()
        s = b.new_page(viewport={"width": 1024, "height": 1024})
        s.set_content('<style>html,body{margin:0;background:transparent}svg{display:block;width:1024px;height:1024px}</style>' + quelle)
        s.wait_for_timeout(200)
        roh = s.screenshot(omit_background=True)
        b.close()
    bild = Image.open(io.BytesIO(roh)).convert("RGBA").resize((kante, kante), Image.LANCZOS)
    return bild


def pruefsumme(name):
    return hashlib.sha256((WURZEL / name).read_bytes()).hexdigest()[:8]


def adressen():
    """Prüfsumme hinter jede Symbol-Adresse in Manifest und Seite schreiben."""
    pfad = WURZEL / "manifest.webmanifest"
    text = pfad.read_text(encoding="utf-8")
    for eintrag in json.loads(text)["icons"]:
        name = eintrag["src"].split("?")[0]
        text = text.replace('"src": "' + eintrag["src"] + '"', '"src": "' + name + "?v=" + pruefsumme(name) + '"')
    pfad.write_text(text, encoding="utf-8")
    pfad = WURZEL / "index.html"
    text = pfad.read_text(encoding="utf-8")
    text = re.sub(r'(<link rel="(?:icon|apple-touch-icon)" href=")([^"?]+)(?:\?v=[0-9a-f]+)?"',
                  lambda m: m.group(1) + m.group(2) + "?v=" + pruefsumme(m.group(2)) + '"', text)
    pfad.write_text(text, encoding="utf-8")


def main():
    if "--adressen" in sys.argv:
        return adressen()
    frei, randlos = svg(False), svg(True)
    (WURZEL / "icon.svg").write_text(frei, encoding="utf-8")
    if "--nur-svg" in sys.argv:
        return adressen()
    for name, quelle, kante in (("icon-512.png", frei, 512), ("icon-192.png", frei, 192),
                                ("icon-randlos-512.png", randlos, 512), ("icon-randlos-192.png", randlos, 192)):
        bild = png(quelle, kante)
        if "randlos" in name:
            bild = bild.convert("RGB")          # volle Fläche, ohne Durchsicht
        bild.save(WURZEL / name, optimize=True)
        print(name, bild.size)
    adressen()


if __name__ == "__main__":
    main()
