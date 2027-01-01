process.env.TZ = 'Europe/Berlin'; // Zeiten in den Tests sind Ortszeit Berlin, egal wo sie laufen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../logik.js');
const lies = (n) => readFileSync(new URL('./fixtures/' + n, import.meta.url), 'utf8');

test('PROJEKTE.md: alle Projekte, ohne Archiv', () => {
  const p = L.projekteLesen(lies('PROJEKTE.md'));
  assert.equal(p.length, 7);
  assert.ok(!p.some((x) => x.projekt === 'altprojekt'), 'Archiv darf nicht mitkommen');
  const s = p.find((x) => x.projekt === 'solarsketch');
  assert.equal(s.status, 'aktiv');
  assert.equal(s.bereich, 'software');
  assert.equal(s.datei, 'projekte/solarsketch.md');
  for (const x of p) assert.ok(L.STATUS.includes(x.status), x.projekt + ': ' + x.status);
});

test('Zeile setzen ändert nur Status und Datum dieser Zeile', () => {
  const md = lies('PROJEKTE.md');
  const neu = L.projektZeileSetzen(md, 'zaehlanlage', { status: 'ruht', zuletzt: '2026-11-07' });
  const a = md.split('\n'), b = neu.split('\n');
  assert.equal(a.length, b.length);
  const diff = a.map((z, i) => (z === b[i] ? null : i)).filter((i) => i !== null);
  assert.equal(diff.length, 1);
  const z = L.projekteLesen(neu).find((x) => x.projekt === 'zaehlanlage');
  assert.equal(z.status, 'ruht');
  assert.equal(z.zuletzt, '2026-11-07');
  assert.equal(z.code, L.projekteLesen(md).find((x) => x.projekt === 'zaehlanlage').code);
  assert.throws(() => L.projektZeileSetzen(md, 'gibtsnicht', { status: 'ruht' }));
});

test('Projektdatei lesen', () => {
  const p = L.projektDateiLesen(lies('geschaeft.md'));
  assert.match(p.titel, /Geschäft/);
  assert.ok(p.ziel.length > 10);
  assert.ok(p.naechster.length >= 1);
  assert.ok(p.offen.length >= 1);
});

test('Nächster Schritt ersetzen, Rest bleibt', () => {
  const md = lies('zaehlanlage.md');
  const neu = L.naechsterSchrittSetzen(md, 'Board testen\n- Servo einstellen');
  const p = L.projektDateiLesen(neu);
  assert.deepEqual(p.naechster, ['Board testen', 'Servo einstellen']);
  const vorher = L.projektDateiLesen(md);
  assert.deepEqual(p.stand, vorher.stand);
  assert.deepEqual(p.offen, vorher.offen);
  assert.ok(!/\n{3,}/.test(neu));
});

test('Kopfzeile nachziehen', () => {
  const md = lies('charmilles-edm.md');
  const neu = L.kopfSetzen(md, { status: 'aktiv', zuletzt: '2026-11-07' });
  assert.match(neu, /Status: aktiv · Zuletzt: 2026-11-07/);
  assert.equal(neu.split('\n').length, md.split('\n').length);
});

test('Aufgaben', () => {
  assert.equal(L.aufgabeTitel('solarsketch', ' Logo tauschen '), '[solarsketch] Logo tauschen');
  const a = L.aufgabeZerlegen({ number: 5, title: '[3dmoll] Mem trennen', labels: [{ name: 'daniel' }], html_url: 'u' });
  assert.equal(a.projekt, '3dmoll'); assert.equal(a.text, 'Mem trennen'); assert.equal(a.fuer, 'daniel');
});

test('Base64 mit Umlauten hin und zurück', () => {
  const t = 'Nächster Schritt: Größe prüfen – „ok“ ✓';
  assert.equal(L.b64dekodieren(L.b64kodieren(t)), t);
});

test('WERKZEUGE.md lesen', () => {
  const w = L.werkzeugeLesen(lies('WERKZEUGE.md'));
  assert.deepEqual(w.bereiche.map((b) => b.titel), ['Verkaufen', 'Eigene Web-Apps', 'Feste Läufe'], 'Abschnitte ohne Tabelle und „Doppelt“ fallen weg');
  const alle = w.bereiche.flatMap((b) => b.eintraege);
  assert.equal(alle.length, 7);
  const shop = alle.find((e) => e.name === 'Testshop');
  assert.equal(shop.link, 'https://example.org/shop');
  assert.equal(shop.status, 'läuft');
  assert.equal(shop.stand, '3 Produkte');
  assert.equal(alle.find((e) => e.name === 'Rechner').wofuer, 'Preise rechnen, siehe notiz');
  assert.equal(alle.find((e) => e.name === 'Böse').link, '', 'nur https');
  assert.equal(alle.find((e) => e.name === 'Altlast').link, '', 'kein http');
  assert.equal(alle.find((e) => e.name === 'Marktplatz').link, '');
  const laeufe = w.bereiche.find((b) => b.titel === 'Feste Läufe');
  assert.equal(laeufe.eintraege.length, 2);
  assert.deepEqual(laeufe.notizen, ['Alles, was von selbst läuft.', 'Erledigte Einmal-Läufe: Testprüfung (2026-11-01).']);
  assert.deepEqual(w.klaeren, ['Zwei Rechner, einer reicht.', 'Testshop hat zwei Konten.']);
});

test('Links aus Zellen', () => {
  assert.equal(L.linkAus('[a](projekte/x.md)'), 'https://github.com/MagellBinell/3DMOLL/blob/main/projekte/x.md');
  assert.equal(L.linkAus('[a](../geheim.md)'), '');
  assert.equal(L.linkAus('[a](data:text/html,x)'), '');
  assert.equal(L.linkAus('ohne Link'), '');
});

test('Tabellen allgemein', () => {
  const t = L.tabellenLesen(lies('GERAETE.md'));
  assert.deepEqual(t.map((x) => x.titel), ['Geräte, mit denen gearbeitet wird', 'Geräte, die eigenständig laufen', 'Maschinen', 'Konten und Dienste']);
  assert.deepEqual(t[0].kopf, ['Gerät', 'Rolle', 'Setup-Profil', 'Besonderheiten']);
  assert.equal(t[0].zeilen.length, 3, 'Trennzeile zählt nicht');
  assert.equal(t[0].zeilen[1].text[3], '', 'leere Zelle bleibt leer');
  assert.equal(t[2].zeilen[0].link[2], 'https://github.com/MagellBinell/3DMOLL/blob/main/projekte/zaehlanlage.md');
});

test('GERAETE.md lesen', () => {
  const g = L.geraeteLesen(lies('GERAETE.md'));
  assert.deepEqual(g.geraete.map((x) => x.name), ['Handy', 'Werkstatt-Laptop', 'Mini-PC Packplatz', 'Tafel-Rechner „tafel"', 'Steuerung LOGO! 8']);
  const handy = g.geraete[0];
  assert.equal(handy.zusatz, 'Testphone, TestOS'); assert.equal(handy.art, 'handy'); assert.equal(handy.eigen, false);
  assert.equal(g.geraete[2].rolle, 'läuft immer: Labels, rechner', 'Link in der Zelle wird zu Klartext');
  assert.equal(g.geraete[3].eigen, true); assert.equal(g.geraete[3].projekt, 'wecker');
  assert.equal(g.geraete[4].art, 'steuerung'); assert.equal(g.geraete[4].projekt, '', 'Strich ist kein Projekt');
  assert.deepEqual(g.maschinen.map((m) => [m.name, m.art, m.projekt]), [['Portalfräse', 'fraese', 'zaehlanlage'], ['Testdrucker P1', 'drucker', ''], ['Laser A5', 'laser', '']]);
  assert.equal(g.maschinen[0].daten, 'Eigenbau. 800 × 1600 mm, Spindel 3 kW');
  assert.equal(g.dienste.length, 2);
  assert.deepEqual(L.geraeteLesen(''), { geraete: [], maschinen: [], dienste: [] });
});

test('Läufe: Zeitplan aus dem Text', () => {
  const p = L.laufPlanLesen('automatisch Mo und Do 18:46, Cloud');
  assert.equal(p.art, 'zeitplan'); assert.deepEqual(p.tage, [1, 4]); assert.deepEqual(p.zeiten, ['18:46']); assert.equal(p.ort, 'Cloud');
  const t = L.laufPlanLesen('automatisch täglich 10:36 und 22:36, Mini-PC');
  assert.equal(t.tage, null); assert.deepEqual(t.zeiten, ['10:36', '22:36']); assert.equal(t.ort, 'Mini-PC');
  assert.equal(L.laufPlanLesen('Windows-Aufgabe „Sicherung“ am Mini-PC, täglich 03:17').zeiten[0], '03:17');
  assert.deepEqual(L.laufPlanLesen('automatisch So 9:05, Cloud').zeiten, ['09:05']);
  const iv = L.laufPlanLesen('Windows-Aufgabenplanung am Mini-PC, alle 2 h');
  assert.equal(iv.art, 'intervall'); assert.equal(iv.minuten, 120);
  assert.equal(L.laufPlanLesen('dauernd am Mini-PC').art, 'dauernd');
  const e = L.laufPlanLesen('einmalig 2026-12-27 10:00, Mini-PC');
  assert.equal(e.art, 'einmalig'); assert.equal(e.datum, '2026-12-27');
  assert.equal(L.laufPlanLesen('von Hand um 18:00').art, '', 'Uhrzeit ohne Tag und ohne „täglich“ ist kein Zeitplan');
  assert.equal(L.laufPlanLesen('').art, '');
});

test('Läufe: nächster Termin', () => {
  const di = new Date(2026, 11, 29, 0, 53); // Dienstag
  const n = (text, jetzt) => { const d = L.naechsterLauf(L.laufPlanLesen(text), jetzt || di); return d ? L.heute(d) + ' ' + L.uhrzeit(d) : null; };
  assert.equal(n('automatisch Mo und Do 18:46, Cloud'), '2026-12-31 18:46');
  assert.equal(n('automatisch täglich 10:36 und 22:36, Mini-PC'), '2026-12-29 10:36');
  assert.equal(n('automatisch täglich 10:36 und 22:36, Mini-PC', new Date(2026, 11, 29, 12, 0)), '2026-12-29 22:36');
  assert.equal(n('automatisch täglich 10:36 und 22:36, Mini-PC', new Date(2026, 11, 31, 23, 0)), '2027-01-01 10:36', 'über den Jahreswechsel');
  assert.equal(n('automatisch Di 18:00, Cloud', new Date(2026, 11, 29, 18, 0)), '2027-01-05 18:00', 'genau jetzt zählt nicht mehr');
  assert.equal(n('dauernd am Mini-PC'), null);
});

test('Läufe: letzter Stand', () => {
  assert.deepEqual(L.laufStandLesen('Zuletzt 2026-12-24 ohne Fehler. Zugriff nur auf …'), { zuletzt: '2026-12-24', uhrzeit: '', ok: true });
  assert.deepEqual(L.laufStandLesen('Angelegt 2026-12-18, zuletzt 2026-12-27 10:36 ohne Fehler'), { zuletzt: '2026-12-27', uhrzeit: '10:36', ok: true });
  assert.equal(L.laufStandLesen('Zuletzt 2026-12-20 fehlgeschlagen: Mini-PC nicht erreichbar').ok, false);
  assert.deepEqual(L.laufStandLesen('Details oben'), { zuletzt: '', uhrzeit: '', ok: null });
});

test('Zahlen und Zeiten', () => {
  assert.equal(L.zahl(1712), '1.712'); assert.equal(L.zahl(1234567.891, 2), '1.234.567,89'); assert.equal(L.zahl(-5), '−5'); assert.equal(L.zahl('x'), '–');
  assert.equal(L.euro(98.95), '98,95\u00a0€'); assert.equal(L.euro(2639.77), '2.640\u00a0€'); assert.equal(L.euro(0), '0\u00a0€'); assert.equal(L.euro(49), '49\u00a0€');
  const jetzt = new Date(2026, 11, 29, 12, 0);
  assert.equal(L.alterText(new Date(2026, 11, 29, 11, 59, 30), jetzt), 'gerade eben');
  assert.equal(L.alterText(new Date(2026, 11, 29, 11, 15), jetzt), 'vor 45 min');
  assert.equal(L.alterText(new Date(2026, 11, 29, 6, 0), jetzt), 'vor 6 h');
  assert.equal(L.alterText(new Date(2026, 11, 28, 10, 0), jetzt), 'gestern');
  assert.equal(L.alterText(new Date(2026, 11, 22, 12, 0), jetzt), 'vor 7 Tagen');
  assert.equal(L.alterText('kein Datum', jetzt), '');
  assert.equal(L.tagText(new Date(2026, 11, 29, 16, 45), jetzt), 'heute');
  assert.equal(L.tagText(new Date(2026, 11, 30, 0, 0), jetzt), 'morgen');
  assert.equal(L.tagText(new Date(2026, 11, 31, 15, 30), jetzt), 'Do 31.12.');
  assert.equal(L.tageBis(new Date(2027, 0, 4, 15, 30), jetzt), 6);
  assert.equal(L.heute(L.tagLesen('2026-12-30')), '2026-12-30', 'Datum ohne Uhrzeit ist Ortszeit');
  assert.equal(L.heute(L.tagLesen('2026-10')), '2026-10-01');
});

/* ---------- Zentrale: Bereiche, Logbuch, Lage, „Jetzt“ ---------- */

const projekte = () => L.projekteLesen(lies('PROJEKTE.md'));
const aufgabe = (nr, titel, labels, geaendert) => L.aufgabeZerlegen({ number: nr, title: titel, labels: labels.map((name) => ({ name })), html_url: 'u', created_at: '2026-11-01T10:00:00Z', updated_at: geaendert || '2026-11-01T10:00:00Z' });
const lageDatei = (name) => L.lageLesen(lies('lage/' + name + '.json'), name + '.json');
const JETZT = new Date(2026, 10, 10, 9, 0); // wie in den Klicktests: Di 10.11.2026 09:00

test('Bereiche: jedes Projekt, jede Aufgabe, jeder Werkzeug-Abschnitt hat genau einen', () => {
  assert.deepEqual(L.BEREICHE.map((b) => b.id), ['verkauf', 'werkstatt', 'programme', 'familie', 'automatik', 'geraete']);
  assert.equal(L.bereichVonLabel('gewerbe'), 'verkauf'); assert.equal(L.bereichVonLabel('elektronik'), 'werkstatt');
  assert.equal(L.bereichVonLabel('software'), 'programme'); assert.equal(L.bereichVonLabel('haus'), 'familie');
  assert.equal(L.bereichVonLabel('zentrale'), 'geraete'); assert.equal(L.bereichVonLabel('gibtsnicht'), '');
  for (const p of projekte()) assert.ok(L.bereichVonLabel(p.bereich), p.projekt + ' ohne Bereich');
  assert.equal(L.bereichVonWerkzeugen('Verkaufen und gefunden werden'), 'verkauf');
  assert.equal(L.bereichVonWerkzeugen('Bestellung, Rechnung, Versand, Zahlen'), 'verkauf');
  assert.equal(L.bereichVonWerkzeugen('Eigene Web-Apps'), 'programme'); assert.equal(L.bereichVonWerkzeugen('Feste Läufe'), 'automatik');
  assert.equal(L.bereichVonWerkzeugen('Haus'), 'familie'); assert.equal(L.bereichVonWerkzeugen('Doppelt oder unklar'), '');
  const P = projekte();
  assert.equal(L.bereichVonAufgabe(aufgabe(1, '[zaehlanlage] X', ['daniel']), P), 'werkstatt', 'Projekt entscheidet');
  assert.equal(L.bereichVonAufgabe(aufgabe(2, 'Ohne Projekt', ['daniel', 'gewerbe']), P), 'verkauf', 'sonst das Label');
  assert.equal(L.bereichVonAufgabe(aufgabe(3, 'Ganz ohne', ['daniel']), P), '');
});

test('Projekte: wie lange still', () => {
  assert.equal(L.heute(L.zuletztLesen('2026-10-28')), '2026-10-28');
  assert.equal(L.heute(L.zuletztLesen('2026-07')), '2026-07-31', 'nur Monat: Monatsende');
  assert.equal(L.zuletztLesen('irgendwann'), null);
  const s = L.schlafende(projekte(), JETZT, 30);
  assert.deepEqual(s.map((x) => x.projekt.projekt), [], 'aktive Projekte der Testdaten sind frisch');
  const alt = L.schlafende([{ projekt: 'a', status: 'aktiv', zuletzt: '2026-09' }, { projekt: 'b', status: 'ruht', zuletzt: '2026-01' }, { projekt: 'c', status: 'aktiv', zuletzt: '2026-11-01' }], JETZT, 30);
  assert.deepEqual(alt.map((x) => [x.projekt.projekt, x.tage]), [['a', 41]], 'nur aktive, nur ab 30 Tagen');
});

test('Logbuch aus Commits', () => {
  const c = (text, zeit, name) => ({ commit: { message: text, committer: { date: zeit }, author: { name: name || 'Claude' } } });
  const lb = L.logbuchLesen([
    c('zaehlanlage: Board getestet\n\nmehr Text', '2026-11-10T07:30:00Z'),
    c('Merge pull request #3 from a/b', '2026-11-09T12:00:00Z'),
    c('LAGE.md: Sender ergänzt', '2026-11-09T11:30:00Z'),
    c('PROJEKTE: zaehlanlage Status ruht (App)', '2026-11-09T11:00:00Z'),
    c('Geschaeft: Preis bleibt', '2026-11-08T10:00:00Z'),
    c('Ohne Doppelpunkt geschrieben', '2026-11-04T10:00:00Z'),
    c('', '2026-11-04T10:00:00Z'), { kaputt: true },
  ], projekte());
  assert.deepEqual(lb.map((e) => [e.projekt, e.text]), [['zaehlanlage', 'Board getestet'], ['', 'Sender ergänzt'], ['', 'zaehlanlage Status ruht'], ['geschaeft', 'Preis bleibt'], ['', 'Ohne Doppelpunkt geschrieben']]);
  assert.equal(lb[1].thema, 'lage.md', 'Doku zur Lage gehört ins Logbuch, nur Merges fallen weg');
  assert.equal(lb[2].vonApp, true); assert.equal(lb[2].thema, 'projekte');
  assert.equal(L.uhrzeit(lb[0].zeit), '08:30', 'Ortszeit');
  const b = L.bewegung(lb, 7, JETZT);
  assert.deepEqual(b.proTag.map((t) => t.zahl), [1, 0, 0, 0, 1, 2, 1], 'ältester Tag zuerst, heute zuletzt');
  assert.deepEqual(b.projekte, [{ projekt: 'geschaeft', zahl: 1 }, { projekt: 'zaehlanlage', zahl: 1 }]);
  assert.equal(b.gesamt, 5); assert.equal(b.tageBekannt, 7);
  const kurz = L.bewegung(lb.slice(0, 3), 7, JETZT, true); // nur die jüngsten drei geladen, der älteste von gestern
  assert.deepEqual(kurz.proTag.map((t) => Boolean(t.offen)), [true, true, true, true, true, true, false], 'vor dem ältesten Eintrag ist nichts bekannt, sein eigener Tag ist angeschnitten');
  assert.equal(kurz.tageBekannt, 1);
});

test('Lage lesen: streng und ohne Fremdes', () => {
  const shop = lageDatei('shop');
  assert.equal(shop.ok, true); assert.equal(shop.schreiber, 'Lage-Lauf'); assert.equal(shop.gueltigMin, 780);
  assert.equal(shop.daten.offen.length, 1); assert.deepEqual(shop.daten.offen[0].posten, [{ artikel: 'Testbrett Eiche', menge: 2 }]);
  assert.equal(shop.daten.tage30.umsatz_eur, 480); assert.equal(shop.daten.tage7.sitzungen, 41);
  const fremd = L.lageLesen(JSON.stringify({ stand: '2026-11-10T06:00:00+01:00', daten: {
    offen: [{ nr: '#1', name: 'Erika Muster', anschrift: 'Weg 1', posten: 'kaputt', betrag_eur: '12,50' }], tage7: 'x', bestand: [{ stueck: 3 }, { artikel: 'A', stueck: true }], geheim: 1 } }), 'shop.json');
  assert.deepEqual(fremd.daten.offen, [{ nr: '#1', datum: '', land: '', betrag_eur: null, posten: [] }], 'unbekannte Felder fallen weg, Falsches wird leer');
  assert.deepEqual(fremd.daten.bestand, [{ artikel: 'A', stueck: null }]);
  assert.equal(fremd.daten.tage7.umsatz_eur, null); assert.equal('geheim' in fremd.daten, false);
  assert.equal(L.lageLesen('{kaputt', 'shop.json').grund, 'kein gültiges JSON');
  assert.equal(L.lageLesen('{}', 'shop.json').ok, false);
  assert.match(L.lageLesen(JSON.stringify({ stand: '2026-11-10T06:00:00' }), 'shop.json').grund, /Zeitzone/);
  assert.equal(L.lageLesen(JSON.stringify({ stand: '2026-11-10T06:00:00Z' }), 'kunden.json').grund, 'unbekannter Sender');
  const t = lageDatei('termine');
  assert.deepEqual(t.daten.termine.map((x) => [x.titel, x.ganztags]), [['Ferien', true], ['Turnen', false], ['Geburtstag', true]]);
  const l = L.lageLesen(JSON.stringify({ stand: '2026-11-10T06:00:00+01:00', daten: { laeufe: [{ name: 'X', ende: 'super', zuletzt: 'gestern' }, { ende: 'ok' }] } }), 'laeufe.json');
  assert.deepEqual(l.daten.laeufe, [{ name: 'X', ort: '', aktiv: true, zuletzt: '', naechster: '', ende: 'nie', hinweis: '' }]);
});

test('Lage: frisch, alt, still', () => {
  const shop = lageDatei('shop'); // Stand 06:41, gilt 780 min
  assert.equal(L.lageStufe(shop, JETZT), 'frisch');
  assert.equal(L.lageStufe(shop, new Date(2026, 10, 10, 19, 41)), 'frisch', 'genau an der Grenze');
  assert.equal(L.lageStufe(shop, new Date(2026, 10, 10, 19, 42)), 'alt');
  assert.equal(L.lageStufe(shop, new Date(2026, 10, 11, 21, 41)), 'alt');
  assert.equal(L.lageStufe(shop, new Date(2026, 10, 11, 21, 42)), 'still', 'über dem Dreifachen: kein Signal');
  assert.equal(L.lageStufe(L.lageLesen('{', 'shop.json'), JETZT), 'still');
  const lage = L.lageSammeln([shop, lageDatei('etsy'), L.lageLesen('{', 'laeufe.json')], new Date(2026, 10, 12, 9, 0));
  assert.equal(lage.shop.stufe, 'still'); assert.equal(lage.etsy.stufe, 'frisch'); assert.equal(lage.laeufe.ok, false);
  assert.equal(L.lageDaten(lage, 'shop'), null, 'stille Sender liefern keine Zahlen mehr');
  assert.equal(L.lageDaten(lage, 'etsy').umsatz_eur, 412.3);
  assert.equal(L.lageDaten(lage, 'termine'), null); assert.equal(L.lageDaten({}, 'shop'), null);
});

test('Termine der Reihe nach', () => {
  const t = lageDatei('termine').daten.termine;
  const namen = (jetzt, tage) => L.termineAb(t, jetzt, tage).map((x) => x.titel);
  assert.deepEqual(namen(JETZT, 3), ['Ferien', 'Turnen', 'Geburtstag']);
  assert.deepEqual(namen(JETZT, 0), ['Ferien', 'Turnen'], 'nur heute');
  assert.deepEqual(namen(new Date(2026, 10, 10, 17, 0), 0), ['Ferien', 'Turnen'], 'läuft gerade noch');
  assert.deepEqual(namen(new Date(2026, 10, 10, 19, 0), 0), ['Ferien'], 'vorbei');
  assert.deepEqual(namen(new Date(2026, 10, 14, 9, 0), 3), ['Ferien'], 'letzter Ferientag zählt mit');
  assert.deepEqual(namen(new Date(2026, 10, 15, 9, 0), 3), []);
});

test('Jetzt: feste Leiter', () => {
  const P = projekte();
  const A = [
    aufgabe(11, '[zaehlanlage] Board löten', ['daniel', 'elektronik'], '2026-11-09T10:00:00Z'),
    aufgabe(12, '[geschaeft] Angebot schreiben', ['daniel', 'gewerbe'], '2026-11-03T10:00:00Z'),
    aufgabe(13, '[solarsketch] Preis festlegen', ['daniel', 'software'], '2026-11-02T10:00:00Z'),
    aufgabe(14, '[geschaeft] Marketing: Titel ändern', ['daniel', 'marketing', 'gewerbe'], '2026-11-01T10:00:00Z'),
    aufgabe(15, '[3dmoll] Wartet auf Lieferung', ['daniel', 'blockiert']),
    aufgabe(16, '[zaehlanlage] Firmware', ['claude', 'elektronik']),
  ];
  const ohneLage = L.jetztLeiter({ aufgaben: A, projekte: P, lage: {}, jetzt: JETZT });
  assert.deepEqual(ohneLage.map((x) => [x.stufe, x.aufgabe.nr]), [[4, 14], [5, 12], [5, 13], [6, 11]], 'Ja zuerst, dann Geld (zuletzt bewegtes Projekt vorn), dann der Rest');
  assert.equal(ohneLage[0].weil, 'Claude wartet nur auf dein Ja.');
  assert.equal(ohneLage[1].weil, 'Geld zuerst: geschaeft zuletzt bewegt Sa 7.11.');
  assert.ok(!ohneLage.some((x) => x.aufgabe.nr === 15 || x.aufgabe.nr === 16), 'blockiert und Claudes Aufgaben fehlen');
  assert.deepEqual(L.lageSatz(ohneLage, {}), { stufe: 'ruhig', text: 'Nichts gemeldet' });

  const weg = L.jetztLeiter({ aufgaben: A, projekte: P, lage: {}, jetzt: JETZT, verschoben: { 14: '2026-11-10', 12: '2026-11-09' } });
  assert.deepEqual(weg.map((x) => x.aufgabe.nr), [12, 13, 11], 'heute weggelegt fehlt, gestern weggelegt ist wieder da');

  const lage = L.lageSammeln(['shop', 'etsy', 'laeufe', 'termine'].map(lageDatei), JETZT);
  const mit = L.jetztLeiter({ aufgaben: A, projekte: P, lage, jetzt: JETZT });
  assert.deepEqual(mit.slice(0, 3).map((x) => [x.stufe, x.art]), [[1, 'versand'], [3, 'knapp'], [4, 'aufgabe']]);
  assert.equal(mit[0].titel, '1 Bestellung bei Shopify wartet auf Versand', 'ohne Sender versand zählt nur Shopify, und das steht da');
  assert.equal(mit[0].weil, 'Die älteste ist von gestern.');
  assert.equal(mit[1].titel, 'Testbrett Eiche: nur noch 2');
  assert.equal(L.versandZahl(lage), 1); assert.equal(L.versandZahl({}), null, 'ohne Sender keine Zahl, auch keine Null');
  const versand = L.lageLesen(JSON.stringify({ stand: '2026-11-10T08:50:00+01:00', gueltig_min: 130, daten: { bereit: 3, aelteste: '2026-11-08', posten: [{ artikel: 'A', menge: 1, kanal: 'Etsy' }] } }), 'versand.json');
  const beide = L.lageSammeln([lageDatei('shop'), versand], JETZT);
  assert.deepEqual(L.versandLage(beide), { zahl: 3, nurShopify: false, aelteste: '2026-11-08', quelle: 'versand' }, 'der Sender versand kennt beide Kanäle: nicht doppelt zählen');
  assert.equal(L.jetztLeiter({ aufgaben: [], projekte: P, lage: beide, jetzt: JETZT })[0].titel, '3 Bestellungen warten auf Versand');
  assert.equal(L.versandLage(L.lageSammeln([lageDatei('shop'), versand], new Date(2026, 10, 10, 18, 0))).quelle, 'shop', 'ist versand still, zählt wieder Shopify');
  assert.deepEqual(L.lageSatz(mit, lage), { stufe: 'achtung', text: 'Versand wartet' });

  const kaputt = lageDatei('laeufe'); kaputt.daten.laeufe[0].ende = 'fehler';
  const stoer = L.jetztLeiter({ aufgaben: [], projekte: P, lage: L.lageSammeln([kaputt], JETZT), jetzt: JETZT });
  assert.deepEqual(stoer.map((x) => [x.art, x.titel]), [['stoerung', 'Montagslauf ist fehlgeschlagen']]);
  assert.deepEqual(L.lageSatz(stoer, {}), { stufe: 'fehler', text: '1 Störung' });
  assert.deepEqual(L.lageSatz([], L.lageSammeln([lageDatei('laeufe')], JETZT)), { stufe: 'ok', text: 'Alles läuft' });
  assert.deepEqual(L.lageSatz([], L.lageSammeln([lageDatei('etsy')], JETZT)), { stufe: 'ruhig', text: 'Nichts gemeldet' }, 'Wochenzahlen von Etsy sagen nichts über die Läufe');
  assert.deepEqual(L.lageSatz([], L.lageSammeln([lageDatei('laeufe'), lageDatei('etsy')], new Date(2026, 10, 11, 9, 0))), { stufe: 'ruhig', text: 'Nichts gemeldet' }, 'alter Sender laeufe: nicht mehr „Alles läuft“');
  assert.equal(L.heute(L.letzteMeldung(L.lageSammeln([lageDatei('laeufe'), lageDatei('etsy')], JETZT))), '2026-11-10');
  assert.equal(L.letzteMeldung({}), null);

  const alt = L.jetztLeiter({ aufgaben: [], projekte: P, lage: L.lageSammeln([lageDatei('shop')], new Date(2026, 10, 13, 9, 0)), jetzt: new Date(2026, 10, 13, 9, 0) });
  assert.deepEqual(alt, [], 'ein stiller Sender löst nichts mehr aus');
});

test('Prüfer-Befunde: nichts raten, nichts durchlassen', () => {
  // Projektdatei außerhalb von projekte/: die Zeile zählt nicht (der Pfad ginge sonst an die GitHub-API)
  const md = '| [gut](projekte/gut.md) | haus | aktiv | – | – | x | 2026-11 |\n| [boese](../../../user) | haus | aktiv | – | – | x | 2026-11 |\n| [auch](projekte/../REGELN.md) | haus | aktiv | – | – | x | 2026-11 |';
  assert.deepEqual(L.projekteLesen(md).map((p) => p.projekt), ['gut']);
  // Zahlen: nur echte Zahlen, Anzahlen nie negativ
  const d = L.lageLesen(JSON.stringify({ stand: '2026-11-10T06:00:00+01:00', daten: { tage7: { umsatz_eur: ' ', bestellungen: -3, sitzungen: [] }, tage30: { umsatz_eur: -12.5 },
    artikel_aktiv: '5', bestand: [{ artikel: 'A', stueck: '' }, { artikel: 'B', stueck: -1 }, { artikel: 'C', stueck: 0 }] } }), 'shop.json').daten;
  assert.deepEqual(d.tage7, { umsatz_eur: null, bestellungen: null, sitzungen: null });
  assert.equal(d.tage30.umsatz_eur, -12.5, 'Geld darf negativ sein (Erstattung)');
  assert.equal(d.artikel_aktiv, null); assert.deepEqual(d.bestand.map((b) => b.stueck), [null, null, 0]);
  assert.deepEqual(L.knappe({ shop: { ok: true, stufe: 'frisch', daten: d } }).map((b) => b.artikel), ['C'], 'leer oder negativ ist nicht „nur noch 0“');
  // Stand aus der Zukunft
  const zukunft = L.lageLesen(JSON.stringify({ stand: '2026-11-10T12:00:00+01:00', daten: {} }), 'shop.json');
  assert.equal(L.lageStufe(zukunft, JETZT), 'still'); assert.equal(L.lageStufe(zukunft, new Date(2026, 10, 10, 11, 55)), 'frisch', 'ein paar Minuten Uhrenabweichung sind in Ordnung');
  // Namen wie in GERAETE.md, mit oder ohne Klammer
  assert.equal(L.gleicherName('Portalfräse (Eigenbau)', 'Portalfräse'), true); assert.equal(L.gleicherName('mini-pc packplatz', 'Mini-PC Packplatz (SOYO M5)'), true);
  assert.equal(L.gleicherName('Portalfräse', 'Fräse'), false); assert.equal(L.gleicherName('', ''), false);
  // Geld im schmalen Feld
  assert.deepEqual(L.euroKurz(197.9), { wert: '198', einheit: '€' }); assert.deepEqual(L.euroKurz(1410.71), { wert: '1,4', einheit: 'T€' });
  assert.deepEqual(L.euroKurz(12840), { wert: '13', einheit: 'T€' }); assert.deepEqual(L.euroKurz(null), { wert: '–', einheit: '' });
  // „zuletzt“ ohne erfundenen Tag, Sätze mit genau einem Punkt
  assert.equal(L.zuletztText('2026-11-07', JETZT), 'Sa 7.11.'); assert.equal(L.zuletztText('2026-10', JETZT), 'im Oktober'); assert.equal(L.zuletztText('2025-07', JETZT), 'im Juli 2025');
  assert.equal(L.zuletztText('bald', JETZT), '');
  assert.equal(L.punkt('von Sa 7.11.'), 'von Sa 7.11.'); assert.equal(L.punkt('Wartet auf dich'), 'Wartet auf dich.');
  const leiter = L.jetztLeiter({ aufgaben: [aufgabe(1, '[wecker] Uhr stellen', ['daniel'])], projekte: projekte(), lage: {}, jetzt: JETZT });
  assert.equal(leiter[0].weil, 'wecker zuletzt bewegt im Juli.');
  // Wochentage als Bereich
  assert.deepEqual(L.laufPlanLesen('automatisch Mo–Fr 07:30, Cloud').tage, [1, 2, 3, 4, 5]);
  assert.deepEqual(L.laufPlanLesen('automatisch Sa bis Mo 07:30').tage, [0, 1, 6]);
  assert.deepEqual(L.laufPlanLesen('automatisch Mo-Mi und Sa 07:30').tage, [1, 2, 3, 6]);
});

test('Lager: Liste lesen', () => {
  const l = L.lagerLesen(lies('lager/bestand.md'), 'lager/bestand.md');
  assert.equal(l.length, 6);
  const s = l.find((e) => e.was === 'Testschalter');
  assert.deepEqual(s, { datei: 'lager/bestand.md', box: 'B001', platz: 'R1-2', zone: 'Elektro', was: 'Testschalter', kenndaten: 'Marke X, C 20, 3-polig',
    menge: '2', fuer: '', gesehen: '2026-11-01', notiz: 'vom Aufdruck gelesen', unsicher: false });
  const z = l.find((e) => e.was === 'Testzange');
  assert.equal(z.unsicher, true);
  assert.equal(z.notiz, 'Marke nicht lesbar');
  assert.equal(l.find((e) => e.was === 'Testwinkel').platz, '', '„–“ ist kein Platz');
  const p = l.find((e) => e.was === 'Testplatine');
  assert.equal(p.kenndaten, 'ESP32, DevKit');
  assert.equal(p.notiz, 'Datenblatt', 'Links werden zu Text');
  assert.deepEqual(L.lagerLesen('# Nichts\n\n| Werkzeug | Wofür |\n| --- | --- |\n| A | B |\n'), [], 'fremde Tabellen zählen nicht');
  assert.deepEqual(L.lagerLesen('| Behälter | Bezeichnung | Menge |\n| --- | --- | --- |\n| K1 | Draht | 3 m |\n| | ohne Box | 1 |\n').map((e) => [e.box, e.was, e.menge]), [['K1', 'Draht', '3 m']]);
  assert.ok(L.LAGERDATEI.test('lager/bestand.md') && L.LAGERDATEI.test('lager/elektro.md'));
  assert.ok(!L.LAGERDATEI.test('lager/../REGELN.md') && !L.LAGERDATEI.test('projekte/lager.md') && !L.LAGERDATEI.test('lager/unter/x.md'));
});

test('Lager: Stufen, knapp, Boxen', () => {
  assert.deepEqual(['viel', 'Einige', 'wenig', 'leer', '3', '0', '3 m', '', '–'].map(L.lagerStufe), ['viel', 'einige', 'wenig', 'leer', 'zahl', 'leer', '', '', '']);
  const l = L.lagerLesen(lies('lager/bestand.md'), 'lager/bestand.md');
  assert.deepEqual(L.lagerKnapp(l).map((e) => e.was), ['Testwinkel', 'Testspray']);
  const b = L.lagerBoxen([...l].reverse());
  assert.deepEqual(b.map((x) => [x.box, x.platz, x.teile.length]), [['B001', 'R1-2', 3], ['B002', '', 2], ['B010', 'S1-1', 1]], 'B002 vor B010, Platz je Box');
  assert.deepEqual(L.lagerBoxen([{ box: 'B10' }, { box: 'B2' }]).map((x) => x.box), ['B2', 'B10']);
  assert.deepEqual(L.lagerBoxen([]), []);
});

test('Lager: Suche', () => {
  const l = L.lagerLesen(lies('lager/bestand.md'), 'lager/bestand.md');
  const was = (q) => L.lagerSuchen(l, q).map((e) => e.was);
  assert.equal(was('').length, 6);
  assert.deepEqual(was('c20'), ['Testschalter'], '„c20“ findet „C 20“');
  assert.deepEqual(was('MESSING zoll'), ['Testwinkel'], 'alle Wörter, Groß und Klein egal');
  assert.deepEqual(was('b001 werkzeug'), ['Testzange']);
  assert.deepEqual(was('r1-2').length, 3, 'nach dem Platz suchen');
  assert.deepEqual(was('kunde'), ['Testplatine']);
  assert.deepEqual(was('testschalter messing'), [], 'Wörter aus zwei Zeilen treffen keine');
  assert.deepEqual(was('1el'), [], 'Felder werden nicht aneinandergehängt');
});

test('Lager: Menge setzen ändert nur diese eine Zelle', () => {
  const md = lies('lager/bestand.md');
  const l = L.lagerLesen(md, 'lager/bestand.md');
  const spray = l.find((e) => e.was === 'Testspray');
  const neu = L.lagerMengeSetzen(md, spray, 'viel');
  const a = md.split('\n'), b = neu.split('\n');
  assert.equal(a.length, b.length);
  const diff = a.map((z, i) => (z === b[i] ? null : i)).filter((i) => i !== null);
  assert.equal(diff.length, 1);
  assert.equal(a[diff[0]], '| B002 | – | Verbrauch | Testspray | 400 ml | leer | – | 2026-11-03 | – |');
  assert.equal(b[diff[0]], '| B002 | – | Verbrauch | Testspray | 400 ml | viel | – | 2026-11-03 | – |');
  assert.equal(L.lagerLesen(neu).find((e) => e.was === 'Testspray').menge, 'viel');
  // Zeile mit Formatierung in den Kenndaten wird trotzdem erkannt, die Formatierung bleibt stehen.
  const platine = L.lagerMengeSetzen(md, l.find((e) => e.was === 'Testplatine'), '0');
  assert.ok(platine.includes('| B010 | S1-1 | Elektronik | Testplatine | ESP32, `DevKit` | 0 | Kunde |'));
  assert.equal(L.lagerMengeSetzen(md, spray, 'leer'), md, 'gleiche Menge: Datei bleibt gleich');
  assert.throws(() => L.lagerMengeSetzen(md, spray, 'ganz viel'), /geht nicht/);
  assert.throws(() => L.lagerMengeSetzen(md, spray, 'a|b', true), /geht nicht/);
  assert.throws(() => L.lagerMengeSetzen(md, spray, ''), /geht nicht/);
  assert.ok(L.lagerMengeSetzen(md, spray, '3 Rollen', true).includes('| Testspray | 400 ml | 3 Rollen |'), 'Rückgängig darf den alten Wortlaut zurückschreiben');
  assert.ok(L.lagerMengeSetzen(md, spray, '', true).includes('| Testspray | 400 ml | – |'), 'leerer alter Wert wird wieder „–“');
  assert.throws(() => L.lagerMengeSetzen(md, { box: 'B099', was: 'Gibtsnicht', kenndaten: '' }, 'leer'), /steht nicht mehr/);
  const doppelt = md + '| B002 | – | Verbrauch | Testspray | 400 ml | 1 | – | 2026-11-04 | – |\n';
  assert.throws(() => L.lagerMengeSetzen(doppelt, spray, 'viel'), /mehrfach/);
  // Gleicher Name in einer anderen Box bleibt unberührt.
  const zwei = md + '| B003 | – | Verbrauch | Testspray | 400 ml | 5 | – | 2026-11-04 | – |\n';
  const z = L.lagerMengeSetzen(zwei, spray, 'wenig');
  assert.ok(z.includes('| B003 | – | Verbrauch | Testspray | 400 ml | 5 |') && z.includes('| B002 | – | Verbrauch | Testspray | 400 ml | wenig |'));
});

// Welche Zeilen sich zwischen zwei Fassungen unterscheiden (gleiche Zeilenzahl vorausgesetzt).
const andereZeilen = (a, b) => { const x = a.split('\n'), y = b.split('\n'); assert.equal(x.length, y.length); return x.map((z, i) => (z === y[i] ? null : i)).filter((i) => i !== null); };

test('Lager: Eingaben aus dem Formular säubern', () => {
  assert.deepEqual(L.lagerEintrag({ box: ' b3 ', was: '  Kabel|binder\n schwarz ', kenndaten: '`200 mm`, **4,8**', menge: '-', notiz: '? nur so', platz: 'r2-3', zone: 'Elektro', fuer: '' }),
    { box: 'B003', platz: 'r2-3', zone: 'Elektro', was: 'Kabel/binder schwarz', kenndaten: '200 mm, 4,8', menge: '', fuer: '', notiz: 'nur so' });
  assert.equal(L.lagerEintrag({ box: 'P-zaehlanlage', was: 'x' }).box, 'P-zaehlanlage', 'andere Namen bleiben, wie sie sind');
  assert.equal(L.lagerEintrag({ box: 'k 12', was: 'x' }).box, 'K012');
  assert.equal(L.lagerEintrag({ box: 'B1', was: 'x'.repeat(500) }).was.length, 120);
  assert.throws(() => L.lagerEintrag({ box: 'B001', was: '  ' }), /Name fehlt/);
  assert.throws(() => L.lagerEintrag({ box: '–', was: 'x' }), /Box fehlt/);
  assert.throws(() => L.lagerEintrag(null), /Name fehlt/);
});

test('Lager: Teil hinzufügen', () => {
  const md = lies('lager/bestand.md');
  // In eine Box mit Platz: hinter ihre letzte Zeile, der Platz kommt von der Box, sonst ändert sich nichts.
  const a = L.lagerHinzufuegen(md, { box: 'b1', was: 'Testdraht', kenndaten: '1,5 mm²', menge: '5', zone: 'Elektro' }, '2026-11-10');
  const za = a.split('\n'), zm = md.split('\n');
  assert.equal(za.length, zm.length + 1);
  const nr = za.findIndex((z) => z.includes('Testdraht'));
  assert.equal(za[nr], '| B001 | R1-2 | Elektro | Testdraht | 1,5 mm² | 5 | – | 2026-11-10 | – |');
  assert.ok(za[nr - 1].includes('Testzange') && za[nr + 1].includes('Testwinkel'), 'steht bei seiner Box');
  assert.deepEqual([...za.slice(0, nr), ...za.slice(nr + 1)], zm, 'alle anderen Zeilen unverändert');
  const gelesen = L.lagerLesen(a).find((e) => e.was === 'Testdraht');
  assert.deepEqual([gelesen.box, gelesen.platz, gelesen.menge, gelesen.gesehen, gelesen.unsicher], ['B001', 'R1-2', '5', '2026-11-10', false]);
  // Neue Box: ans Ende der Tabelle.
  const b = L.lagerHinzufuegen(md, { box: 'B011', was: 'Testrohr', platz: 'R3-1' }, '2026-11-10').split('\n');
  assert.equal(b[b.findIndex((z) => z.includes('Testplatine')) + 1], '| B011 | R3-1 | – | Testrohr | – | – | – | 2026-11-10 | – |');
  // Platz für eine Box ohne Platz: die ganze Box bekommt ihn, nur in der Zelle Platz.
  const c = L.lagerHinzufuegen(md, { box: 'B002', was: 'Testmuffe', platz: 'R2-1', menge: '1' }, '2026-11-10');
  assert.deepEqual(L.lagerLesen(c).filter((e) => e.box === 'B002').map((e) => [e.was, e.platz]), [['Testwinkel', 'R2-1'], ['Testspray', 'R2-1'], ['Testmuffe', 'R2-1']]);
  assert.ok(c.includes('| B002 | R2-1 | Sanitär | Testwinkel | 1/2 Zoll, Messing | wenig | zaehlanlage | 2026-11-03 | – |'));
  assert.deepEqual(L.lagerLesen(c).filter((e) => e.box !== 'B002'), L.lagerLesen(md).filter((e) => e.box !== 'B002'), 'andere Boxen unberührt');
  // Doppelt geht nicht, auch nicht mit anderer Schreibweise der Box.
  assert.throws(() => L.lagerHinzufuegen(md, { box: 'b2', was: 'Testspray', kenndaten: '400 ml' }, '2026-11-10'), /steht schon in B002/);
  assert.ok(L.lagerHinzufuegen(md, { box: 'B002', was: 'Testspray', kenndaten: '200 ml' }, '2026-11-10').includes('| Testspray | 200 ml |'), 'andere Kenndaten sind ein anderes Teil');
  // Was eingetippt wird, kommt beim Lesen genauso wieder heraus (sonst fände die App die Zeile später nicht).
  const roh = { box: 'B001', was: 'Ader|end`hülse` [rot](x)', kenndaten: '**1 mm²**  isoliert', menge: 'viel', notiz: '?? unklar' };
  const e = L.lagerEintrag(roh), d = L.lagerLesen(L.lagerHinzufuegen(md, roh, '2026-11-10')).find((x) => x.was === e.was);
  assert.deepEqual([d.box, d.was, d.kenndaten, d.menge, d.notiz, d.unsicher], ['B001', 'Ader/endhülse rot', '1 mm² isoliert', 'viel', 'unklar', false]);
  // Leere Liste und fehlende Tabelle.
  const leer = L.lagerNeueDatei();
  assert.deepEqual(L.lagerLesen(leer), []);
  const erste = L.lagerHinzufuegen(leer, { box: 'B001', was: 'Erstes Teil', menge: '1' }, '2026-11-10');
  assert.deepEqual(L.lagerLesen(erste).map((x) => [x.box, x.was, x.menge, x.gesehen]), [['B001', 'Erstes Teil', '1', '2026-11-10']]);
  assert.ok(erste.endsWith('| B001 | – | – | Erstes Teil | – | 1 | – | 2026-11-10 | – |\n'));
  assert.throws(() => L.lagerHinzufuegen('# Nur Text\n', { box: 'B001', was: 'x' }, '2026-11-10'), /keine Tabelle/);
  // Andere Spaltenfolge und eine fremde Spalte: die Zeile passt sich der Tabelle an.
  const andersrum = '| Was | Foto | Box | Menge |\n| --- | --- | --- | --- |\n| Alt | ja | B001 | 1 |\n';
  assert.equal(L.lagerHinzufuegen(andersrum, { box: 'B001', was: 'Neu', menge: '2', kenndaten: 'fällt weg' }, '2026-11-10'), andersrum + '| Neu | – | B001 | 2 |\n');
});

test('Lager: Teil ändern, entfernen, Platz der Box', () => {
  const md = lies('lager/bestand.md');
  const l = L.lagerLesen(md, 'lager/bestand.md');
  const zange = l.find((e) => e.was === 'Testzange');
  // Ändern: nur diese Zeile; wer sie ändert, hat das Teil gesehen, das „?“ fällt weg.
  const a = L.lagerAendern(md, zange, { ...zange, kenndaten: 'klein, Marke Y', menge: '2', notiz: 'Marke stand innen' }, '2026-11-10');
  const diff = andereZeilen(md, a);
  assert.equal(diff.length, 1);
  assert.equal(a.split('\n')[diff[0]], '| B001 | R1-2 | Werkzeug | Testzange | klein, Marke Y | 2 | – | 2026-11-10 | Marke stand innen |');
  assert.equal(L.lagerLesen(a).find((e) => e.was === 'Testzange').unsicher, false);
  // In eine andere Box gelegt: die Zeile bekommt deren Platz, sonst ändert sich nichts.
  const b = L.lagerAendern(md, zange, { ...zange, box: 'B010', platz: '' }, '2026-11-10');
  assert.equal(andereZeilen(md, b).length, 1);
  assert.deepEqual(L.lagerLesen(b).filter((e) => e.box === 'B010').map((e) => [e.was, e.platz]), [['Testzange', 'S1-1'], ['Testplatine', 'S1-1']], 'die Zeile bleibt an ihrer Stelle in der Datei');
  // Neuer Platz im Formular gilt für die ganze Box.
  const c = L.lagerAendern(md, zange, { ...zange, platz: 'R9-9' }, '2026-11-10');
  assert.deepEqual(L.lagerLesen(c).filter((e) => e.box === 'B001').map((e) => e.platz), ['R9-9', 'R9-9', 'R9-9']);
  assert.equal(andereZeilen(md, c).length, 3);
  // Leerer Platz im Formular lässt den Platz, wie er ist.
  assert.equal(L.lagerLesen(L.lagerAendern(md, zange, { ...zange, platz: '' }, '2026-11-10')).find((e) => e.was === 'Testzange').platz, 'R1-2');
  // Fremde Spalten und Einrückung bleiben stehen.
  const fremd = '  | Box | Was | Foto | Menge |\n  | --- | --- | --- | --- |\n  | B001 | Alt | **ja** | 1 |\n';
  assert.equal(L.lagerAendern(fremd, { box: 'B001', was: 'Alt', kenndaten: '' }, { box: 'B001', was: 'Neu', menge: '3' }, '2026-11-10'), fremd.replace('| B001 | Alt | **ja** | 1 |', '| B001 | Neu | **ja** | 3 |'));
  // Nicht auf ein vorhandenes Teil umbenennen, nicht raten.
  assert.throws(() => L.lagerAendern(md, zange, { ...zange, was: 'Testklemme', kenndaten: '2,5 mm², grau' }, '2026-11-10'), /steht schon in B001/);
  assert.throws(() => L.lagerAendern(md, { box: 'B099', was: 'Gibtsnicht', kenndaten: '' }, { box: 'B099', was: 'x' }, '2026-11-10'), /steht nicht mehr/);
  assert.throws(() => L.lagerAendern(md, zange, { ...zange, was: '' }, '2026-11-10'), /Name fehlt/);

  // Entfernen: genau diese Zeile.
  const weg = L.lagerEntfernen(md, zange);
  assert.equal(weg, md.replace('| B001 | R1-2 | Werkzeug | Testzange | klein | 1 | – | 2026-11-01 | ? Marke nicht lesbar |\n', ''));
  assert.throws(() => L.lagerEntfernen(weg, zange), /steht nicht mehr/);

  // Platz der Box: nur die Zelle Platz in ihren Zeilen.
  const p = L.lagerPlatzSetzen(md, 'B002', ' R2|4 ');
  const pd = andereZeilen(md, p);
  assert.equal(pd.length, 2);
  assert.deepEqual(pd.map((i) => p.split('\n')[i]), ['| B002 | R2/4 | Sanitär | Testwinkel | 1/2 Zoll, Messing | wenig | zaehlanlage | 2026-11-03 | – |', '| B002 | R2/4 | Verbrauch | Testspray | 400 ml | leer | – | 2026-11-03 | – |']);
  assert.equal(L.lagerPlatzSetzen(p, 'B002', ''), md, 'leer heißt wieder „–“');
  assert.throws(() => L.lagerPlatzSetzen(md, 'B099', 'R1-1'), /steht nicht mehr/);
  assert.throws(() => L.lagerPlatzSetzen('| Box | Was |\n| --- | --- |\n| B1 | x |\n', 'B1', 'R1-1'), /keine Spalte Platz/);

  // Nächste freie Box.
  assert.equal(L.lagerNaechsteBox(l), 'B011');
  assert.equal(L.lagerNaechsteBox([]), 'B001');
  assert.equal(L.lagerNaechsteBox([{ box: 'P-test' }, { box: 'B7' }, { box: 'K900' }]), 'B008');
});

test('Lager: Ort vorn im Platz', () => {
  const o = (p) => { const x = L.lagerOrt(p); return [x.ort, x.stelle]; };
  assert.deepEqual(o('UL R1-2'), ['UL', 'R1-2']);
  assert.deepEqual(o(' NUL   S2 links '), ['NUL', 'S2 links']);
  assert.deepEqual(o('UL'), ['UL', ''], 'Ort allein: Regal noch offen');
  assert.deepEqual(o('ÖL 3'), ['ÖL', '3']);
  assert.deepEqual(o('R1-2'), ['', 'R1-2'], 'Buchstabe und Ziffer ist ein Regal, kein Ort');
  assert.deepEqual(o('im Keller'), ['', 'im Keller'], 'klein geschrieben ist kein Ort');
  assert.deepEqual(o('Ul R1'), ['', 'Ul R1']);
  assert.deepEqual(o('ABCD R1'), ['', 'ABCD R1'], 'vier Buchstaben sind kein Kürzel');
  assert.deepEqual(o('ULR1'), ['', 'ULR1']);
  assert.deepEqual(o(''), ['', '']);
  assert.deepEqual(o(null), ['', '']);

  const teile = [
    { box: 'B001', platz: 'UL R1-2', was: 'a' }, { box: 'B001', platz: 'UL R1-2', was: 'b' },
    { box: 'B002', platz: 'NU R1-2', was: 'c' }, { box: 'B003', platz: '', was: 'd' }, { box: 'B004', platz: 'S1-1', was: 'e' },
    { box: 'B005', platz: 'NU', was: 'f' }, { box: 'B006', platz: 'UL R9', was: 'g' }, { box: 'B006', platz: '', was: 'h' },
  ];
  assert.deepEqual(L.lagerBoxen(teile).map((b) => [b.box, b.ort]), [['B001', 'UL'], ['B002', 'NU'], ['B003', ''], ['B004', ''], ['B005', 'NU'], ['B006', 'UL']]);
  assert.deepEqual(L.lagerOrte(teile), ['NU', 'UL']);
  assert.deepEqual(L.lagerOrte(L.lagerLesen(lies('lager/bestand.md'))), [], 'ohne Kürzel gibt es keine Orte');
  const was = (ort) => L.lagerNachOrt(teile, ort).map((e) => e.was).join('');
  assert.equal(was(''), 'abcdefgh');
  assert.equal(was('UL'), 'abgh', 'die ganze Box zählt, auch ihre Zeile ohne Platz');
  assert.equal(was('NU'), 'cf');
  assert.equal(was('–'), 'de', 'ohne Ort: kein Platz oder ein Platz ohne Kürzel');
  assert.equal(was('XX'), '');

  const s = (p) => L.lagerPlatzSchreibweise(p, ['UL', 'NU']);
  assert.equal(s('ul r1-2'), 'UL r1-2', 'nur das Kürzel wird groß, der Rest bleibt');
  assert.equal(s('Nu   S2'), 'NU S2');
  assert.equal(s('ul'), 'UL');
  assert.equal(s('im Keller'), 'im Keller', 'unbekanntes Kürzel bleibt');
  assert.equal(s('R1-2'), 'R1-2');
  assert.equal(s(' UL R1 '), 'UL R1');
  assert.equal(L.lagerPlatzSchreibweise('ul r1', []), 'ul r1');
  assert.equal(L.lagerPlatzSchreibweise(null, ['UL']), '');
});

test('Installierbar: Manifest und Service Worker nennen nur vorhandene Dateien, Symbole stimmen', () => {
  const wurzel = (n) => new URL('../' + n, import.meta.url);
  const manifest = JSON.parse(readFileSync(wurzel('manifest.webmanifest'), 'utf8'));
  const png = (n) => { const b = readFileSync(wurzel(n)); return { breite: b.readUInt32BE(16), hoehe: b.readUInt32BE(20), farbart: b[25] }; };
  // Jede Symbol-Adresse trägt die Prüfsumme ihrer Datei (werkzeuge/symbol.py). Chrome tauscht ein installiertes
  // Symbol nur bei neuer Adresse; ohne die Prüfsumme bliebe nach einem neuen Bild das alte am Startbildschirm.
  const summe = (n) => createHash('sha256').update(readFileSync(wurzel(n))).digest('hex').slice(0, 8);
  for (const i of manifest.icons) {
    const [name, v] = i.src.split('?v=');
    assert.equal(v, summe(name), i.src + ': Prüfsumme passt nicht zur Datei, python3 werkzeuge/symbol.py --adressen');
    i.src = name;
  }
  for (const i of manifest.icons.filter((x) => x.type === 'image/png')) {
    const bild = png(i.src);
    assert.equal(bild.breite + 'x' + bild.hoehe, i.sizes, i.src + ' hat die Größe aus dem Manifest');
    // randlos („maskable“): Android schneidet selbst zu, deshalb volle Fläche ohne Durchsicht (PNG-Farbart 2 = RGB)
    if (i.purpose === 'maskable') assert.equal(bild.farbart, 2, i.src + ' darf keine durchsichtigen Ecken haben');
  }
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable' && i.sizes === '512x512'), 'randloses Symbol für Android fehlt');
  const sw = readFileSync(wurzel('sw.js'), 'utf8');
  const dateien = [...sw.slice(sw.indexOf('const DATEIEN'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((n) => n !== './');
  for (const n of dateien) assert.ok(readFileSync(wurzel(n)).length > 0, n + ' steht in sw.js, fehlt aber');
  for (const i of manifest.icons) assert.ok(dateien.includes(i.src), i.src + ' fehlt in DATEIEN von sw.js (sonst kein Symbol ohne Netz)');
  const html = readFileSync(wurzel('index.html'), 'utf8');
  for (const m of html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)) {
    const [name, v] = m[1].split('?v=');
    assert.equal(v, summe(name), m[1] + ' in index.html: Prüfsumme passt nicht zur Datei');
  }
  const stand = sw.match(/const STAND = '3dmoll-app-(\d+)'/)[1];
  assert.ok(html.includes('<dd>' + stand + '</dd>') && html.includes('Fassung ' + stand + ' ('), 'Fassung in index.html und STAND in sw.js gehören zusammen');
});
