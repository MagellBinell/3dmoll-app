import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
