/* Zeichen der Zentrale: feste Inline-SVGs, im Code hinterlegt (nichts davon kommt aus Daten).
   Raster 24 × 24, nur Linien, Strichstärke kommt aus dem CSS. */
(function (wurzel) {
  'use strict';

  const p = (d) => ['path', { d }];
  const k = (cx, cy, r) => ['circle', { cx, cy, r }];
  const r = (x, y, width, height, rx) => ['rect', { x, y, width, height, rx: rx || 0 }];

  const ZEICHEN = {
    /* Leiste und Bedienung */
    zentrale: [k(12, 12, 2.4), ['ellipse', { cx: 12, cy: 12, rx: 9.5, ry: 4.2, transform: 'rotate(-28 12 12)' }], k(19.2, 6.6, 1.1)],
    aufgaben: [r(4, 4, 16, 16, 3.5), p('M8.4 12.3l2.5 2.5 4.7-5.2')],
    projekte: [p('M12 4l8 4-8 4-8-4z'), p('M4 12l8 4 8-4'), p('M4 16l8 4 8-4')],
    werkzeuge: [r(4, 4, 7, 7, 1.6), r(13, 4, 7, 7, 1.6), r(4, 13, 7, 7, 1.6), p('M16.5 14v5M14 16.5h5')],
    plus: [p('M12 5v14M5 12h14')],
    laden: [p('M19 12a7 7 0 1 1-2.05-4.95'), p('M19.2 4.6v4.2H15')],
    regler: [p('M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20'), k(15, 7.5, 2.4), k(9, 16.5, 2.4)],
    weiter: [p('M9.5 6l6 6-6 6')],
    zurueck: [p('M14.5 6l-6 6 6 6')],
    extern: [p('M14 5h5v5'), p('M19 5l-8.5 8.5'), p('M11 7H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-4')],
    suche: [k(11, 11, 6), p('M15.6 15.6L20 20')],
    lager: [p('M4 3.5v17M20 3.5v17'), p('M4 10.5h16M4 19h16'), r(7, 5.5, 5, 5, 0.8), r(11.5, 13.5, 5.5, 5.5, 0.8)],

    /* Bereiche */
    verkauf: [p('M6 8.5h12l1 11.5H5z'), p('M9 8.5V7a3 3 0 0 1 6 0v1.5')],
    werkstatt: [p('M14.6 6.2a4.2 4.2 0 0 0-5.3 5.3L3.8 17l3.2 3.2 5.5-5.5a4.2 4.2 0 0 0 5.3-5.3l-2.7 2.7-2.4-.7-.7-2.4z')],
    programme: [r(3, 5, 18, 14, 2.5), p('M3 9.5h18'), p('M6.3 7.3h.01M9 7.3h.01')],
    familie: [p('M3.5 11.5L12 4l8.5 7.5'), p('M6 10v10h12V10'), p('M10 20v-5.5h4V20')],
    automatik: [p('M20 12a8 8 0 0 1-14.2 5'), p('M4 12a8 8 0 0 1 14.2-5'), p('M18.6 3.2V7h-3.8'), p('M5.4 20.8V17h3.8')],
    geraete: [r(3, 4.5, 18, 12, 2.2), p('M8.5 20h7M12 16.5V20')],
    logbuch: [p('M7 3.5h10.5a1 1 0 0 1 1 1v16H7.5a2.5 2.5 0 0 1 0-5H18.5'), p('M9.5 8h5.5M9.5 11.5h5.5')],
    paket: [p('M12 3l8 4.5v9L12 21l-8-4.5v-9z'), p('M4 7.5l8 4.5 8-4.5'), p('M12 12v9')],
    kalender: [r(4, 5, 16, 15, 2.5), p('M4 10h16M8.5 3v4M15.5 3v4')],
    uhr: [k(12, 12, 8.5), p('M12 7.5V12l3 2')],
    claude: [p('M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z'), p('M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z')],
    person: [k(12, 8.2, 3.7), p('M5 20a7 7 0 0 1 14 0')],
    funk: [p('M4.5 10.2a11 11 0 0 1 15 0'), p('M7.6 13.5a6.5 6.5 0 0 1 8.8 0'), p('M12 17.4v.01')],

    /* Maschinen */
    fraese: [p('M3 20h18'), p('M5.5 20V6.5h13V20'), p('M12 6.5v5.5'), p('M10 12h4v2.2L12 17l-2-2.8z')],
    drucker: [p('M3 20.5h18'), p('M5.5 20.5v-16h13v16'), p('M10 8h4v2.6l-2 2.2-2-2.2z'), p('M8.5 17h7M9.5 14.6h5')],
    laser: [r(9, 3, 6, 5, 1.2), p('M12 8v7.5'), p('M8.4 19l2.1-2.1M15.6 19l-2.1-2.1M12 20.5V18'), p('M4 21.5h16')],
    resin: [p('M12 3.5c3 4 5.5 6.9 5.5 10.1a5.5 5.5 0 0 1-11 0c0-3.2 2.5-6.1 5.5-10.1z'), p('M9.5 14a2.5 2.5 0 0 0 2.5 2.5')],
    presse: [p('M6 4h12M12 4v6'), r(8, 10, 8, 4, 0.8), p('M9.5 14v6M14.5 14v6M5 20h14')],
    maschine: [k(12, 12, 5.6), k(12, 12, 2), p('M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3M5.4 5.4l2.1 2.1M16.5 16.5l2.1 2.1M5.4 18.6l2.1-2.1M16.5 7.5l2.1-2.1')],

    /* Geräte */
    handy: [r(7, 3, 10, 18, 2.4), p('M10.8 17.6h2.4')],
    laptop: [r(5, 5.5, 14, 10, 1.6), p('M2.8 19h18.4')],
    rechner: [r(3.5, 7, 17, 10, 2.2), p('M7.5 12h.01M11 12h6')],
    steuerung: [r(4, 6, 16, 12, 1.6), p('M8 6V3.5M12 6V3.5M16 6V3.5M8 20.5V18M12 20.5V18M16 20.5V18'), p('M8 10.5h8M8 13.8h4')],
    netz: [p('M4.5 10.2a11 11 0 0 1 15 0'), p('M7.6 13.5a6.5 6.5 0 0 1 8.8 0'), p('M12 17.4v.01')],

    /* Zustand: zusätzlich zur Farbe, damit nie nur die Farbe spricht */
    ok: [p('M5.5 12.5l4.2 4.2 8.8-9.4')],
    achtung: [p('M12 4.2l8.6 15.3H3.4z'), p('M12 10v4.4M12 17v.01')],
    fehler: [p('M6.5 6.5l11 11M17.5 6.5l-11 11')],
    ruht: [p('M9 6.5v11M15 6.5v11')],
    unbekannt: [p('M9.3 9.2a2.8 2.8 0 1 1 4.3 2.4c-.9.6-1.6 1.2-1.6 2.4'), p('M12 17.4v.01')],
    idee: [p('M9.5 17.5h5M10.3 20.3h3.4'), p('M12 3.7a5.8 5.8 0 0 0-3.4 10.5c.6.5.9 1.1.9 1.8h5c0-.7.3-1.3.9-1.8A5.8 5.8 0 0 0 12 3.7z')],
  };

  const NS = 'http://www.w3.org/2000/svg';

  /* Baut ein <svg>. Unbekannte Namen ergeben das Zeichen „maschine“ bzw. bei Zuständen „unbekannt“. */
  function zeichen(name, klasse) {
    const teile = ZEICHEN[name] || ZEICHEN.unbekannt;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'zeichen' + (klasse ? ' ' + klasse : ''));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    teile.forEach(([art, attr]) => {
      const e = document.createElementNS(NS, art);
      Object.entries(attr).forEach(([a, v]) => e.setAttribute(a, String(v)));
      svg.append(e);
    });
    return svg;
  }

  const ZEICHNER = { zeichen, namen: Object.keys(ZEICHEN) };
  if (typeof module !== 'undefined' && module.exports) module.exports = ZEICHNER;
  else wurzel.ZEICHNER = ZEICHNER;
})(typeof window !== 'undefined' ? window : globalThis);
