/* Reine Logik ohne Browser: PROJEKTE.md, Projektdateien und die Lagerliste lesen und ändern.
   Läuft im Browser (global LOGIK) und in Node (Tests). */
(function (wurzel) {
  'use strict';

  const STATUS = ['aktiv', 'idee', 'ruht', 'fertig'];

  function klartext(s) {
    return String(s || '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/`/g, '').replace(/\*\*/g, '')
      .replace(/\s+/g, ' ').trim();
  }

  /* Eine Zeile der Projekttabelle: | [name](projekte/name.md) | bereich | status | code | live | stand | zuletzt | */
  const ZEILE = /^\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|(.*)\|\s*$/;
  /* Nur Dateien im Ordner projekte: der Pfad geht an die GitHub-API, auch zum Schreiben. Alles andere wird übergangen. */
  const PROJEKTDATEI = /^projekte\/[\w.-]+\.md$/;

  function projekteLesen(md) {
    const teil = md.split('\n## Archiv')[0];
    const aus = [];
    teil.split('\n').forEach((z, i) => {
      const m = z.match(ZEILE);
      if (!m || !PROJEKTDATEI.test(m[2])) return;
      const spalten = m[3].split('|').map((t) => t.trim());
      if (spalten.length < 6) return;
      aus.push({
        projekt: m[1], datei: m[2], zeile: i,
        bereich: klartext(spalten[0]), status: klartext(spalten[1]),
        code: klartext(spalten[2]), live: klartext(spalten[3]),
        standIn: klartext(spalten[4]), zuletzt: klartext(spalten[5]),
      });
    });
    return aus;
  }

  /* Status und Datum einer Zeile ersetzen, alles andere bleibt Zeichen für Zeichen stehen. */
  function projektZeileSetzen(md, projekt, { status, zuletzt }) {
    const zeilen = md.split('\n');
    let gefunden = false;
    for (let i = 0; i < zeilen.length; i++) {
      const m = zeilen[i].match(ZEILE);
      if (!m || m[1] !== projekt) continue;
      const spalten = m[3].split('|');
      if (status) spalten[1] = ' ' + status + ' ';
      if (zuletzt) spalten[5] = ' ' + zuletzt + ' ';
      zeilen[i] = '| [' + m[1] + '](' + m[2] + ') |' + spalten.join('|') + '|';
      gefunden = true;
      break;
    }
    if (!gefunden) throw new Error('Projekt ' + projekt + ' steht nicht in PROJEKTE.md.');
    return zeilen.join('\n');
  }

  /* Abschnitte einer Projektdatei: { titel: [zeilen] } in Reihenfolge. */
  function abschnitte(md) {
    const aus = [];
    let akt = { titel: '', zeilen: [] };
    md.split('\n').forEach((z) => {
      if (z.startsWith('## ')) { aus.push(akt); akt = { titel: z.slice(3).trim(), zeilen: [] }; }
      else akt.zeilen.push(z);
    });
    aus.push(akt);
    return aus;
  }

  function punkte(zeilen) {
    const aus = [];
    zeilen.forEach((z) => {
      if (/^\s*- /.test(z)) aus.push(z.replace(/^\s*- /, '').trim());
      else if (/^\s{2,}\S/.test(z) && aus.length) aus[aus.length - 1] += ' ' + z.trim();
    });
    return aus;
  }

  function projektDateiLesen(md) {
    const ab = abschnitte(md);
    const kopf = ab[0].zeilen.join('\n');
    const titel = (kopf.match(/^# (.+)$/m) || [])[1] || '';
    const ziel = ab.find((a) => a.titel.toLowerCase().startsWith('ziel'));
    const finde = (name) => {
      const a = ab.find((x) => x.titel.toLowerCase().startsWith(name));
      return a ? punkte(a.zeilen) : [];
    };
    return {
      titel,
      ziel: ziel ? ziel.zeilen.join(' ').replace(/\s+/g, ' ').trim() : '',
      stand: finde('stand'),
      offen: finde('offene punkte'),
      naechster: finde('nächster schritt'),
    };
  }

  /* „Nächster Schritt" ersetzen; fehlt der Abschnitt, kommt er vor „Quellen" oder ans Ende. */
  function naechsterSchrittSetzen(md, text) {
    const neu = text.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => '- ' + t.replace(/^- /, ''));
    const zeilen = md.split('\n');
    const start = zeilen.findIndex((z) => /^## Nächster Schritt/.test(z));
    if (start < 0) {
      const quellen = zeilen.findIndex((z) => /^## Quellen/.test(z));
      const block = ['## Nächster Schritt', '', ...neu, ''];
      if (quellen < 0) return md.replace(/\s*$/, '') + '\n\n' + block.join('\n');
      zeilen.splice(quellen, 0, ...block);
      return zeilen.join('\n');
    }
    let ende = zeilen.findIndex((z, i) => i > start && z.startsWith('## '));
    if (ende < 0) ende = zeilen.length;
    const danach = zeilen.slice(ende);
    return [...zeilen.slice(0, start + 1), '', ...neu, '', ...danach].join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s*$/, '\n');
  }

  /* Kopfzeile „Status: x · Zuletzt: y" der Projektdatei nachziehen. */
  function kopfSetzen(md, { status, zuletzt }) {
    let s = md;
    if (status) s = s.replace(/(Status: )[^·\n]+/, '$1' + status + ' ');
    if (zuletzt) s = s.replace(/(Zuletzt: )[^·\n]+/, '$1' + zuletzt);
    return s.replace(/ +·/g, ' ·');
  }

  /* Link aus einer Zelle: nur https, Pfade im Repo 3DMOLL werden zu GitHub-Adressen. */
  function linkAus(s) {
    const m = String(s || '').match(/\[[^\]]+\]\(([^)\s]+)\)/);
    if (!m) return '';
    const u = m[1];
    if (/^https:\/\//.test(u)) return u;
    if (/^[\w./-]+\.md(#[\w-]*)?$/.test(u) && !u.includes('..')) return 'https://github.com/MagellBinell/3DMOLL/blob/main/' + u.replace(/^\.\//, '');
    return '';
  }

  /* WERKZEUGE.md: je Abschnitt eine Tabelle | Werkzeug | Wofür | So nutzt du es | Status | Stand |.
     „Doppelt oder unklar" kommt als Liste zurück. */
  function werkzeugeLesen(md) {
    const bereiche = [], klaeren = [];
    let akt = null, istKlaeren = false;
    String(md || '').split('\n').forEach((z) => {
      if (z.startsWith('## ')) {
        const titel = z.slice(3).trim();
        istKlaeren = /^doppelt/i.test(titel);
        akt = { titel, eintraege: [], notizen: [] };
        if (!istKlaeren) bereiche.push(akt);
        return;
      }
      if (!akt) return;
      const s = z.trim();
      if (istKlaeren) { if (/^- /.test(s)) klaeren.push(klartext(s.slice(2))); return; }
      if (s.startsWith('|')) {
        const zellen = s.replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => x.trim());
        if (zellen.length < 5 || /^:?-{3,}:?$/.test(zellen[0]) || zellen[0] === 'Werkzeug') return;
        akt.eintraege.push({
          name: klartext(zellen[0]), link: linkAus(zellen[0]), wofuer: klartext(zellen[1]),
          nutzung: klartext(zellen[2]), status: klartext(zellen[3]).toLowerCase(), stand: klartext(zellen[4]),
        });
      } else if (s) akt.notizen.push(klartext(s));
    });
    return { bereiche: bereiche.filter((b) => b.eintraege.length), klaeren };
  }

  /* ---------- Tabellen allgemein (GERAETE.md und andere) ---------- */

  function zellen(zeile) {
    return String(zeile).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => x.trim());
  }

  /* Alle Tabellen einer Markdown-Datei: [{ titel, kopf, zeilen: [{ roh, text, link }] }].
     titel ist die letzte Überschrift (## oder ###) vor der Tabelle. */
  function tabellenLesen(md) {
    const aus = [];
    let titel = '', akt = null;
    String(md || '').split('\n').forEach((z) => {
      if (/^#{2,3} /.test(z)) { titel = z.replace(/^#+ /, '').trim(); akt = null; return; }
      const s = z.trim();
      if (!s.startsWith('|')) { akt = null; return; }
      const c = zellen(s);
      if (!akt) { akt = { titel, kopf: c.map(klartext), zeilen: [] }; aus.push(akt); return; }
      if (c.every((x) => /^:?-{3,}:?$/.test(x))) return;
      akt.zeilen.push({ roh: c, text: c.map(klartext), link: c.map(linkAus) });
    });
    return aus.filter((t) => t.zeilen.length);
  }

  /* Wozu eine Maschine oder ein Gerät zählt: bestimmt nur das Symbol. */
  function maschinenArt(name) {
    const n = String(name || '').toLowerCase();
    if (/fräse|fraese|cnc/.test(n)) return 'fraese';
    if (/laser|atomstack/.test(n)) return 'laser';
    if (/photon|resin|harz/.test(n)) return 'resin';
    if (/bambu|prusa|3d-druck|drucker/.test(n)) return 'drucker';
    if (/spritzguss|presse/.test(n)) return 'presse';
    return 'maschine';
  }
  function geraetArt(name) {
    const n = String(name || '').toLowerCase();
    if (/handy|telefon|smartphone/.test(n)) return 'handy';
    if (/laptop|notebook/.test(n)) return 'laptop';
    if (/logo!|sps|steuerung/.test(n)) return 'steuerung';
    if (/fritz|router/.test(n)) return 'netz';
    return 'rechner';
  }

  /* „Name (Zusatz)“ trennen; ohne Klammer bleibt alles Name. */
  function nameTeilen(s) {
    const m = String(s || '').match(/^(.*?)\s*\((.*)\)\s*$/);
    return m && m[1] ? { name: m[1].trim(), zusatz: m[2].trim() } : { name: String(s || '').trim(), zusatz: '' };
  }

  /* GERAETE.md: Geräte (zum Arbeiten und eigenständige), Maschinen, Konten. Spalten werden am Kopf erkannt. */
  function geraeteLesen(md) {
    const tab = tabellenLesen(md);
    const spalte = (t, ...anfaenge) => t.kopf.findIndex((k) => anfaenge.some((a) => k.toLowerCase().startsWith(a)));
    const strich = (x) => (!x || x === '–' || x === '-' ? '' : x);
    const aus = { geraete: [], maschinen: [], dienste: [] };
    tab.forEach((t) => {
      const titel = t.titel.toLowerCase();
      const iProjekt = spalte(t, 'projekt');
      if (titel.startsWith('geräte')) {
        const iName = spalte(t, 'gerät'), iRolle = spalte(t, 'rolle', 'aufgabe'), iHinweis = spalte(t, 'besonderheiten', 'hinweis');
        if (iName < 0) return;
        t.zeilen.forEach((z) => {
          const n = nameTeilen(z.text[iName]);
          aus.geraete.push({
            name: n.name, zusatz: n.zusatz, art: geraetArt(z.text[iName]), eigen: titel.includes('eigenständig'),
            rolle: strich(z.text[iRolle]), hinweis: strich(z.text[iHinweis]), projekt: iProjekt < 0 ? '' : strich(z.text[iProjekt]),
          });
        });
      } else if (titel.startsWith('maschinen')) {
        const iName = spalte(t, 'maschine'), iDaten = spalte(t, 'daten');
        if (iName < 0) return;
        t.zeilen.forEach((z) => {
          const n = nameTeilen(z.text[iName]);
          aus.maschinen.push({
            name: n.name, art: maschinenArt(z.text[iName]),
            daten: [n.zusatz, strich(z.text[iDaten])].filter(Boolean).join('. '),
            projekt: iProjekt < 0 ? '' : strich(z.text[iProjekt]),
          });
        });
      } else if (titel.startsWith('konten')) {
        const iName = spalte(t, 'dienst'), iWofuer = spalte(t, 'wofür'), iHinweis = spalte(t, 'hinweis');
        if (iName < 0) return;
        t.zeilen.forEach((z) => aus.dienste.push({ name: z.text[iName], wofuer: strich(z.text[iWofuer]), hinweis: strich(z.text[iHinweis]) }));
      }
    });
    return aus;
  }

  /* ---------- Feste Läufe: Zeitplan und letzter Stand aus den Texten in WERKZEUGE.md ---------- */

  const TAGE = { so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6 };
  const TAG_KURZ = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

  /* Spalte „So nutzt du es“ eines Laufs, z. B. „automatisch Mo und Do 18:46, Cloud“.
     art: zeitplan | intervall | dauernd | einmalig | '' (nicht erkannt). tage: null = täglich. */
  function laufPlanLesen(nutzung) {
    const s = String(nutzung || '');
    const klein = s.toLowerCase();
    const zeiten = (s.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g) || []).map((z) => z.padStart(5, '0'));
    const ort = /mini-pc/i.test(s) ? 'Mini-PC' : /cloud/i.test(s) ? 'Cloud' : '';
    const leer = { art: '', tage: null, zeiten, ort, minuten: 0, datum: '' };
    const einmal = klein.match(/einmalig\s+(\d{4}-\d{2}-\d{2})/);
    if (einmal) return { ...leer, art: 'einmalig', datum: einmal[1] };
    if (/\bdauernd\b/.test(klein)) return { ...leer, art: 'dauernd' };
    const iv = klein.match(/alle\s+(\d+)\s*(h|std|stunden?|min|minuten)\b/);
    if (iv) return { ...leer, art: 'intervall', minuten: Number(iv[1]) * (iv[2].startsWith('min') ? 1 : 60) };
    if (!zeiten.length) return leer;
    const vor = s.slice(0, s.search(/\b\d{1,2}:\d{2}\b/));
    const tage = [];
    const dazu = (t) => { if (!tage.includes(t)) tage.push(t); };
    // „Mo–Fr“ oder „Mo bis Fr“ meint alle Tage dazwischen, auch über den Sonntag hinweg („Sa–Mo“).
    const ohneBereiche = vor.replace(/\b(Mo|Di|Mi|Do|Fr|Sa|So)\s*(?:[–-]|bis)\s*(Mo|Di|Mi|Do|Fr|Sa|So)\b/g, (_, a, b) => {
      for (let t = TAGE[a.toLowerCase()]; ; t = (t + 1) % 7) { dazu(t); if (t === TAGE[b.toLowerCase()]) break; }
      return ' ';
    });
    (ohneBereiche.match(/\b(?:Mo|Di|Mi|Do|Fr|Sa|So)\b/g) || []).forEach((k) => dazu(TAGE[k.toLowerCase()]));
    if (tage.length) return { ...leer, art: 'zeitplan', tage: tage.sort((a, b) => a - b) };
    if (/täglich/.test(klein)) return { ...leer, art: 'zeitplan', tage: null };
    return leer;
  }

  /* Nächster Termin eines Zeitplans nach „jetzt“ (Ortszeit des Geräts), sonst null. */
  function naechsterLauf(plan, jetzt) {
    if (!plan || plan.art !== 'zeitplan' || !plan.zeiten.length) return null;
    const ab = jetzt || new Date();
    let best = null;
    for (let d = 0; d <= 7; d++) {
      plan.zeiten.forEach((z) => {
        const [h, m] = z.split(':').map(Number);
        const t = new Date(ab.getFullYear(), ab.getMonth(), ab.getDate() + d, h, m, 0, 0);
        if (t <= ab) return;
        if (plan.tage && !plan.tage.includes(t.getDay())) return;
        if (!best || t < best) best = t;
      });
      if (best) break;
    }
    return best;
  }

  /* Spalte „Stand“ eines Laufs: wann zuletzt und ob ohne Fehler. ok: true | false | null (steht nicht da). */
  function laufStandLesen(stand) {
    const s = String(stand || '');
    const m = s.match(/(?:zuletzt|gelaufen|erster lauf)\s+(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?/i);
    let ok = null;
    if (/ohne fehler|vollständig|wie geplant/i.test(s)) ok = true;
    else if (/fehlgeschlagen|abgebrochen|nicht erreichbar|mit fehler/i.test(s)) ok = false;
    return { zuletzt: m ? m[1] : '', uhrzeit: m && m[2] ? m[2] : '', ok };
  }

  /* ---------- Zahlen, Zeiten ---------- */

  function zahl(n, stellen) {
    const x = Number(n);
    if (!isFinite(x)) return '–';
    const fest = Math.abs(x).toFixed(stellen || 0).split('.');
    const ganz = fest[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (x < 0 ? '−' : '') + ganz + (fest[1] ? ',' + fest[1] : '');
  }
  /* Beträge: unter 1.000 € mit Cent, darüber gerundet (auf dem Handy zählt die Größenordnung). */
  function euro(n) {
    const x = Number(n);
    if (!isFinite(x)) return '–';
    return zahl(x, Math.abs(x) < 1000 && x % 1 !== 0 ? 2 : 0) + '\u00a0€'; // geschütztes Leerzeichen: kein Umbruch vor dem €
  }

  /* Für schmale Felder: 198 → „198“ + „€“, 1.411 → „1,4“ + „T€“, 12.840 → „13“ + „T€“. */
  function euroKurz(n) {
    const x = Number(n);
    if (n === null || n === undefined || !isFinite(x)) return { wert: '–', einheit: '' };
    if (Math.abs(x) < 1000) return { wert: zahl(Math.round(x)), einheit: '€' };
    return { wert: zahl(x / 1000, Math.abs(x) < 10000 ? 1 : 0), einheit: 'T€' };
  }

  function zeitLesen(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    return isNaN(d.getTime()) ? null : d;
  }
  /* „vor 5 min“, „vor 3 h“, „gestern“, „vor 4 Tagen“. */
  function alterText(zeit, jetzt) {
    const d = zeit instanceof Date ? zeit : zeitLesen(zeit);
    if (!d) return '';
    const min = Math.round(((jetzt || new Date()) - d) / 60000);
    if (min < 2) return 'gerade eben';
    if (min < 60) return 'vor ' + min + ' min';
    const h = Math.round(min / 60);
    if (h < 24) return 'vor ' + h + ' h';
    const t = Math.round(h / 24);
    return t === 1 ? 'gestern' : 'vor ' + t + ' Tagen';
  }
  /* Ganze Kalendertage von „jetzt“ bis zum Tag von d: 0 heute, 1 morgen, −1 gestern. */
  function tageBis(d, jetzt) {
    const a = jetzt || new Date();
    const von = new Date(a.getFullYear(), a.getMonth(), a.getDate());
    const bis = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.round((bis - von) / 86400000);
  }
  function uhrzeit(d) {
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getHours()) + ':' + p(d.getMinutes());
  }
  /* „heute“, „morgen“, „Do 31.12.“ */
  function tagText(d, jetzt) {
    const n = tageBis(d, jetzt);
    if (n === 0) return 'heute';
    if (n === 1) return 'morgen';
    if (n === -1) return 'gestern';
    return TAG_KURZ[d.getDay()] + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.';
  }
  /* Datum ohne Uhrzeit („2026-12-30“) als Ortszeit lesen, nicht als UTC. */
  function tagLesen(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3] || 1)) : null;
  }

  /* ---------- Bereiche der Zentrale ---------- */

  /* Jedes Projekt und jede Aufgabe gehört über ihr Bereichs-Label zu genau einem Bereich der Zentrale. */
  const BEREICHE = [
    { id: 'verkauf', name: 'Verkauf', zeichen: 'verkauf', labels: ['gewerbe', 'kunden'], werkzeuge: /^(verkauf|bestell)/i },
    { id: 'werkstatt', name: 'Werkstatt', zeichen: 'werkstatt', labels: ['werkstatt', 'elektronik', 'steuerung'], werkzeuge: /^werkstatt/i },
    { id: 'programme', name: 'Programme', zeichen: 'programme', labels: ['software'], werkzeuge: /web-apps|^programme/i },
    { id: 'familie', name: 'Familie', zeichen: 'familie', labels: ['haus'], werkzeuge: /^(haus|familie)/i },
    { id: 'automatik', name: 'Läuft von selbst', zeichen: 'automatik', labels: [], werkzeuge: /^feste läufe/i },
    { id: 'geraete', name: 'Geräte', zeichen: 'geraete', labels: ['zentrale'], werkzeuge: /^(claude|geräte)/i },
  ];
  /* Abschnitt aus WERKZEUGE.md → Bereich der Zentrale, am Anfang der Überschrift erkannt (sonst ''). */
  function bereichVonWerkzeugen(titel) {
    const b = BEREICHE.find((x) => x.werkzeuge.test(String(titel || '')));
    return b ? b.id : '';
  }
  function bereichVonLabel(label) {
    const b = BEREICHE.find((x) => x.labels.includes(label));
    return b ? b.id : '';
  }
  /* Bereich einer Aufgabe: erst ihr Projekt (dessen Bereich aus PROJEKTE.md), sonst ihr Bereichs-Label. */
  function bereichVonAufgabe(a, projekte) {
    const p = (projekte || []).find((x) => x.projekt === a.projekt);
    if (p && bereichVonLabel(p.bereich)) return bereichVonLabel(p.bereich);
    for (const l of a.labels || []) { const b = bereichVonLabel(l); if (b) return b; }
    return '';
  }

  /* ---------- Projekte: wie lange still ---------- */

  /* „Zuletzt“ aus PROJEKTE.md als Datum: „2026-12-28“ der Tag, „2026-10“ das Monatsende (im Zweifel jünger). */
  function zuletztLesen(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
    if (!m) return null;
    return m[3] ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(Number(m[1]), Number(m[2]), 0);
  }
  const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function zuletztText(s, jetzt) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
    if (!m) return '';
    if (m[3]) return tagText(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), jetzt);
    return 'im ' + MONATE[Number(m[2]) - 1] + (Number(m[1]) === (jetzt || new Date()).getFullYear() ? '' : ' ' + m[1]);
  }
  /* Satz mit genau einem Punkt am Ende, auch wenn er schon auf „31.12.“ endet. */
  function punkt(s) { return String(s).replace(/\.*\s*$/, '') + '.'; }
  function stillSeitTagen(p, jetzt) {
    const d = zuletztLesen(p.zuletzt);
    return d ? Math.max(0, -tageBis(d, jetzt)) : null;
  }
  /* Aktiv gemeldet, aber seit „grenze“ Tagen nicht angefasst. */
  function schlafende(projekte, jetzt, grenze) {
    return (projekte || []).filter((p) => p.status === 'aktiv')
      .map((p) => ({ projekt: p, tage: stillSeitTagen(p, jetzt) }))
      .filter((x) => x.tage !== null && x.tage >= (grenze || 30))
      .sort((a, b) => b.tage - a.tage);
  }

  /* ---------- Logbuch: die letzten Änderungen im Repo (Commits) ---------- */

  /* Erste Zeile der Commit-Nachricht: „<projekt>: was passiert ist“. Merges gehören nicht ins Logbuch.
     (Was Läufe in den Zweig „lage“ schreiben, steht gar nicht auf main.) */
  function logbuchLesen(commits, projekte) {
    const namen = new Set((projekte || []).map((p) => p.projekt));
    const aus = [];
    (commits || []).forEach((c) => {
      const k = c && c.commit;
      if (!k || !k.message) return;
      const zeile = String(k.message).split('\n')[0].trim();
      if (!zeile || /^merge /i.test(zeile)) return;
      const m = zeile.match(/^\[?([\wäöüÄÖÜß.-]{2,40})\]?:\s+(.+)$/);
      const kurz = m ? m[1].toLowerCase() : '';
      const projekt = namen.has(kurz) ? kurz : '';
      aus.push({
        zeit: zeitLesen((k.committer && k.committer.date) || (k.author && k.author.date)),
        projekt, thema: projekt || kurz, text: (m ? m[2] : zeile).replace(/\s*\(App\)\s*$/, ''),
        wer: (k.author && k.author.name) || '', vonApp: /\(App\)\s*$/.test(zeile),
      });
    });
    return aus.filter((e) => e.zeit).sort((a, b) => b.zeit - a.zeit);
  }
  /* Änderungen je Tag für die letzten „tage“ Tage (ältester zuerst) und die bewegtesten Projekte.
     abgeschnitten = true: Es wurden nur die jüngsten Einträge geladen. Tage vor dem ältesten davon sind dann
     unbekannt (offen: true), nicht null. */
  function bewegung(logbuch, tage, jetzt, abgeschnitten) {
    const n = tage || 7;
    const proTag = Array.from({ length: n }, (_, i) => ({ tag: new Date((jetzt || new Date()).getFullYear(), (jetzt || new Date()).getMonth(), (jetzt || new Date()).getDate() - (n - 1 - i)), zahl: 0 }));
    const proProjekt = {};
    (logbuch || []).forEach((e) => {
      const d = -tageBis(e.zeit, jetzt);
      if (d < 0 || d >= n) return;
      proTag[n - 1 - d].zahl++;
      if (e.projekt) proProjekt[e.projekt] = (proProjekt[e.projekt] || 0) + 1;
    });
    const projekte = Object.entries(proProjekt).map(([projekt, zahl]) => ({ projekt, zahl })).sort((a, b) => b.zahl - a.zahl || a.projekt.localeCompare(b.projekt));
    const aeltester = abgeschnitten && logbuch && logbuch.length ? logbuch[logbuch.length - 1].zeit : null;
    // Der Tag des ältesten Eintrags ist selbst nur angeschnitten, also ebenfalls offen.
    if (aeltester) proTag.forEach((t) => { if (tageBis(t.tag, aeltester) <= 0) t.offen = true; });
    const offen = proTag.filter((t) => t.offen).length;
    return { proTag, projekte, gesamt: proTag.reduce((s, t) => s + t.zahl, 0), tageBekannt: n - offen };
  }

  /* ---------- Lage: Zweig „lage“ im Repo 3DMOLL ---------- */

  /* Im Zweig „lage“ liegt je Quelle eine Datei <sender>.json, geschrieben von einem Lauf oder Melder
     (werkzeuge/lage.py in 3DMOLL, Format in LAGE.md):
       { "schema": 1, "sender": "shop", "schreiber": "Lage-Lauf", "stand": "2026-12-29T06:41:12+01:00",
         "geprueft": "…", "gueltig_min": 780, "fehler": "", "daten": { … } }
     Gelesen wird streng: Unbekanntes fällt weg, Falsches wird leer, statt die Anzeige zu stören. */
  const text = (v, max) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, max || 160));
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  const anzahl = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
  const liste = (v, max) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)).slice(0, max || 50) : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const zeitraum = (v) => { const o = obj(v); return { umsatz_eur: num(o.umsatz_eur), bestellungen: anzahl(o.bestellungen), sitzungen: anzahl(o.sitzungen) }; };
  const woche = (v) => { const o = obj(v); return { besuche: anzahl(o.besuche), bestellungen: anzahl(o.bestellungen), umsatz_eur: num(o.umsatz_eur), konversion_proz: anzahl(o.konversion_proz) }; };
  const NUR_TAG = /^\d{4}-\d{2}-\d{2}$/;
  const zeitpunkt = (v) => { const t = text(v, 30); return t && (NUR_TAG.test(t) ? tagLesen(t) : zeitLesen(t)) ? t : ''; };

  const SENDER = {
    shop: (d) => ({
      offen: liste(d.offen, 30).map((x) => ({
        nr: text(x.nr, 20), datum: zeitpunkt(x.datum), land: text(x.land, 3), betrag_eur: num(x.betrag_eur),
        posten: liste(x.posten, 12).map((q) => ({ artikel: text(q.artikel, 120), menge: anzahl(q.menge) })).filter((q) => q.artikel),
      })),
      heute: zeitraum(d.heute), tage7: zeitraum(d.tage7), tage30: zeitraum(d.tage30),
      artikel_aktiv: anzahl(d.artikel_aktiv),
      bestand: liste(d.bestand, 60).map((x) => ({ artikel: text(x.artikel, 120), stueck: anzahl(x.stueck) })).filter((x) => x.artikel),
    }),
    etsy: (d) => ({ woche_bis: NUR_TAG.test(text(d.woche_bis, 10)) ? text(d.woche_bis, 10) : '', ...woche(d),
      ads_besuche: anzahl(d.ads_besuche), artikel_aktiv: anzahl(d.artikel_aktiv), vorwoche: d.vorwoche ? woche(d.vorwoche) : null }),
    versand: (d) => ({
      bereit: anzahl(d.bereit), aelteste: zeitpunkt(d.aelteste), automat: text(d.automat, 30),
      posten: liste(d.posten, 30).map((x) => ({ artikel: text(x.artikel, 120), menge: anzahl(x.menge), seit: zeitpunkt(x.seit), kanal: text(x.kanal, 20) })).filter((x) => x.artikel),
    }),
    laeufe: (d) => ({ laeufe: liste(d.laeufe, 40).map((x) => ({
      name: text(x.name, 80), ort: text(x.ort, 30), aktiv: x.aktiv !== false,
      zuletzt: zeitpunkt(x.zuletzt), naechster: zeitpunkt(x.naechster),
      ende: ['ok', 'fehler', 'nie'].includes(x.ende) ? x.ende : 'nie', hinweis: text(x.hinweis, 160) })).filter((x) => x.name) }),
    termine: (d) => ({ termine: liste(d.termine, 40).map((x) => ({ von: zeitpunkt(x.von), bis: zeitpunkt(x.bis), titel: text(x.titel, 60), ganztags: NUR_TAG.test(text(x.von, 30)) }))
      .filter((x) => x.titel && x.von) }),
    programme: (d) => ({ seiten: liste(d.seiten, 40).map((x) => ({ name: text(x.name, 60), erreichbar: x.erreichbar === true ? true : x.erreichbar === false ? false : null })).filter((x) => x.name) }),
    maschinen: (d) => ({ maschinen: liste(d.maschinen, 20).map((x) => ({
      name: text(x.name, 60), zustand: text(x.zustand, 20).toLowerCase(), auftrag: text(x.auftrag, 100),
      fortschritt_proz: num(x.fortschritt_proz) === null ? null : Math.min(100, Math.max(0, num(x.fortschritt_proz))),
      rest_min: anzahl(x.rest_min) })).filter((x) => x.name) }),
    geraete: (d) => ({ geraete: liste(d.geraete, 20).map((x) => ({ name: text(x.name, 60), online: x.online === true, zuletzt: zeitpunkt(x.zuletzt), hinweis: text(x.hinweis, 120) })).filter((x) => x.name) }),
  };
  const SENDER_NAMEN = Object.keys(SENDER);

  /* Eine Lagedatei lesen. Unbekannter Sender oder kaputter Inhalt: ok = false mit Grund. */
  function lageLesen(inhalt, dateiname) {
    const name = text(dateiname || '', 60).replace(/\.json$/, '');
    const aus = { name, ok: false, schreiber: '', stand: null, geprueft: null, gueltigMin: 0, fehler: '', daten: null, grund: '' };
    if (!SENDER[name]) return { ...aus, grund: 'unbekannter Sender' };
    let roh;
    try { roh = JSON.parse(inhalt); } catch { return { ...aus, grund: 'kein gültiges JSON' }; }
    const o = obj(roh);
    const stand = zeitLesen(o.stand);
    if (!stand || !/(?:Z|[+-]\d{2}:\d{2})$/.test(String(o.stand))) return { ...aus, schreiber: text(o.schreiber, 40), grund: '„stand“ fehlt oder hat keine Zeitzone' };
    return {
      name, ok: true, schreiber: text(o.schreiber, 40), stand, geprueft: zeitLesen(o.geprueft) || stand,
      gueltigMin: num(o.gueltig_min) > 0 ? num(o.gueltig_min) : 1440, fehler: text(o.fehler, 200),
      daten: SENDER[name](obj(o.daten)), grund: '',
    };
  }

  /* Wie frisch ein Sender ist: frisch (innerhalb der Gültigkeit), alt (darüber: Zahl bleibt, wird aber als alt
     gezeigt), still (über dem Dreifachen oder unlesbar: kein Signal). Nie eine Zahl ohne Zeitpunkt. */
  function lageStufe(datei, jetzt) {
    if (!datei || !datei.ok) return 'still';
    const min = ((jetzt || new Date()) - datei.stand) / 60000;
    if (min < -10) return 'still'; // Stand aus der Zukunft: Uhr des Schreibers stimmt nicht, also nicht trauen
    if (min <= datei.gueltigMin) return 'frisch';
    return min <= 3 * datei.gueltigMin ? 'alt' : 'still';
  }

  /* Alle gelesenen Dateien als { sender: { …datei, stufe } }. */
  function lageSammeln(dateien, jetzt) {
    const aus = {};
    (dateien || []).forEach((d) => { if (d && d.name) aus[d.name] = { ...d, stufe: lageStufe(d, jetzt) }; });
    return aus;
  }
  /* Daten eines Senders, solange er nicht still ist; sonst null. */
  function lageDaten(lage, sender) {
    const d = lage && lage[sender];
    return d && d.ok && d.stufe !== 'still' ? d.daten : null;
  }

  /* Meldet ein Sender „Portalfräse (Eigenbau)“ oder nur „Portalfräse“: beides meint dieselbe Zeile in GERAETE.md. */
  function gleicherName(a, b) {
    const kurz = (x) => String(x || '').toLowerCase().replace(/\s*\(.*\)\s*$/, '').replace(/\s+/g, ' ').trim();
    return Boolean(kurz(a)) && kurz(a) === kurz(b);
  }

  /* Termin als Datum (Beginn); ganztägige stehen um 00:00 Ortszeit. */
  function terminZeit(t) { return t.ganztags ? tagLesen(t.von) : zeitLesen(t.von); }
  /* Termine ab jetzt, der Reihe nach, höchstens „tage“ Tage voraus. Vergangene Uhrzeit-Termine von heute
     fallen weg, laufende mehrtägige (Ferien) bleiben bis zu ihrem Ende. */
  function termineAb(termine, jetzt, tage) {
    const n = jetzt || new Date();
    return (termine || []).map((t) => ({ ...t, zeit: terminZeit(t), ende: t.bis ? (NUR_TAG.test(t.bis) ? tagLesen(t.bis) : zeitLesen(t.bis)) : null }))
      .filter((t) => {
        if (!t.zeit) return false;
        const bis = tageBis(t.zeit, n);
        if (bis > (tage === undefined ? 7 : tage)) return false;
        if (bis > 0) return true;
        if (bis === 0) return t.ganztags || (t.ende || t.zeit) >= n;
        return Boolean(t.ganztags && t.ende && tageBis(t.ende, n) >= 0); // „bis“ ist der letzte Tag, einschließlich
      })
      .sort((a, b) => a.zeit - b.zeit || Number(b.ganztags) - Number(a.ganztags));
  }

  /* ---------- „Jetzt“: das Eine, was als Nächstes dran ist ---------- */

  /* Feste Leiter, der erste Treffer steht oben. Nichts wird geraten: jede Stufe liest nur, was im Repo steht.
       1 Versand       eine Bestellung wartet (Lage: versand, shop)
       2 Störung       ein Lauf ist fehlgeschlagen (Lage: laeufe)
       3 Knapp         Bestand von 2 oder weniger (Lage: shop)
       4 Dein Ja       Aufgabe für Daniel mit Label „marketing“ oder „belege“: Claude wartet nur auf die Freigabe
       5 Geld zuerst   Aufgabe für Daniel im Bereich Verkauf oder zu einem Geld-Projekt (REGELN.md, „Geschäft“)
       6 In Bewegung   übrige Aufgaben für Daniel
     In den Stufen 4 bis 6 zuerst das Projekt, das zuletzt bewegt wurde, dann die zuletzt geänderte Aufgabe.
     „blockiert“ und für heute weggeschobene Aufgaben fallen heraus. */
  const GELD_PROJEKTE = ['solarsketch'];
  const JA_LABELS = ['marketing', 'belege'];
  const KNAPP_AB = 2;

  /* Der Sender „versand“ (Mini-PC) kennt Etsy und Shopify und geht vor. Ohne ihn zählt nur Shopify, und die
     Anzeige sagt das dazu (nurShopify). Ohne beide: null, auch keine Null. */
  function versandLage(lage) {
    const v = lageDaten(lage, 'versand'), s = lageDaten(lage, 'shop');
    if (v && v.bereit !== null) return { zahl: v.bereit, nurShopify: false, aelteste: v.aelteste, quelle: 'versand' };
    if (s) return { zahl: s.offen.length, nurShopify: true, aelteste: s.offen.map((x) => x.datum).filter(Boolean).sort()[0] || '', quelle: 'shop' };
    return null;
  }
  function versandZahl(lage) { const v = versandLage(lage); return v ? v.zahl : null; }
  function knappe(lage) {
    const s = lageDaten(lage, 'shop');
    return s ? s.bestand.filter((b) => b.stueck !== null && b.stueck <= KNAPP_AB) : [];
  }
  function gestoerteLaeufe(lage) {
    const l = lageDaten(lage, 'laeufe');
    return l ? l.laeufe.filter((x) => x.aktiv && x.ende === 'fehler') : [];
  }

  function jetztLeiter(e) {
    const jetzt = e.jetzt || new Date();
    const lage = e.lage || {};
    const aus = [];

    const vs = versandLage(lage);
    if (vs && vs.zahl) {
      const d = vs.aelteste ? (tagLesen(vs.aelteste) || zeitLesen(vs.aelteste)) : null;
      const wo = vs.nurShopify ? ' bei Shopify' : '';
      aus.push({ stufe: 1, art: 'versand', titel: vs.zahl === 1 ? '1 Bestellung' + wo + ' wartet auf Versand' : vs.zahl + ' Bestellungen' + wo + ' warten auf Versand',
        weil: d ? punkt('Die älteste ist von ' + tagText(d, jetzt)) : 'Paket fertig machen, dann Label drucken.', bereich: 'verkauf' });
    }
    gestoerteLaeufe(lage).forEach((l) => {
      aus.push({ stufe: 2, art: 'stoerung', titel: l.name + ' ist fehlgeschlagen', weil: l.hinweis || 'Der letzte Lauf endete mit einem Fehler.', bereich: 'automatik' });
    });
    knappe(lage).forEach((b) => {
      aus.push({ stufe: 3, art: 'knapp', titel: b.artikel + ': nur noch ' + b.stueck, weil: 'Nachfüllen, bevor der Artikel leer läuft.', bereich: 'verkauf' });
    });

    const projekte = e.projekte || [];
    const bewegt = (a) => { const p = projekte.find((x) => x.projekt === a.projekt); const d = p ? zuletztLesen(p.zuletzt) : null; return d ? d.getTime() : 0; };
    const weg = e.verschoben || {};
    const meine = (e.aufgaben || []).filter((a) => a.fuer === 'daniel' && !a.blockiert && weg[a.nr] !== heute(jetzt));
    const reihe = (l) => [...l].sort((a, b) => bewegt(b) - bewegt(a) || String(b.geaendert).localeCompare(String(a.geaendert)) || b.nr - a.nr);
    const stufeVon = (a) => {
      if ((a.labels || []).some((l) => JA_LABELS.includes(l))) return 4;
      if (bereichVonAufgabe(a, projekte) === 'verkauf' || GELD_PROJEKTE.includes(a.projekt)) return 5;
      return 6;
    };
    const grund = (a, stufe) => {
      const p = projekte.find((x) => x.projekt === a.projekt);
      const wann = p ? zuletztText(p.zuletzt, jetzt) : '';
      const zuletzt = wann ? a.projekt + ' zuletzt bewegt ' + wann : '';
      if (stufe === 4) return 'Claude wartet nur auf dein Ja.';
      if (stufe === 5) return punkt(['Geld zuerst', zuletzt].filter(Boolean).join(': '));
      return punkt(zuletzt || 'Wartet auf dich');
    };
    [4, 5, 6].forEach((st) => reihe(meine.filter((a) => stufeVon(a) === st)).forEach((a) => {
      aus.push({ stufe: st, art: 'aufgabe', titel: a.text, weil: grund(a, st), aufgabe: a, bereich: bereichVonAufgabe(a, projekte) });
    }));
    return aus;
  }

  /* Sammelmeldung für den Kopf der Zentrale: schlimmste Stufe zuerst. „Alles läuft“ darf nur dastehen, wenn der
     Sender „laeufe“ frisch ist, also gerade jemand nachgesehen hat; sonst heißt es ehrlich „Nichts gemeldet“. */
  function lageSatz(leiter, lage) {
    const st = (leiter || []).filter((x) => x.stufe <= 3);
    const stoer = st.filter((x) => x.art === 'stoerung').length, versand = st.some((x) => x.art === 'versand'), knapp = st.some((x) => x.art === 'knapp');
    if (stoer) return { stufe: 'fehler', text: stoer === 1 ? '1 Störung' : stoer + ' Störungen' };
    if (versand) return { stufe: 'achtung', text: 'Versand wartet' };
    if (knapp) return { stufe: 'achtung', text: 'Bestand knapp' };
    const l = lage && lage.laeufe;
    return l && l.ok && l.stufe === 'frisch' ? { stufe: 'ok', text: 'Alles läuft' } : { stufe: 'ruhig', text: 'Nichts gemeldet' };
  }
  /* Wann zuletzt irgendein Sender etwas gemeldet hat (für „Letzte Meldung …“), sonst null. */
  function letzteMeldung(lage) {
    const zeiten = Object.values(lage || {}).filter((d) => d && d.ok).map((d) => d.stand.getTime());
    return zeiten.length ? new Date(Math.max(...zeiten)) : null;
  }

  /* ---------- Lager: lager/*.md im Repo 3DMOLL ---------- */

  /* Eine Lagerdatei hat eine oder mehrere Tabellen
       | Box | Platz | Zone | Was | Kenndaten | Menge | Für | Gesehen | Notiz |
     Die Spalten werden am Kopf erkannt, „–“ heißt leer. Eine Notiz, die mit „?“ beginnt, heißt: auf dem Foto nicht
     sicher erkannt. Nur Dateien im Ordner lager: der Pfad geht an die GitHub-API, auch zum Schreiben. */
  const LAGERDATEI = /^lager\/[\w.-]+\.md$/;
  const LAGER_STUFEN = ['viel', 'einige', 'wenig', 'leer'];
  const ohneStrich = (x) => (!x || x === '–' || x === '-' ? '' : x);

  function lagerSpalten(kopf) {
    const k = kopf.map((x) => klartext(x).toLowerCase());
    const f = (...anfaenge) => k.findIndex((x) => anfaenge.some((a) => x.startsWith(a)));
    return { box: f('box', 'behälter', 'kiste'), platz: f('platz'), zone: f('zone'), was: f('was', 'bezeichnung'), kenndaten: f('kenndaten'),
      menge: f('menge'), fuer: f('für'), gesehen: f('gesehen'), notiz: f('notiz') };
  }

  function lagerLesen(md, datei) {
    const aus = [];
    tabellenLesen(md).forEach((t) => {
      const sp = lagerSpalten(t.kopf);
      if (sp.box < 0 || sp.was < 0) return;
      const hol = (z, n) => (n < 0 ? '' : ohneStrich(z.text[n] || ''));
      t.zeilen.forEach((z) => {
        const box = hol(z, sp.box), was = hol(z, sp.was);
        if (!box || !was) return;
        const notiz = hol(z, sp.notiz), gesehen = hol(z, sp.gesehen);
        aus.push({
          datei: datei || '', box, platz: hol(z, sp.platz), zone: hol(z, sp.zone), was, kenndaten: hol(z, sp.kenndaten),
          menge: hol(z, sp.menge), fuer: hol(z, sp.fuer), gesehen: NUR_TAG.test(gesehen) ? gesehen : '',
          notiz: notiz.replace(/^\?\s*/, ''), unsicher: /^\?/.test(notiz),
        });
      });
    });
    return aus;
  }

  /* Menge als Stufe: viel, einige, wenig, leer; eine Zahl heißt „zahl“ (0 ist leer); alles andere ist unbekannt (''). */
  function lagerStufe(menge) {
    const m = String(menge || '').trim().toLowerCase();
    if (LAGER_STUFEN.includes(m)) return m;
    if (/^\d+$/.test(m)) return Number(m) === 0 ? 'leer' : 'zahl';
    return '';
  }
  /* Was nachgekauft werden sollte: wenig oder leer. */
  function lagerKnapp(eintraege) {
    return (eintraege || []).filter((e) => ['wenig', 'leer'].includes(lagerStufe(e.menge)));
  }

  /* Mehrere Lagerorte: Der Ort steht vorn im Platz, als zwei oder drei Großbuchstaben, danach ein Leerzeichen oder
     nichts. „UL R1-2“ ist Ort UL, Stelle R1-2; „UL“ allein heißt: an diesem Ort, Regal noch offen. „R1-2“ (Buchstabe
     und Ziffer) und „im Keller“ (klein geschrieben) haben keinen Ort. */
  const ORT_VORN = /^([A-ZÄÖÜ]{2,3})(?:\s+(.*))?$/;
  function lagerOrt(platz) {
    const p = String(platz || '').trim(), m = ORT_VORN.exec(p);
    return m ? { ort: m[1], stelle: (m[2] || '').trim() } : { ort: '', stelle: p };
  }
  /* Alle Orte, an denen Boxen stehen, nach dem Alphabet. */
  function lagerOrte(eintraege) {
    return [...new Set(lagerBoxen(eintraege).map((b) => b.ort).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  }
  /* Nur die Teile der Boxen an einem Ort. ort leer: alle. ort „–“: Boxen ohne Ort. Gefiltert wird nach der Box, nicht
     nach der einzelnen Zeile: eine Box steht an genau einem Ort. */
  function lagerNachOrt(eintraege, ort) {
    if (!ort) return eintraege || [];
    const boxen = new Set(lagerBoxen(eintraege).filter((b) => (ort === '–' ? !b.ort : b.ort === ort)).map((b) => b.box));
    return (eintraege || []).filter((e) => boxen.has(e.box));
  }
  /* Ein bekannter Ort, klein getippt, wird groß geschrieben: „ul r1-2“ wird „UL R1-2“, wenn es den Ort UL schon gibt.
     Unbekanntes bleibt, wie es ist: „im Keller“ wird kein Ort. */
  function lagerPlatzSchreibweise(platz, orte) {
    const p = String(platz || '').trim(), m = /^([A-Za-zÄÖÜäöü]{2,3})(\s+.*)?$/.exec(p);
    if (!m || !(orte || []).includes(m[1].toUpperCase())) return p;
    return m[1].toUpperCase() + (m[2] || '').replace(/^\s+/, ' ').trimEnd();
  }

  /* Je Box ein Eintrag, B2 vor B10. Der Platz der Box ist der, den die meisten ihrer Zeilen nennen. */
  function lagerBoxen(eintraege) {
    const nach = new Map();
    (eintraege || []).forEach((e) => { if (!nach.has(e.box)) nach.set(e.box, []); nach.get(e.box).push(e); });
    return [...nach.entries()].map(([box, teile]) => {
      const zahl = {};
      teile.forEach((e) => { if (e.platz) zahl[e.platz] = (zahl[e.platz] || 0) + 1; });
      const platz = Object.keys(zahl).sort((a, b) => zahl[b] - zahl[a] || a.localeCompare(b))[0] || '';
      return { box, platz, ort: lagerOrt(platz).ort, teile };
    }).sort((a, b) => a.box.localeCompare(b.box, 'de', { numeric: true }));
  }

  /* Suche: jedes Wort muss vorkommen. „c20“ findet auch „C 20“, „s203“ auch „S 203“ (je Feld ohne Leer- und Satzzeichen). */
  const dicht = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9äöüß]+/g, '');
  function lagerSuchen(eintraege, frage) {
    const woerter = String(frage || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!woerter.length) return eintraege || [];
    return (eintraege || []).filter((e) => {
      const felder = [e.box, e.platz, e.zone, e.was, e.kenndaten, e.menge, e.fuer, e.notiz].map((f) => String(f || '').toLowerCase());
      const eng = felder.map(dicht);
      return woerter.every((w) => felder.some((f) => f.includes(w)) || (dicht(w) && eng.some((f) => f.includes(dicht(w)))));
    });
  }

  /* ---------- Lager ändern: immer nur die Zeilen, um die es geht; alles andere bleibt Zeichen für Zeichen stehen ---------- */

  /* Die Datei Zeile für Zeile abtasten. tabellen: jede Lagertabelle mit ihren Spalten und ihrer letzten Zeile.
     daten: jede Datenzeile mit Zeilennummer, Spalten und dem, woran eine Zeile erkannt wird (Box, Was, Kenndaten). */
  function lagerAbtasten(md) {
    const zeilen = String(md).split('\n'), tabellen = [], daten = [];
    let t = null;
    zeilen.forEach((z, nr) => {
      const s = z.trim();
      if (!s.startsWith('|')) { t = null; return; }
      const c = zellen(s);
      if (!t) {
        const sp = lagerSpalten(c);
        t = { sp, breite: c.length, ende: nr, lager: sp.box >= 0 && sp.was >= 0 };
        if (t.lager) tabellen.push(t);
        return;
      }
      t.ende = nr;
      if (!t.lager || c.every((x) => /^:?-{3,}:?$/.test(x))) return;
      const feld = (n) => (n < 0 ? '' : ohneStrich(klartext(c[n] || '')));
      const box = feld(t.sp.box), was = feld(t.sp.was);
      if (box && was) daten.push({ nr, t, box, was, kenndaten: feld(t.sp.kenndaten), platz: feld(t.sp.platz) });
    });
    return { zeilen, tabellen, daten };
  }
  const lagerGleich = (a, b) => a.box === b.box && a.was === b.was && (a.kenndaten || '') === (b.kenndaten || '');
  /* Genau die eine Zeile eines Eintrags. Steht sie nicht mehr da oder mehrfach, gibt es einen Fehler: geraten wird nichts. */
  function lagerFinden(a, eintrag) {
    const treffer = a.daten.filter((d) => lagerGleich(d, eintrag));
    const wer = eintrag.was + ' in ' + eintrag.box;
    if (!treffer.length) throw new Error(wer + ' steht nicht mehr in der Liste. Neu laden.');
    if (treffer.length > 1) throw new Error(wer + ' steht mehrfach in der Liste. Das klärt Claude.');
    return treffer[0];
  }
  /* Eine Zelle der rohen Zeile ersetzen: an den Strichen geteilt ist Teil 0 die Einrückung, Zelle n ist Teil n + 1. */
  function zelleSetzen(roh, n, text) {
    const teile = roh.split('|');
    teile[n + 1] = ' ' + (text || '–') + ' ';
    return teile.join('|');
  }

  /* Die Menge genau einer Zeile ersetzen. frei = true (nur für „Rückgängig“): auch der alte Wortlaut darf zurück, etwa „3 Rollen“. */
  function lagerMengeSetzen(md, eintrag, menge, frei) {
    const neu = String(menge === null || menge === undefined ? '' : menge).trim();
    const erlaubt = LAGER_STUFEN.includes(neu) || /^\d{1,6}$/.test(neu) || (frei && neu.length <= 40 && !/[|\n\r]/.test(neu));
    if (!erlaubt) throw new Error('Menge „' + neu + '“ geht nicht. Möglich: viel, einige, wenig, leer oder eine Zahl.');
    const a = lagerAbtasten(md), d = lagerFinden(a, eintrag);
    if (d.t.sp.menge < 0) throw new Error('Die Liste hat keine Spalte Menge.');
    a.zeilen[d.nr] = zelleSetzen(a.zeilen[d.nr], d.t.sp.menge, neu);
    return a.zeilen.join('\n');
  }

  /* Was Daniel in der App eintippt, so säubern, dass es in eine Zelle passt und beim Lesen genauso wieder herauskommt:
     eine Zeile, kein senkrechter Strich, keine Markdown-Zeichen, die klartext() beim Lesen entfernen würde. */
  const LAGER_LAENGE = { box: 20, platz: 30, zone: 30, was: 120, kenndaten: 200, menge: 40, fuer: 40, notiz: 300 };
  function lagerFeld(x, max) {
    return ohneStrich(klartext(String(x === null || x === undefined ? '' : x).replace(/\|/g, '/')).slice(0, max).trim());
  }
  /* „b3“ wird „B003“: ein Buchstabe und bis zu drei Ziffern sind eine Box nach Daniels Etiketten. Alles andere bleibt, wie es ist. */
  function lagerBoxName(x) {
    const b = lagerFeld(x, LAGER_LAENGE.box);
    const m = /^([a-zA-ZäöüÄÖÜ])\s?(\d{1,3})$/.exec(b);
    return m ? m[1].toUpperCase() + m[2].padStart(3, '0') : b;
  }
  /* Ein Eintrag aus dem Formular: gesäubert und geprüft. Box und Name müssen da sein. */
  function lagerEintrag(roh) {
    const r = roh || {};
    const e = { box: lagerBoxName(r.box), platz: lagerFeld(r.platz, LAGER_LAENGE.platz), zone: lagerFeld(r.zone, LAGER_LAENGE.zone),
      was: lagerFeld(r.was, LAGER_LAENGE.was), kenndaten: lagerFeld(r.kenndaten, LAGER_LAENGE.kenndaten), menge: lagerFeld(r.menge, LAGER_LAENGE.menge),
      fuer: lagerFeld(r.fuer, LAGER_LAENGE.fuer), notiz: lagerFeld(String(r.notiz || '').replace(/^[\s?]+/, ''), LAGER_LAENGE.notiz) };
    if (!e.was) throw new Error('Was ist es? Der Name fehlt.');
    if (!e.box) throw new Error('In welcher Box liegt es? Die Box fehlt.');
    return e;
  }
  /* Der Platz gehört zur Box: alle Zeilen der Box bekommen ihn. Ohne Zeilen der Box oder ohne Spalte Platz ändert sich nichts. */
  function platzInBox(a, box, platz) {
    a.daten.forEach((d) => { if (d.box === box && d.t.sp.platz >= 0) a.zeilen[d.nr] = zelleSetzen(a.zeilen[d.nr], d.t.sp.platz, platz); });
  }
  function lagerZeileText(t, e) {
    const c = new Array(t.breite).fill('–');
    const setz = (n, x) => { if (n >= 0 && n < c.length) c[n] = x || '–'; };
    setz(t.sp.box, e.box); setz(t.sp.platz, e.platz); setz(t.sp.zone, e.zone); setz(t.sp.was, e.was); setz(t.sp.kenndaten, e.kenndaten);
    setz(t.sp.menge, e.menge); setz(t.sp.fuer, e.fuer); setz(t.sp.gesehen, e.gesehen); setz(t.sp.notiz, e.notiz);
    return '| ' + c.join(' | ') + ' |';
  }

  /* Ein neues Teil eintragen: hinter die letzte Zeile derselben Box, sonst ans Ende der ersten Lagertabelle.
     Ohne Platz übernimmt es den Platz seiner Box; mit Platz bekommt die ganze Box diesen Platz. */
  function lagerHinzufuegen(md, roh, tag) {
    const e = lagerEintrag(roh);
    const a = lagerAbtasten(md);
    if (!a.tabellen.length) throw new Error('In der Lagerliste steht keine Tabelle. Das klärt Claude.');
    if (a.daten.some((d) => lagerGleich(d, e))) throw new Error(e.was + ' steht schon in ' + e.box + '. Dort die Menge ändern.');
    const inBox = a.daten.filter((d) => d.box === e.box);
    const platzDerBox = (inBox.find((d) => d.platz) || {}).platz || '';
    if (e.platz && e.platz !== platzDerBox) platzInBox(a, e.box, e.platz);
    const letzte = inBox[inBox.length - 1];
    const t = letzte ? letzte.t : a.tabellen[0];
    const zeile = lagerZeileText(t, { ...e, platz: e.platz || platzDerBox, gesehen: NUR_TAG.test(tag || '') ? tag : '' });
    a.zeilen.splice((letzte ? letzte.nr : t.ende) + 1, 0, zeile);
    return a.zeilen.join('\n');
  }

  /* Ein Teil ändern: nur die Zellen der bekannten Spalten dieser einen Zeile. Wer die Zeile selbst ändert, hat das Teil
     gesehen: „Gesehen“ wird der Tag, und ein „?“ vor der Notiz (auf dem Foto nicht sicher erkannt) fällt weg.
     Platz wie beim Hinzufügen: leer lässt ihn, wie er ist, sonst gilt er für die ganze Box. */
  function lagerAendern(md, alt, roh, tag) {
    const e = lagerEintrag(roh);
    const a = lagerAbtasten(md), d = lagerFinden(a, alt);
    if (!lagerGleich(e, alt) && a.daten.some((x) => x !== d && lagerGleich(x, e))) throw new Error(e.was + ' steht schon in ' + e.box + '.');
    const sp = d.t.sp;
    const platzDerBox = (a.daten.find((x) => x !== d && x.box === e.box && x.platz) || {}).platz || (e.box === d.box ? d.platz : '');
    const werte = { box: e.box, platz: e.platz || platzDerBox, zone: e.zone, was: e.was, kenndaten: e.kenndaten, menge: e.menge, fuer: e.fuer,
      gesehen: NUR_TAG.test(tag || '') ? tag : '', notiz: e.notiz };
    let zeile = a.zeilen[d.nr];
    Object.keys(werte).forEach((k) => { if (sp[k] >= 0 && !(k === 'gesehen' && !werte.gesehen)) zeile = zelleSetzen(zeile, sp[k], werte[k]); });
    a.zeilen[d.nr] = zeile;
    if (e.platz && e.platz !== platzDerBox) { const b = lagerAbtasten(a.zeilen.join('\n')); platzInBox(b, e.box, e.platz); return b.zeilen.join('\n'); }
    return a.zeilen.join('\n');
  }

  /* Ein Teil aus der Liste nehmen: genau seine Zeile. */
  function lagerEntfernen(md, eintrag) {
    const a = lagerAbtasten(md), d = lagerFinden(a, eintrag);
    a.zeilen.splice(d.nr, 1);
    return a.zeilen.join('\n');
  }

  /* Den Platz einer Box setzen: die Zelle Platz in jeder ihrer Zeilen. Leer heißt wieder „Platz offen“. */
  function lagerPlatzSetzen(md, box, platz) {
    const a = lagerAbtasten(md), p = lagerFeld(platz, LAGER_LAENGE.platz);
    const inBox = a.daten.filter((d) => d.box === box);
    if (!inBox.length) throw new Error(box + ' steht nicht mehr in der Liste. Neu laden.');
    if (inBox.some((d) => d.t.sp.platz < 0)) throw new Error('Die Liste hat keine Spalte Platz. Das klärt Claude.');
    platzInBox(a, box, p);
    return a.zeilen.join('\n');
  }

  /* Die nächste freie Box nach Daniels Zählweise: B001, B002, … */
  function lagerNaechsteBox(eintraege) {
    const nummern = (eintraege || []).map((e) => /^B(\d{1,3})$/.exec(e.box || '')).filter(Boolean).map((m) => Number(m[1]));
    return 'B' + String((nummern.length ? Math.max(...nummern) : 0) + 1).padStart(3, '0');
  }

  /* Eine leere Lagerliste, falls es im Repo noch keine gibt. */
  function lagerNeueDatei() {
    return ['# Lagerbestand', '', 'Was in welcher Box liegt. Regeln, Bezeichnungen und Stand: [projekte/lager.md](../projekte/lager.md).', '',
      '| Box | Platz | Zone | Was | Kenndaten | Menge | Für | Gesehen | Notiz |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |', ''].join('\n');
  }

  function aufgabeTitel(projekt, text) {
    const t = String(text || '').trim();
    return projekt ? '[' + projekt + '] ' + t : t;
  }

  function aufgabeZerlegen(issue) {
    const m = String(issue.title || '').match(/^\[([^\]]+)\]\s*(.*)$/);
    const labels = (issue.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
    return {
      nr: issue.number, projekt: m ? m[1] : '', text: m ? m[2] : issue.title,
      fuer: labels.includes('claude') ? 'claude' : labels.includes('daniel') ? 'daniel' : '',
      labels, link: issue.html_url, erstellt: issue.created_at, geaendert: issue.updated_at || issue.created_at || '',
      blockiert: labels.includes('blockiert'),
    };
  }

  function heute(d) {
    const x = d || new Date();
    const p = (n) => String(n).padStart(2, '0');
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
  }

  /* UTF-8 sicher nach/aus Base64 (GitHub-Contents-API). */
  function b64kodieren(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64dekodieren(b64) {
    const bin = atob(String(b64).replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  const LOGIK = { STATUS, klartext, projekteLesen, projektZeileSetzen, projektDateiLesen,
    naechsterSchrittSetzen, kopfSetzen, linkAus, werkzeugeLesen, aufgabeTitel, aufgabeZerlegen, heute, b64kodieren, b64dekodieren,
    tabellenLesen, geraeteLesen, maschinenArt, geraetArt, laufPlanLesen, naechsterLauf, laufStandLesen,
    zahl, euro, euroKurz, zeitLesen, alterText, tageBis, uhrzeit, tagText, tagLesen, TAG_KURZ,
    BEREICHE, bereichVonLabel, bereichVonWerkzeugen, bereichVonAufgabe, zuletztLesen, zuletztText, punkt, stillSeitTagen, schlafende, logbuchLesen, bewegung,
    SENDER_NAMEN, lageLesen, lageStufe, lageSammeln, lageDaten, gleicherName, terminZeit, termineAb,
    versandLage, versandZahl, knappe, gestoerteLaeufe, jetztLeiter, lageSatz, letzteMeldung,
    LAGERDATEI, LAGER_STUFEN, lagerLesen, lagerStufe, lagerKnapp, lagerBoxen, lagerSuchen, lagerMengeSetzen,
    lagerEintrag, lagerHinzufuegen, lagerAendern, lagerEntfernen, lagerPlatzSetzen, lagerNaechsteBox, lagerNeueDatei,
    lagerOrt, lagerOrte, lagerNachOrt, lagerPlatzSchreibweise };
  if (typeof module !== 'undefined' && module.exports) module.exports = LOGIK;
  else wurzel.LOGIK = LOGIK;
})(typeof window !== 'undefined' ? window : globalThis);
