/* 3DMOLL Zentrale: Lage, Aufgaben (Issues), Projekte (PROJEKTE.md, projekte/*.md), Werkzeuge (WERKZEUGE.md),
   Geräte (GERAETE.md), Lager (lager/*.md) und der Stand der Sender (Zweig „lage“), alles direkt aus dem Repo 3DMOLL.
   Kein Server: der Browser spricht nur mit api.github.com, der Schlüssel bleibt in diesem Gerät. */
'use strict';

const REPO = 'MagellBinell/3DMOLL';
const API = 'https://api.github.com';
const LAGE_ZWEIG = 'lage';
const PRAEFIX = '3dmoll-';
const SPEICHER = {
  token: '3dmoll-token', projekte: '3dmoll-projekte', aufgaben: '3dmoll-aufgaben', schritte: '3dmoll-schritte', werkzeuge: '3dmoll-werkzeuge',
  geraete: '3dmoll-geraete', lage: '3dmoll-lage', logbuch: '3dmoll-logbuch', erledigt: '3dmoll-erledigt', shas: '3dmoll-shas',
  geladen: '3dmoll-geladen', verschoben: '3dmoll-verschoben', lager: '3dmoll-lager', lagerOrt: '3dmoll-lager-ort',
};
const LOGBUCH_SEITE = 100; // so viele Commits holt das Logbuch (eine Seite)
const ZEITLIMIT = 20000; // ms je Anfrage, damit „lädt …“ nie hängen bleibt
const LAEUFE = 'Feste Läufe';
const PROGRAMME = 'Eigene Web-Apps';
const L = window.LOGIK;
const Z = window.ZEICHNER.zeichen;

const zustand = {
  ansicht: 'zentrale', bereich: '', von: 'projekte', fuer: 'daniel', status: 'aktiv', suche: '',
  projekte: [], aufgaben: [], schritte: {}, offen: null,
  werkzeuge: { bereiche: [], klaeren: [] }, wsuche: '', wOffen: new Set([LAEUFE]),
  geraete: { geraete: [], maschinen: [], dienste: [] }, lageRoh: {}, logbuchRoh: [], erledigt: [],
  shas: {}, geladen: 0, laedt: false, netzFehler: '', verschoben: {}, ersterBlick: true,
  lauf: 0,              // zählt hoch, wenn der Speicher geleert wird: Antworten eines älteren Ladens werden dann verworfen
  zuletztZu: new Map(), // eben abgehakte Aufgaben (Nummer → Zeit), damit eine ältere Listenabfrage sie nicht zurückbringt
  wAuf: new Set(),      // aufgeklappte Werkzeuge, damit Neuzeichnen sie nicht zuklappt
  tiefe: 0,             // Schritte im Verlauf seit dem Start
  jetztGesperrt: false, // kurz nach einem Tipp auf der Karte „Jetzt“: ein Doppeltipp soll nicht die nächste Aufgabe treffen
  lager: {},            // Lagerdatei (Pfad) → ihre Zeilen
  lsuche: '', lOffen: new Set(), lAuf: new Set(), lErsterBlick: true,
  lSpeichert: false,    // im Lager wird gerade geschrieben: solange sind seine Knöpfe gesperrt
  lForm: null,          // offenes Formular „Teil“: { alt: der Eintrag, der geändert wird, oder null für ein neues Teil }
  lPlatzBox: '', lPlatzText: '', // Box, deren Platz gerade eingetippt wird, und der Text dazu (übersteht das Neuzeichnen)
  lLetzteBox: '',       // Box des zuletzt eingetragenen Teils: Vorgabe fürs nächste
  lOrt: '',             // Filter im Lager: '' alle, ein Ortskürzel (UL) oder '–' für Boxen ohne Ort
  lGeschrieben: new Map(), // eben hier geänderte Lagerdateien (Pfad → Zeit), damit ein älteres Laden sie nicht zurückdreht
};

/* ---------- kleine Helfer ---------- */

const $ = (id) => document.getElementById(id);
function el(tag, attr, ...kinder) {
  const e = document.createElement(tag);
  Object.entries(attr || {}).forEach(([k, v]) => {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  });
  kinder.flat().forEach((k) => { if (k !== null && k !== undefined && k !== false) e.append(k); });
  return e;
}
/* Aus dem Zwischenspeicher lesen. Passt die Art nicht zum Ersatzwert (null, Liste statt Objekt …), gilt der Ersatzwert. */
function lesen(k, ersatz) {
  try {
    const v = localStorage.getItem(k);
    if (!v) return ersatz;
    const w = JSON.parse(v);
    return w === null || typeof w !== typeof ersatz || Array.isArray(w) !== Array.isArray(ersatz) ? ersatz : w;
  } catch { return ersatz; }
}
/* Nur https-Adressen werden zu Links. */
const sicherLink = (u) => (/^https:\/\//.test(String(u || '')) ? u : null);
function merken(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* voll oder gesperrt: dann eben ohne Zwischenspeicher */ } }
function token() { try { return localStorage.getItem(SPEICHER.token) || ''; } catch { return ''; } }
const leuchte = (art) => el('span', { class: 'leuchte ' + art, 'aria-hidden': 'true' });
const mehrzahl = (n, eins, viele) => n + ' ' + (n === 1 ? eins : viele);

let meldungUhr = 0;
/* Kurze Meldung unten; mit aktion ({ text, tun }) bekommt sie einen Knopf, z. B. „Rückgängig“. */
function melden(text, fehler, aktion) {
  const m = $('meldung');
  m.replaceChildren(el('span', {}, text));
  if (aktion) {
    m.append(el('button', { class: 'meldung-knopf', onclick: () => { m.hidden = true; clearTimeout(meldungUhr); aktion.tun(); } }, aktion.text));
  }
  m.className = 'meldung' + (fehler ? ' fehler' : ''); m.hidden = false;
  clearTimeout(meldungUhr); meldungUhr = setTimeout(() => { m.hidden = true; }, fehler || aktion ? 7000 : 2500);
}

/* ---------- GitHub ---------- */

async function api(pfad, opt = {}) {
  const t = token();
  if (!t) { zeige('einstellungen'); throw new Error('Noch kein Schlüssel eingetragen.'); }
  let antwort;
  const stopp = new AbortController();
  const uhr = setTimeout(() => stopp.abort(), ZEITLIMIT);
  try {
    antwort = await fetch(API + pfad, {
      ...opt, signal: stopp.signal,
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
                 Authorization: 'Bearer ' + t, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch { throw new Error(stopp.signal.aborted ? 'GitHub antwortet nicht.' : 'Keine Verbindung zu GitHub.'); }
  finally { clearTimeout(uhr); }
  const fehler = (text) => Object.assign(new Error(text), { status: antwort.status });
  if (antwort.status === 401) throw fehler('GitHub kennt den Schlüssel nicht (abgelaufen?). Unter Einstellungen neu eintragen.');
  if (antwort.status === 403) throw fehler('Keine Berechtigung. Braucht der Schlüssel „Contents“ und „Issues“ mit Read and write?');
  if (antwort.status === 409) throw fehler('Die Datei wurde inzwischen geändert. Neu laden und noch einmal speichern.');
  if (!antwort.ok) throw fehler('GitHub antwortet mit ' + antwort.status + '.');
  return antwort.status === 204 ? null : antwort.json();
}

/* Schreibweg: eine Datei mit ihrem aktuellen Stand holen und zurückschreiben (Contents-API). */
async function dateiHolen(pfad) {
  const d = await api('/repos/' + REPO + '/contents/' + encodeURI(pfad) + '?ref=main', { cache: 'no-store' });
  return { text: L.b64dekodieren(d.content), sha: d.sha };
}
async function dateiSchreiben(pfad, text, sha, nachricht) {
  return api('/repos/' + REPO + '/contents/' + encodeURI(pfad), {
    method: 'PUT', body: JSON.stringify({ message: nachricht, content: L.b64kodieren(text), sha, branch: 'main' }),
  });
}

/* Leseweg: ein Abruf nennt alle Dateien eines Zweigs mit ihrer Prüfsumme, geholt wird nur, was sich geändert hat. */
async function baumHolen(zweig) {
  const b = await api('/repos/' + REPO + '/git/trees/' + zweig + '?recursive=1', { cache: 'no-store' });
  const aus = {};
  (b.tree || []).forEach((e) => { if (e.type === 'blob') aus[e.path] = e.sha; });
  return aus;
}
async function blobText(sha) {
  return L.b64dekodieren((await api('/repos/' + REPO + '/git/blobs/' + sha)).content);
}

/* Wurde der Speicher inzwischen geleert (Schlüssel entfernt), ist dieses Laden überholt. */
function gilt(lauf) { if (lauf !== zustand.lauf) throw Object.assign(new Error('überholt'), { ueberholt: true }); }

async function aufgabenLaden(lauf) {
  const liste = await api('/repos/' + REPO + '/issues?state=open&per_page=100', { cache: 'no-store' });
  gilt(lauf);
  // Was in der letzten Minute hier abgehakt wurde, kann in einer älteren Antwort noch offen stehen.
  const eben = (nr) => zustand.zuletztZu.has(nr) && Date.now() - zustand.zuletztZu.get(nr) < 60000;
  zustand.aufgaben = liste.filter((i) => !i.pull_request && !eben(i.number)).map(L.aufgabeZerlegen);
  merken(SPEICHER.aufgaben, zustand.aufgaben);
}

/* Was in den letzten 7 Tagen geschlossen wurde: zeigt, was ohne Daniel fertig geworden ist. */
async function erledigtLaden(lauf) {
  const seit = new Date(Date.now() - 7 * 86400000);
  const liste = await api('/repos/' + REPO + '/issues?state=closed&per_page=50&sort=updated&direction=desc&since=' + encodeURIComponent(seit.toISOString()), { cache: 'no-store' });
  gilt(lauf);
  zustand.erledigt = liste.filter((i) => !i.pull_request && i.closed_at && new Date(i.closed_at) >= seit && i.state_reason !== 'not_planned')
    .map((i) => ({ ...L.aufgabeZerlegen(i), zu: i.closed_at }))
    .sort((a, b) => String(b.zu).localeCompare(String(a.zu)));
  merken(SPEICHER.erledigt, zustand.erledigt);
}

/* PROJEKTE.md, WERKZEUGE.md, GERAETE.md und die Projektdateien: nur holen, was neu ist. */
async function wissenLaden(lauf) {
  const baum = await baumHolen('main');
  gilt(lauf);
  if (!baum['PROJEKTE.md']) throw new Error('PROJEKTE.md fehlt im Repo.');
  const neu = (pfad) => Boolean(baum[pfad]) && zustand.shas[pfad] !== baum[pfad];
  const holen = async (pfad, uebernehmen) => { const t = await blobText(baum[pfad]); gilt(lauf); uebernehmen(t); zustand.shas[pfad] = baum[pfad]; };
  await Promise.all([
    (neu('PROJEKTE.md') || !zustand.projekte.length) && holen('PROJEKTE.md', (t) => { zustand.projekte = L.projekteLesen(t); merken(SPEICHER.projekte, zustand.projekte); zeichneProjekte(); }),
    (neu('WERKZEUGE.md') || !zustand.werkzeuge.bereiche.length) && baum['WERKZEUGE.md'] && holen('WERKZEUGE.md', (t) => { zustand.werkzeuge = L.werkzeugeLesen(t); merken(SPEICHER.werkzeuge, zustand.werkzeuge); zeichneWerkzeuge(); }),
    (neu('GERAETE.md') || !zustand.geraete.maschinen.length) && baum['GERAETE.md'] && holen('GERAETE.md', (t) => { zustand.geraete = L.geraeteLesen(t); merken(SPEICHER.geraete, zustand.geraete); }),
    lagerLaden(baum, lauf),
  ]);
  // Nächste Schritte: je geänderter Projektdatei eine Anfrage, höchstens 6 gleichzeitig.
  const warte = zustand.projekte.filter((p) => baum[p.datei] && (zustand.shas[p.datei] !== baum[p.datei] || !(p.projekt in zustand.schritte)));
  const arbeiter = Array.from({ length: 6 }, async () => {
    while (warte.length) {
      const p = warte.shift();
      try {
        const d = L.projektDateiLesen(await blobText(baum[p.datei]));
        if (lauf !== zustand.lauf) return;
        zustand.schritte[p.projekt] = d.naechster.join(' · ');
        zustand.shas[p.datei] = baum[p.datei];
      } catch { /* einzelne Datei fehlt: Karte bleibt ohne Schritt, beim nächsten Laden noch einmal */ }
    }
  });
  await Promise.all(arbeiter);
  gilt(lauf);
  merken(SPEICHER.schritte, zustand.schritte);
  merken(SPEICHER.shas, zustand.shas);
}

/* Lager: jede Datei im Ordner lager. Geholt wird nur, was neu ist; was es nicht mehr gibt, fällt weg.
   Eine Datei, deren Menge hier in der letzten Minute geändert wurde, bleibt, wie sie ist: die Antwort kann älter sein. */
async function lagerLaden(baum, lauf) {
  const pfade = Object.keys(baum).filter((p) => L.LAGERDATEI.test(p));
  const eben = (p) => zustand.lGeschrieben.has(p) && Date.now() - zustand.lGeschrieben.get(p) < 60000;
  await Promise.all(pfade.map(async (p) => {
    if (eben(p) || (Array.isArray(zustand.lager[p]) && zustand.shas[p] === baum[p])) return;
    const t = await blobText(baum[p]);
    gilt(lauf);
    if (eben(p)) return;
    zustand.lager[p] = L.lagerLesen(t, p);
    zustand.shas[p] = baum[p];
  }));
  gilt(lauf);
  Object.keys(zustand.lager).forEach((p) => { if (!pfade.includes(p)) delete zustand.lager[p]; });
  merken(SPEICHER.lager, zustand.lager);
  zeichneLager();
}

/* Zweig „lage“: je Sender eine Datei. Gibt es den Zweig nicht, sendet eben noch niemand. */
async function lageLaden(lauf) {
  let baum;
  try { baum = await baumHolen(LAGE_ZWEIG); } catch (e) { if (e.status !== 404) throw e; baum = {}; }
  const roh = {};
  await Promise.all(Object.entries(baum).map(async ([pfad, sha]) => {
    if (!/^[a-z]+\.json$/.test(pfad) || !L.SENDER_NAMEN.includes(pfad.slice(0, -5))) return;
    const alt = zustand.lageRoh[pfad];
    roh[pfad] = alt && alt.sha === sha ? alt : { sha, text: await blobText(sha) };
  }));
  gilt(lauf);
  zustand.lageRoh = roh;
  merken(SPEICHER.lage, roh);
}
function lage() {
  return L.lageSammeln(Object.entries(zustand.lageRoh).map(([pfad, d]) => L.lageLesen(d.text, pfad)), new Date());
}

/* Logbuch: die letzten 100 Änderungen im Repo. Gespeichert wird nur die erste Zeile je Eintrag. */
async function logbuchLaden(lauf) {
  const c = await api('/repos/' + REPO + '/commits?sha=main&per_page=' + LOGBUCH_SEITE, { cache: 'no-store' });
  gilt(lauf);
  zustand.logbuchRoh = c.filter((x) => x && x.commit).map((x) => ({ commit: {
    message: String(x.commit.message || '').split('\n')[0].slice(0, 200),
    committer: { date: x.commit.committer && x.commit.committer.date }, author: { name: x.commit.author && x.commit.author.name },
  } }));
  merken(SPEICHER.logbuch, zustand.logbuchRoh);
}
function logbuch() { return L.logbuchLesen(zustand.logbuchRoh, zustand.projekte); }

/* Alles holen. „Stand“ springt nur vor, wenn jeder Teil gekommen ist: Fehlt einer, bleibt der alte Zeitpunkt
   stehen, und das Hinweisband sagt, dass ein Teil älter ist. */
async function allesLaden() {
  if (zustand.laedt) return;
  const lauf = zustand.lauf;
  zustand.laedt = true; zustand.netzFehler = '';
  zeichneZentrale();
  const teile = [aufgabenLaden, wissenLaden, lageLaden, logbuchLaden, erledigtLaden].map((f) => f(lauf).then(zeichneAlles));
  const fehler = (await Promise.allSettled(teile)).filter((r) => r.status === 'rejected' && !r.reason.ueberholt).map((r) => r.reason);
  zustand.laedt = false;
  if (lauf !== zustand.lauf) { zeichneAlles(); return; }
  if (fehler.length) { zustand.netzFehler = fehler[0].message; zustand.teilweise = fehler.length < teile.length; melden(fehler[0].message, true); }
  else { zustand.geladen = Date.now(); merken(SPEICHER.geladen, zustand.geladen); }
  zeichneAlles();
}

async function aufgabeAnlegen(projekt, text, fuer) {
  if (!text.trim()) { melden('Erst schreiben, was passieren soll.', true); return false; }
  const p = zustand.projekte.find((x) => x.projekt === projekt);
  const labels = [fuer];
  if (p && p.bereich) labels.push(p.bereich);
  try {
    const i = await api('/repos/' + REPO + '/issues', { method: 'POST', body: JSON.stringify({ title: L.aufgabeTitel(projekt, text), labels }) });
    zustand.aufgaben.unshift(L.aufgabeZerlegen(i));
    merken(SPEICHER.aufgaben, zustand.aufgaben);
    melden(fuer === 'claude' ? 'An Claude übergeben (#' + i.number + ').' : 'Gemerkt (#' + i.number + ').');
    zeichneAlles();
    return true;
  } catch (e) { melden(e.message, true); return false; }
}

/* Abhaken schließt das Issue. li und box sind die Zeile, in der getippt wurde (fehlen beim Knopf „Erledigt“). */
async function aufgabeAbhaken(a, li, box) {
  if (box) box.disabled = true;
  try {
    await api('/repos/' + REPO + '/issues/' + a.nr, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: 'completed' }) });
    if (li) li.classList.add('erledigt');
    zustand.zuletztZu.set(a.nr, Date.now());
    zustand.aufgaben = zustand.aufgaben.filter((x) => x.nr !== a.nr);
    merken(SPEICHER.aufgaben, zustand.aufgaben);
    melden('Erledigt: #' + a.nr, false, { text: 'Rückgängig', tun: () => aufgabeWiederOeffnen(a) });
    setTimeout(zeichneAlles, li ? 900 : 0);
    return true;
  } catch (e) { if (box) { box.checked = false; box.disabled = false; } melden(e.message, true); return false; }
}

/* Versehentlich abgehakt: wieder öffnen. */
async function aufgabeWiederOeffnen(a) {
  try {
    await api('/repos/' + REPO + '/issues/' + a.nr, { method: 'PATCH', body: JSON.stringify({ state: 'open' }) });
    zustand.zuletztZu.delete(a.nr);
    if (!zustand.aufgaben.some((x) => x.nr === a.nr)) zustand.aufgaben.unshift(a);
    merken(SPEICHER.aufgaben, zustand.aufgaben);
    zeichneAlles();
    if (zustand.ansicht === 'projekt' && zustand.offen) zeigeProjektAufgaben(zustand.offen);
    melden('#' + a.nr + ' ist wieder offen.');
  } catch (e) { melden(e.message, true); }
}

/* Status und nächsten Schritt speichern: PROJEKTE.md und Projektdatei immer zusammen (Regel in 3DMOLL). */
async function projektSpeichern(p, { status, naechster }) {
  const datum = L.heute();
  const knopf = $('p-speichern'); knopf.disabled = true;
  try {
    const liste = await dateiHolen('PROJEKTE.md');
    const datei = await dateiHolen(p.datei);
    let neuDatei = L.kopfSetzen(datei.text, { status, zuletzt: datum });
    if (naechster !== undefined) neuDatei = L.naechsterSchrittSetzen(neuDatei, naechster);
    const neuListe = L.projektZeileSetzen(liste.text, p.projekt, { status, zuletzt: datum });
    const was = [status && status !== p.status ? 'Status ' + status : '', naechster !== undefined ? 'nächster Schritt' : ''].filter(Boolean).join(', ');
    if (neuDatei !== datei.text) await dateiSchreiben(p.datei, neuDatei, datei.sha, p.projekt + ': ' + (was || 'Datum') + ' (App)');
    if (neuListe !== liste.text) await dateiSchreiben('PROJEKTE.md', neuListe, liste.sha, 'PROJEKTE: ' + p.projekt + ' ' + (was || 'Datum') + ' (App)');
    p.status = status || p.status; p.zuletzt = datum;
    if (naechster !== undefined) zustand.schritte[p.projekt] = L.projektDateiLesen(neuDatei).naechster.join(' · ');
    merken(SPEICHER.projekte, zustand.projekte); merken(SPEICHER.schritte, zustand.schritte);
    melden('Gespeichert.');
    zeichneProjekte(); zeichneZentrale(); zeigeProjektKopf(p);
  } catch (e) { melden(e.message, true); }
  knopf.disabled = false;
}

/* ---------- Zeichnen: Aufgaben ---------- */

function aufgabeZeile(a) {
  const box = el('input', { type: 'checkbox', 'aria-label': 'Erledigt' });
  const li = el('li', {}, box, el('div', { class: 'text' },
    el('a', { href: sicherLink(a.link), target: '_blank', rel: 'noopener' }, a.text),
    el('div', { class: 'unter' }, ['#' + a.nr, a.projekt, a.fuer === 'claude' ? 'Claude' : a.fuer === 'daniel' ? 'du' : '', a.blockiert ? 'blockiert' : ''].filter(Boolean).join(' · '))));
  box.addEventListener('change', () => aufgabeAbhaken(a, li, box));
  return li;
}

function zeichneAufgaben() {
  // „Für mich“ steht in derselben Reihenfolge wie auf der Zentrale (Leiter), ohne etwas wegzulassen.
  const liste = zustand.fuer === 'daniel'
    ? [...L.jetztLeiter({ aufgaben: zustand.aufgaben, projekte: zustand.projekte, lage: {}, jetzt: new Date() }).map((x) => x.aufgabe),
       ...zustand.aufgaben.filter((a) => a.fuer === 'daniel' && a.blockiert)]
    : zustand.aufgaben.filter((a) => !zustand.fuer || a.fuer === zustand.fuer);
  $('aufgaben-liste').replaceChildren(...liste.map(aufgabeZeile));
  $('aufgaben-leer').hidden = liste.length > 0;
  const fertig = zustand.erledigt || [];
  $('erledigt').hidden = fertig.length === 0;
  $('erledigt-zahl').textContent = String(fertig.length);
  $('erledigt-liste').replaceChildren(...fertig.map((a) => {
    const d = L.zeitLesen(a.zu);
    return el('li', {}, a.text + ' (' + ['#' + a.nr, a.projekt, d ? L.tagText(d) : ''].filter(Boolean).join(', ') + ')');
  }));
}

/* ---------- Zeichnen: Projekte ---------- */

function projektKarte(p, von) {
  const offen = zustand.aufgaben.filter((a) => a.projekt === p.projekt).length;
  return el('li', { class: 'karte', tabindex: '0', onclick: () => oeffneProjekt(p.projekt, von), onkeydown: (e) => { if (e.key === 'Enter') oeffneProjekt(p.projekt, von); } },
    el('div', { class: 'oben' }, el('span', { class: 'name' }, p.projekt), el('span', { class: 'chip ' + (L.STATUS.includes(p.status) ? p.status : 'ruht') }, p.status)),
    el('div', { class: 'unter' }, [p.bereich, 'zuletzt ' + p.zuletzt, offen ? offen + ' offen' : ''].filter(Boolean).join(' · ')),
    zustand.schritte[p.projekt] ? el('div', { class: 'schritt' }, L.klartext(zustand.schritte[p.projekt])) : null);
}

function zeichneProjekte() {
  const q = zustand.suche.trim().toLowerCase();
  const liste = zustand.projekte
    .filter((p) => !zustand.status || p.status === zustand.status)
    .filter((p) => !q || [p.projekt, p.bereich, zustand.schritte[p.projekt] || ''].join(' ').toLowerCase().includes(q))
    .sort((a, b) => String(b.zuletzt).localeCompare(String(a.zuletzt)));
  $('projekt-liste').replaceChildren(...liste.map((p) => projektKarte(p, 'projekte')));
  const sel = $('n-projekt'), alt = sel.value;
  sel.replaceChildren(el('option', { value: '' }, '– ohne Projekt –'),
    ...[...zustand.projekte].sort((a, b) => a.projekt.localeCompare(b.projekt)).map((p) => el('option', { value: p.projekt }, p.projekt)));
  sel.value = alt;
}

function zeigeProjektKopf(p) {
  $('p-titel').textContent = p.projekt;
  $('p-meta').textContent = [p.bereich, 'zuletzt ' + p.zuletzt, p.live].filter(Boolean).join(' · ');
  $('p-status').value = p.status;
}

function zeigeProjektAufgaben(p) {
  const offen = zustand.aufgaben.filter((a) => a.projekt === p.projekt);
  $('p-aufgaben').replaceChildren(...offen.map(aufgabeZeile));
  $('p-aufgaben-leer').hidden = offen.length > 0;
}

async function oeffneProjekt(name, von, ohneVerlauf) {
  const p = zustand.projekte.find((x) => x.projekt === name);
  if (!p) return;
  zustand.offen = p;
  zustand.von = von || 'projekte';
  const b = L.BEREICHE.find((x) => x.id === zustand.bereich);
  $('zurueck').textContent = zustand.von === 'bereich' ? '‹ ' + (b ? b.name : 'Zentrale') : zustand.von === 'zentrale' ? '‹ Zentrale' : '‹ Projekte';
  zeige('projekt', ohneVerlauf);
  zeigeProjektKopf(p);
  $('p-link').href = 'https://github.com/' + REPO + '/blob/main/' + p.datei;
  $('p-ziel').textContent = ''; $('p-naechster').value = zustand.schritte[p.projekt] ? zustand.schritte[p.projekt].split(' · ').join('\n') : '';
  $('p-stand').replaceChildren(); $('p-offen').replaceChildren(); $('p-auftrag').value = '';
  zeigeProjektAufgaben(p);
  const anfangs = $('p-naechster').value;
  const eintraege = logbuch().filter((e) => e.projekt === p.projekt).slice(0, 8);
  $('p-logbuch-kasten').hidden = eintraege.length === 0;
  $('p-logbuch').replaceChildren(...eintraege.map((e) => el('li', {}, L.tagText(e.zeit) + ' ' + L.uhrzeit(e.zeit) + ': ' + e.text)));
  try {
    const d = L.projektDateiLesen((await dateiHolen(p.datei)).text);
    if (zustand.offen !== p) return;
    $('p-ziel').textContent = d.ziel;
    if ($('p-naechster').value === anfangs) $('p-naechster').value = d.naechster.join('\n'); // nicht überschreiben, was schon getippt ist
    $('p-stand').replaceChildren(...d.stand.map((t) => el('li', {}, L.klartext(t))));
    $('p-offen').replaceChildren(...d.offen.map((t) => el('li', {}, L.klartext(t))));
  } catch (e) { melden(e.message, true); }
}

/* ---------- Zeichnen: Werkzeuge ---------- */

/* Status aus WERKZEUGE.md auf die Formen der Chips abbilden. */
function chipKlasse(status) {
  const s = String(status || '');
  if (s.startsWith('läuft') || s === 'installiert') return 'aktiv';
  if (s === 'fast' || s === 'idee' || s.startsWith('im aufbau')) return 'idee';
  if (s === 'unklar') return 'unklar';
  return 'ruht';
}
const leuchteVonStatus = (status) => ({ aktiv: 'ok', idee: 'achtung', unklar: 'fehler', ruht: 'ruht' })[chipKlasse(status)];

function werkzeugZeile(e) {
  const kopf = el('summary', {},
    el('div', { class: 'oben' }, el('span', { class: 'name' }, e.name), el('span', { class: 'chip ' + chipKlasse(e.status) }, e.status || '–')),
    e.wofuer ? el('div', { class: 'unter' }, e.wofuer) : null);
  const leer = (x) => !x || x === '–';
  const d = el('details', { class: 'werkzeug', open: zustand.wAuf.has(e.name) ? true : null }, kopf,
    leer(e.nutzung) ? null : el('p', {}, el('b', {}, 'So nutzt du es: '), e.nutzung),
    leer(e.stand) ? null : el('p', {}, el('b', {}, 'Stand: '), e.stand),
    e.link ? el('p', {}, el('a', { href: e.link, target: '_blank', rel: 'noopener' }, 'Öffnen ↗')) : null);
  d.addEventListener('toggle', () => { if (d.open) zustand.wAuf.add(e.name); else zustand.wAuf.delete(e.name); });
  return el('li', {}, d);
}

function zeichneWerkzeuge() {
  const q = zustand.wsuche.trim().toLowerCase();
  const w = zustand.werkzeuge || { bereiche: [], klaeren: [] };
  // Feste Läufe zuerst, sonst Reihenfolge wie in WERKZEUGE.md.
  const bereiche = [...(w.bereiche || [])].sort((a, b) => (b.titel === LAEUFE) - (a.titel === LAEUFE));
  const teile = bereiche.map((b) => {
    const treffer = b.eintraege.filter((e) => !q || [b.titel, e.name, e.wofuer, e.nutzung, e.status, e.stand].join(' ').toLowerCase().includes(q));
    if (!treffer.length) return null;
    const d = el('details', { class: 'bereich', open: q || zustand.wOffen.has(b.titel) ? true : null },
      el('summary', {}, el('span', { class: 'name' }, b.titel), el('span', { class: 'zahl' }, String(treffer.length))),
      el('ul', { class: 'werkzeuge' }, ...treffer.map(werkzeugZeile)),
      q ? null : b.notizen.map((n) => el('p', { class: 'hinweis' }, n)));
    d.addEventListener('toggle', () => { if (!q) { if (d.open) zustand.wOffen.add(b.titel); else zustand.wOffen.delete(b.titel); } });
    return d;
  }).filter(Boolean);
  $('werkzeug-bereiche').replaceChildren(...teile);
  $('werkzeuge-leer').hidden = teile.length > 0;
  const k = q ? [] : (w.klaeren || []);
  $('klaeren-liste').replaceChildren(...k.map((x) => el('li', {}, x)));
  $('klaeren-zahl').textContent = String(k.length);
  $('klaeren').hidden = k.length === 0;
}
const werkzeugeVon = (titel) => ((zustand.werkzeuge.bereiche || []).find((b) => b.titel === titel) || { eintraege: [] }).eintraege;

/* ---------- Lager ---------- */

function lagerAlle() {
  return Object.keys(zustand.lager || {}).filter((p) => L.LAGERDATEI.test(p) && Array.isArray(zustand.lager[p])).sort().flatMap((p) => zustand.lager[p]);
}
const lagerSchluessel = (e) => [e.datei, e.box, e.was, e.kenndaten].join('|');
const mengeText = (e) => (L.lagerStufe(e.menge) === 'zahl' ? e.menge + ' Stück' : e.menge || 'Menge offen');

/* Eine Lagerdatei ändern: frisch holen, aendern(text) anwenden, zurückschreiben, Anzeige nachziehen.
   Gibt es die Datei noch nicht (404), entsteht sie mit leerer Tabelle. Gibt den Text vorher und nachher zurück. */
async function lagerSchreiben(datei, aendern, nachricht) {
  if (!L.LAGERDATEI.test(datei)) throw new Error('Keine Lagerdatei: ' + datei);
  let d;
  try { d = await dateiHolen(datei); } catch (f) { if (f.status !== 404) throw f; d = { text: L.lagerNeueDatei(), sha: undefined, fehlt: true }; }
  const neu = aendern(d.text);
  if (neu !== d.text || d.fehlt) {
    const r = await dateiSchreiben(datei, neu, d.sha, nachricht);
    zustand.lGeschrieben.set(datei, Date.now());
    if (r && r.content && r.content.sha) zustand.shas[datei] = r.content.sha; else delete zustand.shas[datei];
    merken(SPEICHER.shas, zustand.shas);
  }
  zustand.lager[datei] = L.lagerLesen(neu, datei);
  merken(SPEICHER.lager, zustand.lager);
  return { vorher: d.text, nachher: neu };
}
function lagerSperren(an) {
  zustand.lSpeichert = an;
  ['lt-speichern', 'lt-weiter', 'lt-entfernen'].forEach((id) => { $(id).disabled = an; });
  zeichneLager();
  if (!an) { zeichneZentrale(); if (zustand.ansicht === 'bereich') zeichneBereich(); }
}
/* „Rückgängig“ für Hinzufügen, Ändern, Entfernen und Platz: den Text von vorher zurückschreiben, aber nur, wenn die
   Datei noch so dasteht, wie die App sie hinterlassen hat. Sonst ginge eine fremde Änderung verloren. */
async function lagerZuruecknehmen(datei, vorher, nachher) {
  if (zustand.lSpeichert) return;
  lagerSperren(true);
  try {
    await lagerSchreiben(datei, (t) => { if (t !== nachher) throw new Error('Die Liste wurde inzwischen geändert. Rückgängig geht nicht mehr.'); return vorher; },
      'lager: letzte Änderung zurückgenommen (App)');
    melden('Zurückgenommen.');
  } catch (f) { melden(f.message, true); }
  lagerSperren(false);
}
const rueckgaengig = (datei, a) => ({ text: 'Rückgängig', tun: () => lagerZuruecknehmen(datei, a.vorher, a.nachher) });
const kurzName = (x) => String(x || '').slice(0, 80);

/* In welche Datei ein neues Teil kommt: in die seiner Box; bei einer neuen Box in lager/bestand.md. */
function lagerDateiFuer(box) {
  const schon = lagerAlle().find((e) => e.box === box);
  if (schon) return schon.datei;
  const dateien = Object.keys(zustand.lager || {}).filter((p) => L.LAGERDATEI.test(p)).sort();
  return dateien.includes('lager/bestand.md') || !dateien.length ? 'lager/bestand.md' : dateien[0];
}

/* ---------- Lager: Formular „Teil“ ---------- */

const ZONEN = ['Elektronik', 'Elektro', 'Pneumatik', 'Sanitär', 'Heizung', 'Lüftung', 'Mechanik', 'Bastel', 'Werkzeug', 'Verbrauch', 'Sonstiges'];
const LT_FELDER = { was: 'lt-was', kenndaten: 'lt-kenndaten', box: 'lt-box', menge: 'lt-menge', platz: 'lt-platz', zone: 'lt-zone', fuer: 'lt-fuer', notiz: 'lt-notiz' };
/* Der Platz, den die Liste für eine Box kennt. Die Box darf so geschrieben sein, wie Daniel sie eintippt („b3“). */
function platzVonBox(box) {
  let name = '';
  try { name = L.lagerEintrag({ box, was: 'x' }).box; } catch { return ''; }
  const b = L.lagerBoxen(lagerAlle()).find((x) => x.box === name);
  return b ? b.platz : '';
}
/* Was im Feld „Platz der Box“ vorgegeben wird: der Platz der Box, wenn es sie gibt. Bei einer neuen Box der Ort,
   nach dem gerade gefiltert wird („UL “), damit sie gleich am richtigen Ort steht. */
function platzVorgabe(box) {
  const p = platzVonBox(box);
  if (p) return p;
  let name = '';
  try { name = L.lagerEintrag({ box, was: 'x' }).box; } catch { /* noch keine Box getippt */ }
  const gibtEs = lagerAlle().some((e) => e.box === name);
  return !gibtEs && zustand.lOrt && zustand.lOrt !== '–' ? zustand.lOrt + ' ' : '';
}
/* Einen bekannten Ort groß schreiben, auch wenn er klein getippt wurde („ul r1-2“). */
const platzMitOrt = (text) => L.lagerPlatzSchreibweise(text, L.lagerOrte(lagerAlle()));
function lagerVorschlaege() {
  const alle = lagerAlle(), boxen = L.lagerBoxen(alle), frei = L.lagerNaechsteBox(alle);
  const liste = (id, werte) => $(id).replaceChildren(...[...new Set(werte.filter(Boolean))].map((w) => el('option', { value: w })));
  liste('lt-boxen', [...boxen.map((b) => b.box), frei]);
  liste('lt-plaetze', boxen.map((b) => b.platz));
  liste('lt-zonen', [...alle.map((e) => e.zone), ...ZONEN]);
  return frei;
}
/* Formular öffnen. opt.eintrag: dieses Teil ändern. Sonst ein neues, opt.box gibt die Box vor. */
function oeffneLagerteil(opt) {
  const o = opt || {}, e = o.eintrag || null;
  zustand.lForm = { alt: e };
  const frei = lagerVorschlaege();
  const box = e ? e.box : o.box || zustand.lLetzteBox || '';
  const werte = e ? { ...e } : { was: '', kenndaten: '', menge: '1', zone: '', fuer: '', notiz: '' };
  werte.box = box; werte.platz = platzVorgabe(box);
  Object.keys(LT_FELDER).forEach((k) => { $(LT_FELDER[k]).value = werte[k] || ''; });
  $('lt-platz').dataset.selbst = '';
  $('lt-titel').textContent = e ? 'Teil ändern' : 'Teil hinzufügen';
  $('lt-entfernen').hidden = !e; $('lt-weiter').hidden = Boolean(e);
  $('lt-hinweis').textContent = e ? (e.unsicher ? 'Auf dem Foto nicht sicher erkannt. Mit dem Speichern gilt das Teil als von dir geprüft.' : 'Ein neuer Platz gilt für die ganze Box.')
    : 'Nächste freie Box: ' + frei + '. Ein Platz gilt für die ganze Box. Anderer Lagerort: Kürzel vorn, zum Beispiel „UL R2-3“.';
  zeige('lagerteil');
}
async function lagerteilSpeichern(weiter) {
  if (zustand.lSpeichert || !zustand.lForm) return;
  const alt = zustand.lForm.alt, roh = {};
  Object.keys(LT_FELDER).forEach((k) => { roh[k] = $(LT_FELDER[k]).value; });
  roh.platz = platzMitOrt(roh.platz);
  let e;
  try { e = L.lagerEintrag(roh); } catch (f) { melden(f.message, true); return; }
  const datei = alt ? alt.datei : lagerDateiFuer(e.box);
  lagerSperren(true);
  try {
    const a = await lagerSchreiben(datei, (t) => (alt ? L.lagerAendern(t, alt, roh, L.heute()) : L.lagerHinzufuegen(t, roh, L.heute())),
      'lager: ' + kurzName(e.was) + ' in ' + e.box + (alt ? ' geändert' : ' aufgenommen') + ' (App)');
    zustand.lLetzteBox = e.box;
    zustand.lOffen.add(e.box); zustand.lAuf.add(lagerSchluessel({ datei, ...e }));
    // Steht die Box an einem anderen Ort als dem gefilterten, wäre das Teil nach dem Speichern nicht zu sehen: Filter auf „Alle“.
    const ortDerBox = (L.lagerBoxen(lagerAlle()).find((b) => b.box === e.box) || {}).ort || '–';
    if (zustand.lOrt && zustand.lOrt !== ortDerBox) { zustand.lOrt = ''; merken(SPEICHER.lagerOrt, ''); }
    melden(e.was + (alt ? ' geändert.' : ' in ' + e.box + ' eingetragen.'), false, rueckgaengig(datei, a));
    if (weiter && !alt) {
      ['was', 'kenndaten', 'notiz'].forEach((k) => { $(LT_FELDER[k]).value = ''; });
      $('lt-menge').value = '1'; $('lt-platz').value = platzVonBox(e.box); $('lt-platz').dataset.selbst = '';
      $('lt-hinweis').textContent = 'Nächste freie Box: ' + lagerVorschlaege() + '. Ein Platz gilt für die ganze Box.';
      $('lt-was').focus();
    } else { zustand.lForm = null; zurueck(() => zeige('lager', true)); }
  } catch (f) { melden(f.message, true); }
  lagerSperren(false);
}
async function lagerteilEntfernen() {
  const alt = zustand.lForm && zustand.lForm.alt;
  if (zustand.lSpeichert || !alt) return;
  lagerSperren(true);
  try {
    const a = await lagerSchreiben(alt.datei, (t) => L.lagerEntfernen(t, alt), 'lager: ' + kurzName(alt.was) + ' aus ' + alt.box + ' entfernt (App)');
    zustand.lAuf.delete(lagerSchluessel(alt)); zustand.lForm = null;
    melden(alt.was + ' entfernt.', false, rueckgaengig(alt.datei, a));
    zurueck(() => zeige('lager', true));
  } catch (f) { melden(f.message, true); }
  lagerSperren(false);
}
/* Platz einer Box setzen: in jeder Datei, in der die Box Zeilen hat (in aller Regel eine). */
async function lagerPlatzSpeichern(box) {
  if (zustand.lSpeichert) return;
  let platz = '';
  try { platz = L.lagerEintrag({ box: 'x', was: 'x', platz: platzMitOrt(zustand.lPlatzText) }).platz; } catch { /* leer heißt: Platz offen */ }
  const dateien = [...new Set(lagerAlle().filter((e) => e.box === box).map((e) => e.datei))];
  if (!dateien.length) { melden(box + ' steht nicht mehr in der Liste.', true); return; }
  lagerSperren(true);
  try {
    let a = null;
    for (const datei of dateien) a = await lagerSchreiben(datei, (t) => L.lagerPlatzSetzen(t, box, platz), 'lager: ' + box + (platz ? ' steht jetzt auf ' + platz : ' hat keinen Platz mehr') + ' (App)');
    zustand.lPlatzBox = ''; zustand.lPlatzText = '';
    melden(box + (platz ? ': Platz ' + platz : ': Platz offen'), false, dateien.length === 1 && a.vorher !== a.nachher ? rueckgaengig(dateien[0], a) : null);
  } catch (f) { melden(f.message, true); }
  lagerSperren(false);
}

/* Menge einer Zeile ändern: Datei frisch holen, nur diese eine Zelle ersetzen, zurückschreiben.
   zurueck = true ist „Rückgängig“ und darf den alten Wortlaut wieder eintragen. */
async function lagerMengeSpeichern(e, menge, zurueck) {
  if (zustand.lSpeichert || !L.LAGERDATEI.test(e.datei) || (!zurueck && e.menge === menge)) return;
  const alt = e.menge;
  zustand.lSpeichert = true;
  zeichneLager();
  try {
    const d = await dateiHolen(e.datei);
    const neu = L.lagerMengeSetzen(d.text, e, menge, Boolean(zurueck));
    if (neu !== d.text) {
      const r = await dateiSchreiben(e.datei, neu, d.sha, 'lager: ' + e.was.slice(0, 80) + ' in ' + e.box.slice(0, 20) + ', Menge jetzt ' + (menge || 'offen') + ' (App)');
      zustand.lGeschrieben.set(e.datei, Date.now());
      if (r && r.content && r.content.sha) zustand.shas[e.datei] = r.content.sha; else delete zustand.shas[e.datei];
      merken(SPEICHER.shas, zustand.shas);
    }
    zustand.lager[e.datei] = L.lagerLesen(neu, e.datei);
    merken(SPEICHER.lager, zustand.lager);
    const jetzt = { ...e, menge };
    melden(e.was + ': ' + mengeText(jetzt), false, zurueck ? null : { text: 'Rückgängig', tun: () => lagerMengeSpeichern(jetzt, alt, true) });
  } catch (f) { melden(f.message, true); }
  zustand.lSpeichert = false;
  zeichneLager(); zeichneZentrale();
  if (zustand.ansicht === 'bereich') zeichneBereich();
}

/* Menge als Wort oder Zahl mit einer Form dazu: Punkt ist da, Ring wird knapp, gestrichelter Ring ist leer. */
function mengeChip(e) {
  const st = L.lagerStufe(e.menge);
  return el('span', { class: 'chip ' + (st === 'leer' ? 'fehlt' : st === 'wenig' ? 'idee' : st ? 'aktiv' : 'ruht') }, mengeText(e)); // „fehlt“, weil .leer schon der leere Zustand einer Liste ist
}

function lagerZeile(e) {
  const schl = lagerSchluessel(e), st = L.lagerStufe(e.menge), tag = L.tagLesen(e.gesehen);
  const kopf = el('summary', {},
    el('div', { class: 'oben' }, el('span', { class: 'name' }, e.was), mengeChip(e)),
    e.kenndaten ? el('div', { class: 'unter' }, e.kenndaten) : null);
  const mengen = el('div', { class: 'segmente mengen', role: 'group', 'aria-label': 'Menge von ' + e.was },
    ...L.LAGER_STUFEN.map((m) => el('button', { 'data-menge': m, 'aria-pressed': String(st === m), disabled: zustand.lSpeichert, onclick: () => lagerMengeSpeichern(e, m) }, m)));
  const d = el('details', { class: 'werkzeug teil', open: zustand.lAuf.has(schl) ? true : null }, kopf,
    el('p', {}, el('b', {}, 'Wo: '), [e.box, e.platz || 'Platz offen', e.zone].filter(Boolean).join(' · ')),
    e.fuer ? el('p', {}, el('b', {}, 'Für: '), e.fuer) : null,
    e.notiz ? el('p', {}, el('b', {}, e.unsicher ? 'Nicht sicher erkannt: ' : 'Notiz: '), e.notiz) : null,
    tag ? el('p', {}, el('b', {}, 'Zuletzt gesehen: '), tag.getDate() + '.' + (tag.getMonth() + 1) + '.' + tag.getFullYear()) : null,
    mengen,
    el('button', { class: 'text-knopf aendern', disabled: zustand.lSpeichert, onclick: () => oeffneLagerteil({ eintrag: e }) }, 'Ändern'));
  d.addEventListener('toggle', () => { if (d.open) zustand.lAuf.add(schl); else zustand.lAuf.delete(schl); });
  return el('li', {}, d);
}

/* Unter den Teilen einer Box: ein Teil in diese Box eintragen, und ihr Platz. Das Eingabefeld für den Platz steht
   nur bei der Box, bei der es angetippt wurde; sein Text liegt im Zustand, damit ein Neuzeichnen ihn nicht verliert. */
function boxFuss(b) {
  if (zustand.lPlatzBox !== b.box) {
    return el('div', { class: 'box-fuss' },
      el('button', { class: 'text-knopf teil-neu', disabled: zustand.lSpeichert, onclick: () => oeffneLagerteil({ box: b.box }) }, '+ Teil in ' + b.box),
      el('button', { class: 'text-knopf platz-aendern', disabled: zustand.lSpeichert, onclick: () => { zustand.lPlatzBox = b.box; zustand.lPlatzText = b.platz; zeichneLager(); const f = $('lager-platz-feld'); if (f) f.focus(); } },
        b.platz ? 'Platz ändern' : 'Platz eintragen'));
  }
  const feld = el('input', { class: 'feld', id: 'lager-platz-feld', maxlength: '30', autocomplete: 'off', autocapitalize: 'characters', placeholder: 'z. B. R2-3', 'aria-label': 'Platz von ' + b.box,
    oninput: (e) => { zustand.lPlatzText = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') lagerPlatzSpeichern(b.box); } });
  feld.value = zustand.lPlatzText;
  return el('div', { class: 'platz-form' }, el('span', { class: 'platz-titel' }, 'Platz von ' + b.box), feld,
    el('button', { class: 'knopf', disabled: zustand.lSpeichert, onclick: () => lagerPlatzSpeichern(b.box) }, 'Speichern'),
    el('button', { class: 'knopf zweit', onclick: () => { zustand.lPlatzBox = ''; zustand.lPlatzText = ''; zeichneLager(); } }, 'Abbrechen'));
}

function zeichneLager() {
  const alle = lagerAlle(), alleBoxen = L.lagerBoxen(alle);
  const imPlatzFeld = document.activeElement && document.activeElement.id === 'lager-platz-feld';
  const q = zustand.lsuche.trim();
  // Beim ersten Blick auf ein kleines Lager stehen die Boxen offen, danach gilt, was Daniel auf- und zuklappt.
  if (zustand.lErsterBlick && alleBoxen.length) { zustand.lErsterBlick = false; if (alleBoxen.length <= 3) alleBoxen.forEach((b) => zustand.lOffen.add(b.box)); }
  // Filter je Ort: Knöpfe gibt es erst, wenn mindestens eine Box ein Ortskürzel im Platz trägt.
  const orte = L.lagerOrte(alle), ohneOrt = orte.length > 0 && alleBoxen.some((b) => !b.ort);
  const wahl = [{ ort: '', text: 'Alle' }, ...orte.map((o) => ({ ort: o, text: o })), ...(ohneOrt ? [{ ort: '–', text: 'ohne Ort' }] : [])];
  if (!wahl.some((w) => w.ort === zustand.lOrt)) zustand.lOrt = '';
  $('lager-orte').hidden = !orte.length;
  $('lager-orte').replaceChildren(...(orte.length ? wahl : []).map((w) => el('button', { 'data-ort': w.ort, 'aria-pressed': String(zustand.lOrt === w.ort),
    onclick: () => { zustand.lOrt = w.ort; merken(SPEICHER.lagerOrt, w.ort); zeichneLager(); } }, w.text)));
  const hier = L.lagerNachOrt(alle, zustand.lOrt), hierBoxen = L.lagerBoxen(hier);
  const treffer = L.lagerSuchen(hier, q), boxen = L.lagerBoxen(treffer);
  $('lager-boxen').replaceChildren(...boxen.map((b) => {
    const d = el('details', { class: 'bereich box', 'data-box': b.box, open: q || zustand.lOffen.has(b.box) ? true : null },
      el('summary', {}, el('span', { class: 'name' }, b.box), el('span', { class: 'platz' + (b.platz ? '' : ' offen') }, b.platz || 'Platz offen'), el('span', { class: 'zahl' }, String(b.teile.length))),
      el('ul', { class: 'werkzeuge' }, ...b.teile.map(lagerZeile)), boxFuss(b));
    d.addEventListener('toggle', () => { if (!zustand.lsuche.trim()) { if (d.open) zustand.lOffen.add(b.box); else zustand.lOffen.delete(b.box); } });
    return d;
  }));
  const ohnePlatz = hierBoxen.filter((b) => !b.platz).length;
  $('lager-stand').textContent = !alle.length ? '' : q ? mehrzahl(treffer.length, 'Treffer', 'Treffer') + ' in ' + mehrzahl(boxen.length, 'Box', 'Boxen')
    : [mehrzahl(hierBoxen.length, 'Box', 'Boxen'), mehrzahl(hier.length, 'Teil', 'Teile'), ohnePlatz ? ohnePlatz + ' ohne Platz' : ''].filter(Boolean).join(' · ');
  const leer = $('lager-leer');
  leer.hidden = boxen.length > 0;
  leer.textContent = alle.length ? 'Nichts gefunden.' : 'Noch nichts aufgenommen.';
  const knapp = q ? [] : L.lagerKnapp(hier);
  $('lager-knapp-liste').replaceChildren(...knapp.map((e) => el('li', {}, e.was + ' (' + [e.box, e.platz].filter(Boolean).join(', ') + '): ' + mengeText(e))));
  $('lager-knapp-zahl').textContent = String(knapp.length);
  $('lager-knapp').hidden = knapp.length === 0;
  $('lager-neu').disabled = zustand.lSpeichert;
  if (imPlatzFeld && $('lager-platz-feld')) $('lager-platz-feld').focus();
}

/* Zeile „Lager“ in der Werkstatt: führt in den Reiter. Ohne aufgenommene Teile gibt es sie nicht. */
function lagerReihe() {
  const alle = lagerAlle();
  if (!alle.length) return null;
  const knapp = L.lagerKnapp(alle).length;
  return reihe({ zeichen: 'lager', titel: 'Lager', unter: mehrzahl(L.lagerBoxen(alle).length, 'Box', 'Boxen') + ' · ' + mehrzahl(alle.length, 'Teil', 'Teile'),
    rechts: knapp ? knapp + ' knapp' : '', tun: () => zeige('lager') });
}

/* ---------- Bausteine der Zentrale ---------- */

function standText(zeit, jetzt) {
  if (!zeit) return '';
  return L.tageBis(zeit, jetzt) === 0 ? L.uhrzeit(zeit) : L.tagText(zeit, jetzt) + ' ' + L.uhrzeit(zeit);
}
/* Zeitpunkt aus der Lage: „heute 16:45“, „morgen“, „Do 31.12. 15:30“. */
function wannText(s, jetzt) {
  if (!s) return '';
  const nurTag = /^\d{4}-\d{2}-\d{2}$/.test(s);
  const d = nurTag ? L.tagLesen(s) : L.zeitLesen(s);
  if (!d) return '';
  return nurTag ? L.tagText(d, jetzt) : L.tagText(d, jetzt) + ' ' + L.uhrzeit(d);
}
const euroRund = (n) => (n === null || n === undefined ? '–' : L.zahl(Math.round(n)) + '\u00a0€');
const oderStrich = (n) => (n === null || n === undefined ? '–' : L.zahl(n));

/* Auf der Zentrale ist der Kopf ein Knopf in den Bereich; im Bereich selbst (voll) nur noch eine Zeile mit dem Stand. */
function kachel(k, ...inhalt) {
  const stand = k.stand ? el('span', { class: 'kachel-stand' + (k.stufe === 'alt' ? ' alt' : '') }, k.stand) : null;
  const kopf = k.voll
    ? el('div', { class: 'kachel-kopf ruhig' }, el('span', { class: 'kachel-titel' }, k.vollTitel || k.titel), stand)
    : el('button', { class: 'kachel-kopf', onclick: k.ziel, 'aria-label': k.titel + ' öffnen' }, Z(k.zeichen), el('span', { class: 'kachel-titel' }, k.titel), stand, Z('weiter', 'weiter'));
  return el('section', { class: 'kachel', 'data-kachel': k.id, 'data-stufe': k.stufe || '' }, kopf, el('div', { class: 'kachel-inhalt' }, ...inhalt));
}
function reihe(r) {
  const tag = r.href ? 'a' : r.tun ? 'button' : 'div';
  return el(tag, { class: 'reihe' + (r.lang ? ' lang' : '') + (r.tun ? ' tippbar' : ''), href: r.href, target: r.href ? '_blank' : null, rel: r.href ? 'noopener' : null, onclick: r.tun },
    r.zeichen ? Z(r.zeichen) : null, r.leuchte ? leuchte(r.leuchte) : null,
    el('div', { class: 'haupt' }, el('div', { class: 'titel' }, r.titel), r.unter ? el('div', { class: 'unter' }, r.unter) : null,
      r.zusatz ? el('div', { class: 'zusatz' }, r.zusatz) : null, r.fortschritt !== null && r.fortschritt !== undefined ? el('div', { class: 'fortschritt' }, el('i', { style: 'width:' + r.fortschritt + '%' })) : null),
    r.rechts ? el('div', { class: 'rechts' }, r.rechts) : null);
}
const satz = (text) => el('p', { class: 'satz' }, leuchte('unbekannt'), el('span', {}, text));
function kennzahl(etikett, wert, neben) {
  return el('div', { class: 'kennzahl' }, el('div', { class: 'etikett' }, etikett), el('div', { class: 'wert' }, wert), neben ? el('div', { class: 'neben' }, neben) : null);
}
/* Wie alt ein Sender ist, als Text für den Kachelkopf: frisch die Uhrzeit, sonst das Alter. */
function senderStand(d, jetzt) {
  if (!d || !d.ok) return { text: '', stufe: 'still' };
  return { text: d.stufe === 'frisch' ? 'Stand ' + standText(d.stand, jetzt) : 'Stand ' + L.alterText(d.stand, jetzt), stufe: d.stufe };
}
/* Hat ein Sender früher gemeldet und ist jetzt still, heißt das „kein Signal seit …“ und nicht „noch kein Sender“. */
function stillSatz(d, jetzt, name) {
  if (!d || !d.ok || d.stufe !== 'still') return '';
  return (name ? name + ': kein' : 'Kein') + ' Signal seit ' + L.alterText(d.stand, jetzt).replace(/^vor /, '').replace(/^gestern$/, 'gestern') + '.';
}

/* ---------- Verkauf ---------- */

function kachelVerkauf(lg, jetzt, voll) {
  const etsy = L.lageDaten(lg, 'etsy'), shop = L.lageDaten(lg, 'shop'), versand = L.lageDaten(lg, 'versand');
  const teile = [];
  if (etsy) {
    const bis = L.tagLesen(etsy.woche_bis), v = etsy.vorwoche;
    teile.push(el('p', { class: 'ueberzeile' }, 'Etsy, Woche' + (bis ? ' bis ' + bis.getDate() + '.' + (bis.getMonth() + 1) + '.' : '')), el('div', { class: 'kennzahlen' },
      kennzahl('Umsatz', euroRund(etsy.umsatz_eur), v && v.umsatz_eur !== null ? 'Vorwoche ' + euroRund(v.umsatz_eur) : ''),
      kennzahl('Bestellungen', oderStrich(etsy.bestellungen), v && v.bestellungen !== null ? 'Vorwoche ' + L.zahl(v.bestellungen) : ''),
      kennzahl('Besuche', oderStrich(etsy.besuche), etsy.konversion_proz !== null ? L.zahl(etsy.konversion_proz, 1) + ' % kaufen' : '')));
  }
  if (shop) {
    const t30 = shop.tage30, t7 = shop.tage7;
    teile.push(reihe({ zeichen: 'verkauf', titel: 'Shopify, 30 Tage', lang: true,
      unter: '7 Tage: ' + euroRund(t7.umsatz_eur) + (t7.sitzungen !== null ? ', ' + mehrzahl(t7.sitzungen, 'Besuch', 'Besuche') : ''),
      rechts: euroRund(t30.umsatz_eur) + (t30.bestellungen !== null ? ' · ' + mehrzahl(t30.bestellungen, 'Bestellung', 'Bestellungen') : '') }));
  }
  const vs = L.versandLage(lg);
  if (vs) {
    teile.push(reihe({ zeichen: 'paket', leuchte: vs.zahl ? 'achtung' : null, titel: 'Versand', lang: true,
      unter: vs.nurShopify ? 'nur Shopify. Etsy meldet sich noch nicht.' : 'Etsy und Shopify', rechts: vs.zahl ? vs.zahl + ' offen' : 'nichts offen' }));
    if (voll && vs.nurShopify) shop.offen.forEach((o) => teile.push(reihe({ lang: true, titel: o.posten.map((q) => (q.menge && q.menge > 1 ? q.menge + ' × ' : '') + q.artikel).join(', ') || 'Bestellung ' + o.nr,
      unter: [o.nr, o.land, wannText(o.datum, jetzt)].filter(Boolean).join(' · '), rechts: o.betrag_eur !== null ? L.euro(o.betrag_eur) : '' })));
    if (voll && !vs.nurShopify) versand.posten.forEach((o) => teile.push(reihe({ lang: true, titel: (o.menge && o.menge > 1 ? o.menge + ' × ' : '') + o.artikel, unter: [o.kanal, wannText(o.seit, jetzt)].filter(Boolean).join(' · ') })));
  }
  L.knappe(lg).forEach((b) => teile.push(reihe({ leuchte: 'achtung', titel: b.artikel, unter: 'Bestand knapp', rechts: 'noch ' + b.stueck })));
  if (voll && shop && shop.bestand.length) {
    teile.push(el('h3', {}, 'Bestand'), ...[...shop.bestand].sort((a, b) => (a.stueck === null ? 1e9 : a.stueck) - (b.stueck === null ? 1e9 : b.stueck))
      .map((b) => reihe({ titel: b.artikel, rechts: b.stueck === null ? '–' : String(b.stueck) })));
  }
  if (!etsy && !shop && !versand) teile.push(satz(stillSatz(lg.shop || lg.etsy, jetzt) || 'Noch kein Sender für Verkaufszahlen. Der Lage-Lauf schreibt sie zweimal am Tag.'));
  else {
    if (!shop) teile.push(satz(stillSatz(lg.shop, jetzt, 'Shopify') || 'Shopify-Zahlen schreibt der Lage-Lauf.'));
    if (!etsy) teile.push(satz(stillSatz(lg.etsy, jetzt, 'Etsy') || 'Etsy-Wochenzahlen kommen montags mit dem Marketing-Lauf.'));
  }
  const st = senderStand(lg.shop && lg.shop.stufe !== 'still' ? lg.shop : lg.etsy || lg.shop, jetzt);
  return kachel({ id: 'verkauf', titel: 'Verkauf', vollTitel: 'Zahlen', voll, zeichen: 'verkauf', stand: st.text, stufe: st.stufe, ziel: () => oeffneBereich('verkauf') }, ...teile);
}

/* ---------- Werkstatt ---------- */

const ZUSTAND_LEUCHTE = { 'läuft': 'ok', druckt: 'ok', 'fräst': 'ok', fertig: 'info', frei: 'ruht', bereit: 'ruht', aus: 'ruht', pause: 'achtung', 'störung': 'fehler', fehler: 'fehler' };
function maschinenReihen(lg, voll) {
  const live = L.lageDaten(lg, 'maschinen');
  return zustand.geraete.maschinen.map((m) => {
    const s = live ? live.maschinen.find((x) => L.gleicherName(x.name, m.name)) : null;
    const schritt = m.projekt && zustand.schritte[m.projekt] ? L.klartext(zustand.schritte[m.projekt]) : '';
    if (s) {
      const rest = s.rest_min !== null ? (s.rest_min >= 60 ? Math.floor(s.rest_min / 60) + ' h ' : '') + (s.rest_min % 60) + ' min' : '';
      return reihe({ zeichen: m.art, titel: m.name, unter: [s.auftrag, rest ? 'noch ' + rest : ''].filter(Boolean).join(' · ') || (voll ? m.daten : ''), fortschritt: s.fortschritt_proz,
        leuchte: ZUSTAND_LEUCHTE[s.zustand] || 'unbekannt', rechts: s.zustand + (s.fortschritt_proz !== null ? ' ' + Math.round(s.fortschritt_proz) + ' %' : ''), lang: voll });
    }
    return reihe({ zeichen: m.art, titel: m.name, lang: voll, tun: m.projekt ? () => oeffneProjekt(m.projekt, zustand.ansicht === 'bereich' ? 'bereich' : 'zentrale') : null,
      unter: voll ? m.daten : (schritt ? 'Als Nächstes: ' + schritt : 'kein Live-Signal'), zusatz: voll && schritt ? 'Als Nächstes: ' + schritt : '' });
  });
}
function kachelWerkstatt(lg, jetzt, voll) {
  const live = lg.maschinen && lg.maschinen.ok && lg.maschinen.stufe !== 'still' ? lg.maschinen : null;
  const reihen = maschinenReihen(lg, voll);
  const st = live ? senderStand(live, jetzt) : { text: '', stufe: '' };
  return kachel({ id: 'werkstatt', titel: 'Werkstatt', vollTitel: 'Maschinen', voll, zeichen: 'werkstatt', stand: st.text, stufe: st.stufe, ziel: () => oeffneBereich('werkstatt') },
    ...reihen, reihen.length ? null : satz('Noch keine Maschinen geladen.'), lagerReihe(),
    live ? null : satz('Fräse, Drucker und Laser melden sich noch nicht selbst. Stand kommt aus den Projekten.'));
}

/* ---------- Läuft von selbst ---------- */

/* Feste Läufe: das Soll steht in WERKZEUGE.md, das Ist meldet der Sender „laeufe“ (verbunden über den Namen).
   Grün ist ein Lauf nur, wenn der Sender ihn gesehen hat. Ohne Ist steht er „laut Liste“ da, mit Ring. */
function laeufeListe(lg, jetzt) {
  const ist = L.lageDaten(lg, 'laeufe');
  const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9äöüß]+/g, ' ').trim();
  const gesehen = new Set();
  const kommend = (zeit) => (zeit && zeit > jetzt ? zeit : null);
  const aus = werkzeugeVon(LAEUFE).map((e) => {
    const plan = L.laufPlanLesen(e.nutzung), laut = L.laufStandLesen(e.stand);
    const i = ist ? ist.laeufe.find((x) => norm(x.name) === norm(e.name)) : null;
    if (i) gesehen.add(i);
    const laeuft = String(e.status).startsWith('läuft');
    // Ein vergangener „nächster Lauf“ aus einem älteren Stand ist keiner mehr: dann aus dem Zeitplan rechnen.
    const naechster = kommend(i && i.naechster ? L.zeitLesen(i.naechster) : null) || (laeuft && (!i || i.aktiv) ? L.naechsterLauf(plan, jetzt) : null);
    const zuletzt = i && i.zuletzt ? L.zeitLesen(i.zuletzt) : null;
    let stufe = 'ruht', wort = e.status || '–';
    if (i && i.aktiv && i.ende === 'fehler') { stufe = 'fehler'; wort = 'fehlgeschlagen'; }
    else if (i && !i.aktiv) { stufe = 'ruht'; wort = 'angehalten'; }
    else if (e.status === 'fast') { stufe = 'achtung'; wort = 'Einrichtung fehlt'; }
    else if (laeuft && i && i.ende === 'ok') { stufe = 'ok'; wort = 'läuft'; }
    else if (laeuft) { stufe = 'ruht'; wort = 'laut Liste'; }
    const zuletztText = zuletzt ? 'zuletzt ' + standText(zuletzt, jetzt) + (i.ende === 'ok' ? ' gelaufen' : '')
      : laut.zuletzt ? 'laut Liste zuletzt ' + L.tagText(L.tagLesen(laut.zuletzt), jetzt) : laeuft ? 'meldet sich nicht selbst' : '';
    const takt = plan.art === 'intervall' ? 'alle ' + (plan.minuten % 60 ? plan.minuten + ' min' : plan.minuten / 60 + ' h') : plan.art === 'dauernd' ? 'dauernd' : '';
    return { name: e.name, ort: (i && i.ort) || plan.ort, stufe, wort, naechster, zuletztText: [takt, zuletztText].filter(Boolean).join(', '), ist: Boolean(i) };
  });
  // Meldet der Sender einen Lauf, der nicht in der Liste steht, gehört er trotzdem hierher (sonst fände man eine Störung nicht).
  (ist ? ist.laeufe : []).filter((i) => !gesehen.has(i)).forEach((i) => {
    const zuletzt = i.zuletzt ? L.zeitLesen(i.zuletzt) : null;
    aus.push({ name: i.name, ort: i.ort, ist: true, naechster: kommend(i.naechster ? L.zeitLesen(i.naechster) : null),
      stufe: !i.aktiv ? 'ruht' : i.ende === 'fehler' ? 'fehler' : i.ende === 'ok' ? 'ok' : 'ruht',
      wort: !i.aktiv ? 'angehalten' : i.ende === 'fehler' ? 'fehlgeschlagen' : i.ende === 'ok' ? 'läuft' : 'noch nie gelaufen',
      zuletztText: ['fehlt in WERKZEUGE.md', zuletzt ? 'zuletzt ' + standText(zuletzt, jetzt) : ''].filter(Boolean).join(', ') });
  });
  return aus;
}
function laufReihe(l, jetzt) {
  return reihe({ leuchte: l.stufe, titel: l.name, unter: [l.ort, l.zuletztText].filter(Boolean).join(' · '),
    rechts: l.stufe === 'ok' && l.naechster ? standText(l.naechster, jetzt) : l.stufe === 'ruht' && l.wort === 'laut Liste' && l.naechster ? standText(l.naechster, jetzt) : l.wort });
}
function kachelLaeufe(lg, jetzt, voll) {
  const alle = laeufeListe(lg, jetzt);
  const zuerst = alle.filter((l) => l.stufe === 'fehler');
  const kommend = alle.filter((l) => l.stufe !== 'fehler' && l.naechster).sort((a, b) => a.naechster - b.naechster);
  const rest = alle.filter((l) => !zuerst.includes(l) && !kommend.includes(l));
  const zeigen = voll ? [...zuerst, ...kommend, ...rest] : [...zuerst, ...kommend].slice(0, 3);
  const st = senderStand(lg.laeufe, jetzt);
  const gemeldet = alle.filter((l) => l.stufe === 'ok').length, liste = alle.filter((l) => l.wort === 'laut Liste').length;
  const summe = [gemeldet ? mehrzahl(gemeldet, 'Lauf hat sich gemeldet', 'Läufe haben sich gemeldet') : '', liste ? mehrzahl(liste, 'steht', 'stehen') + ' nur in der Liste' : ''].filter(Boolean).join(', ');
  return kachel({ id: 'automatik', titel: 'Läuft von selbst', vollTitel: 'Läufe', voll, zeichen: 'automatik', stand: st.text, stufe: st.stufe === 'still' ? '' : st.stufe, ziel: () => oeffneBereich('automatik') },
    ...zeigen.map((l) => laufReihe(l, jetzt)),
    alle.length ? null : satz('Noch keine Läufe geladen.'),
    summe ? el('p', { class: 'satz' }, el('span', {}, summe + '.')) : null,
    lg.laeufe && lg.laeufe.ok && lg.laeufe.stufe !== 'still' ? null : satz(stillSatz(lg.laeufe, jetzt) || 'Ob die Läufe wirklich gelaufen sind, meldet erst der Lage-Lauf.'));
}

/* ---------- Familie ---------- */

function terminReihen(lg, jetzt, tage) {
  const t = L.lageDaten(lg, 'termine');
  if (!t) return null;
  return L.termineAb(t.termine, jetzt, tage).map((x) => {
    const laeuftSchon = x.ganztags && L.tageBis(x.zeit, jetzt) < 0;
    return reihe({ zeichen: x.ganztags ? 'kalender' : 'uhr', titel: x.titel,
      unter: x.ganztags && x.ende && L.tageBis(x.ende, jetzt) > 0 ? 'bis ' + L.tagText(x.ende, jetzt) : '',
      rechts: laeuftSchon ? 'läuft' : x.ganztags ? L.tagText(x.zeit, jetzt) : L.tagText(x.zeit, jetzt) + ' ' + L.uhrzeit(x.zeit) });
  });
}
function kachelFamilie(lg, jetzt, voll) {
  const reihen = terminReihen(lg, jetzt, voll ? 7 : 3);
  const st = reihen === null ? { text: '', stufe: '' } : senderStand(lg.termine, jetzt);
  return kachel({ id: 'familie', titel: 'Familie', vollTitel: 'Termine', voll, zeichen: 'familie', stand: st.text, stufe: st.stufe, ziel: () => oeffneBereich('familie') },
    ...(reihen || []).slice(0, voll ? 20 : 4),
    reihen === null ? satz(stillSatz(lg.termine, jetzt) || 'Noch kein Sender für Termine. Der Lage-Lauf holt sie aus dem Kalender.') : reihen.length ? null : satz('Keine Termine in den nächsten Tagen.'));
}

/* ---------- Logbuch ---------- */

function logbuchReihe(e, jetzt) {
  return reihe({ lang: true, titel: e.text, unter: [e.projekt || e.thema, e.vonApp ? 'aus der App' : ''].filter(Boolean).join(' · '), rechts: standText(e.zeit, jetzt),
    tun: e.projekt ? () => oeffneProjekt(e.projekt, zustand.ansicht === 'bereich' ? 'bereich' : 'zentrale') : null });
}
function kachelLogbuch(jetzt, voll) {
  const lb = logbuch();
  // Geladen werden die jüngsten 100 Einträge. Reichen sie keine 7 Tage zurück, sind die Tage davor unbekannt, nicht leer.
  const b = L.bewegung(lb, 7, jetzt, zustand.logbuchRoh.length >= LOGBUCH_SEITE);
  const max = Math.max(1, ...b.proTag.map((t) => t.zahl));
  const balken = el('div', { class: 'balken', role: 'img', 'aria-label': 'Änderungen je Tag in den letzten 7 Tagen: ' + b.proTag.map((t) => (t.offen ? 'unbekannt' : t.zahl)).join(', ') },
    ...b.proTag.map((t, i) => el('div', { class: (i === b.proTag.length - 1 ? 'heute' : '') + (t.offen ? ' offen' : '') }, el('i', { style: 'height:' + Math.round((t.zahl / max) * 100) + '%' }), el('span', {}, L.TAG_KURZ[t.tag.getDay()]))));
  const oben = b.projekte.slice(0, 3).map((p) => p.projekt + ' ' + p.zahl).join(' · ');
  const zeitraum = b.tageBekannt >= 7 ? ' in 7 Tagen' : b.tageBekannt > 1 ? ' in ' + b.tageBekannt + ' Tagen' : ' heute';
  return kachel({ id: 'logbuch', titel: 'Logbuch', vollTitel: 'Änderungen im Repo', voll, zeichen: 'logbuch',
    stand: lb.length ? (b.tageBekannt >= 7 ? mehrzahl(b.gesamt, 'Änderung', 'Änderungen') + zeitraum : 'die letzten ' + lb.length + ' Änderungen') : '', ziel: () => oeffneBereich('logbuch') },
    lb.length ? balken : null, oben ? el('p', { class: 'satz' }, el('span', {}, 'Am meisten bewegt: ' + oben)) : null,
    ...lb.slice(0, voll ? 100 : 3).map((e) => logbuchReihe(e, jetzt)),
    lb.length ? null : satz('Noch keine Änderungen geladen.'));
}

/* ---------- Zentrale ---------- */

function leiterJetzt(lg, jetzt) {
  return L.jetztLeiter({ aufgaben: zustand.aufgaben, projekte: zustand.projekte, lage: lg, verschoben: zustand.verschoben, jetzt });
}

/* Die acht Felder des Meldetableaus: Name, Wert mit kleiner Einheit, Zustand, Ziel beim Antippen. */
function melderFelder(lg, jetzt, leiter) {
  const meine = zustand.aufgaben.filter((a) => a.fuer === 'daniel');
  const offenIn = (id) => meine.filter((a) => L.bereichVonAufgabe(a, zustand.projekte) === id).length;
  const bereich = (id) => () => oeffneBereich(id);
  const etsy = L.lageDaten(lg, 'etsy'), shop = L.lageDaten(lg, 'shop');
  const ausEtsy = Boolean(etsy && etsy.umsatz_eur !== null);
  const umsatz = ausEtsy ? etsy.umsatz_eur : shop && shop.tage7.umsatz_eur !== null ? shop.tage7.umsatz_eur : null;
  const umsatzAlt = umsatz !== null && (ausEtsy ? lg.etsy : lg.shop).stufe === 'alt';
  const kurz = L.euroKurz(umsatz);
  const laeufe = laeufeListe(lg, jetzt);
  const gestoert = laeufe.filter((l) => l.stufe === 'fehler').length, gemeldet = laeufe.filter((l) => l.stufe === 'ok').length;
  const hatIst = Boolean(L.lageDaten(lg, 'laeufe'));
  const termine = L.lageDaten(lg, 'termine');
  const heute = termine ? L.termineAb(termine.termine, jetzt, 0).find((t) => !t.ganztags) : null;
  const geraete = L.lageDaten(lg, 'geraete');
  const aus = geraete ? geraete.geraete.filter((g) => !g.online).length : 0;
  const maschinen = L.lageDaten(lg, 'maschinen');
  const stoerM = maschinen ? maschinen.maschinen.some((m) => ZUSTAND_LEUCHTE[m.zustand] === 'fehler') : false;
  const an = maschinen ? maschinen.maschinen.filter((m) => ZUSTAND_LEUCHTE[m.zustand] === 'ok').length : 0;
  return [
    { id: 'verkauf', name: 'Verkauf', wert: umsatz === null ? String(offenIn('verkauf')) : kurz.wert, einheit: umsatz === null ? 'offen' : kurz.einheit,
      stufe: leiter.some((x) => x.art === 'versand' || x.art === 'knapp') ? 'achtung' : umsatzAlt ? 'still' : '', ziel: bereich('verkauf'),
      sagt: umsatz === null ? offenIn('verkauf') + ' Aufgaben offen' : 'Umsatz der Woche ' + euroRund(umsatz) + (umsatzAlt ? ', alter Stand' : '') },
    { id: 'aufgaben', name: 'Aufgaben', zeichen: 'aufgaben', wert: String(meine.length), einheit: '', stufe: '', ziel: () => zeige('aufgaben'), sagt: meine.length + ' warten auf dich' },
    { id: 'werkstatt', name: 'Werkstatt', wert: String(an || offenIn('werkstatt')), einheit: an ? 'an' : 'offen', stufe: stoerM ? 'fehler' : an ? 'ok' : '', ziel: bereich('werkstatt'),
      sagt: an ? an + ' Maschinen laufen' : offenIn('werkstatt') + ' Aufgaben offen' },
    { id: 'automatik', name: 'Läufe', wert: gestoert ? String(gestoert) : hatIst ? String(gemeldet) : '–', einheit: gestoert ? 'Fehler' : hatIst ? 'ok' : '',
      stufe: gestoert ? 'fehler' : hatIst ? 'ok' : 'still', ziel: bereich('automatik'),
      sagt: gestoert ? gestoert + ' fehlgeschlagen' : hatIst ? gemeldet + ' haben sich gemeldet' : 'kein Signal, ob sie gelaufen sind' },
    { id: 'projekte', name: 'Projekte', zeichen: 'projekte', wert: String(zustand.projekte.filter((p) => p.status === 'aktiv').length), einheit: 'aktiv', stufe: '', ziel: () => zeige('projekte'), sagt: 'aktive Projekte' },
    { id: 'familie', name: 'Familie', wert: heute ? L.uhrzeit(heute.zeit) : String(offenIn('familie')), einheit: heute ? '' : 'offen', stufe: '', ziel: bereich('familie'),
      sagt: heute ? 'nächster Termin heute ' + L.uhrzeit(heute.zeit) + ' ' + heute.titel : offenIn('familie') + ' Aufgaben offen' },
    { id: 'programme', name: 'Programme', wert: String(offenIn('programme')), einheit: 'offen', stufe: '', ziel: bereich('programme'), sagt: offenIn('programme') + ' Aufgaben offen' },
    { id: 'geraete', name: 'Geräte', wert: String(aus || offenIn('geraete')), einheit: aus ? 'aus' : 'offen', stufe: aus ? 'achtung' : '', ziel: bereich('geraete'),
      sagt: aus ? aus + ' Geräte nicht erreichbar' : offenIn('geraete') + ' Aufgaben offen' },
  ];
}

function zeichneJetzt(leiter) {
  const k = $('jetzt'), erster = leiter[0];
  k.hidden = !erster;
  $('tableau').classList.toggle('oben', !erster);
  if (!erster) return;
  k.dataset.art = erster.art;
  $('jetzt-kopf').textContent = { versand: 'Heute raus', stoerung: 'Störung', knapp: 'Bestand knapp', aufgabe: 'Jetzt dran' }[erster.art];
  const titel = $('jetzt-titel');
  titel.replaceChildren(erster.aufgabe ? el('a', { href: sicherLink(erster.aufgabe.link), target: '_blank', rel: 'noopener' }, erster.titel) : erster.titel);
  $('jetzt-weil').textContent = erster.aufgabe ? ['#' + erster.aufgabe.nr, erster.weil].join(' · ') : erster.weil;
  const tun = $('jetzt-tun'), spaeter = $('jetzt-spaeter');
  const gesperrt = () => zustand.jetztGesperrt;
  const sperren = () => { zustand.jetztGesperrt = true; tun.disabled = spaeter.disabled = true; setTimeout(() => { zustand.jetztGesperrt = false; zeichneZentrale(); }, 1500); };
  tun.disabled = spaeter.disabled = gesperrt();
  if (erster.aufgabe) {
    tun.textContent = 'Erledigt';
    tun.onclick = async () => { if (gesperrt()) return; sperren(); await aufgabeAbhaken(erster.aufgabe); };
    spaeter.hidden = false; spaeter.textContent = 'Nicht jetzt';
    spaeter.onclick = () => {
      if (gesperrt()) return;
      sperren();
      zustand.verschoben = { [erster.aufgabe.nr]: L.heute() , ...Object.fromEntries(Object.entries(zustand.verschoben).filter(([, tag]) => tag === L.heute())) };
      merken(SPEICHER.verschoben, zustand.verschoben);
      melden('Für heute weggelegt.', false, { text: 'Rückgängig', tun: () => { delete zustand.verschoben[erster.aufgabe.nr]; merken(SPEICHER.verschoben, zustand.verschoben); zeichneZentrale(); } });
      zeichneZentrale();
    };
  } else {
    const stueckwerk = erster.art === 'versand' ? (zustand.werkzeuge.bereiche || []).flatMap((b) => b.eintraege).find((e) => /^stückwerk$/i.test(e.name) && e.link) : null;
    tun.textContent = stueckwerk ? 'Zum Versand' : 'Ansehen';
    tun.onclick = () => { if (stueckwerk) window.open(stueckwerk.link, '_blank', 'noopener'); else oeffneBereich(erster.bereich); };
    spaeter.hidden = !stueckwerk; spaeter.textContent = 'Ansehen';
    spaeter.onclick = () => oeffneBereich(erster.bereich);
  }
}

function zeichneZentrale() {
  const jetzt = new Date(), lg = lage(), leiter = leiterJetzt(lg, jetzt);
  const meine = zustand.aufgaben.filter((a) => a.fuer === 'daniel');
  const verbunden = Boolean(token());

  // Kopf und Sichtfenster
  $('kopf-tag').textContent = L.TAG_KURZ[jetzt.getDay()] + ' ' + jetzt.getDate() + '.' + (jetzt.getMonth() + 1) + '.';
  const sammel = verbunden ? L.lageSatz(leiter, lg) : { stufe: 'still', text: 'Noch nicht verbunden' };
  const sicht = $('sicht');
  sicht.dataset.stufe = sammel.stufe === 'ruhig' ? 'ok' : sammel.stufe;
  sicht.classList.toggle('laedt', zustand.laedt);
  $('lage-leuchte').className = 'leuchte ' + ({ ok: 'ok', ruhig: 'ruht', achtung: 'achtung', fehler: 'fehler', still: 'unbekannt' })[sammel.stufe];
  $('lage-text').textContent = sammel.text;
  const geladen = zustand.geladen ? new Date(zustand.geladen) : null;
  $('lage-stand').textContent = zustand.laedt ? 'lädt …' : geladen ? 'Stand ' + standText(geladen, jetzt) : '';
  const zeilen = [];
  leiter.filter((x) => x.art === 'stoerung').forEach((x) => zeilen.push(x.titel + '.'));
  // Versand: ohne den Sender „versand“ ist nur Shopify bekannt, und das steht dann auch da. Alte Zahlen sagen, von wann sie sind.
  const vs = L.versandLage(lg);
  if (vs) {
    const quelle = lg[vs.quelle];
    const vonWann = quelle.stufe === 'alt' ? ' (Stand ' + standText(quelle.stand, jetzt) + ')' : '';
    const wo = vs.nurShopify ? ' bei Shopify' : '';
    zeilen.push(vs.zahl ? mehrzahl(vs.zahl, 'Bestellung' + wo + ' wartet', 'Bestellungen' + wo + ' warten') + ' auf Versand' + vonWann + '.'
      : (vs.nurShopify ? 'Shopify: kein Versand offen' : 'Kein Versand offen') + vonWann + '.');
  }
  const termine = L.lageDaten(lg, 'termine');
  const heute = termine ? L.termineAb(termine.termine, jetzt, 0).filter((t) => !t.ganztags) : [];
  if (heute.length) zeilen.push('Heute ' + heute.map((t) => L.uhrzeit(t.zeit) + ' ' + t.titel).join(', ') + '.');
  if (verbunden) zeilen.push(meine.length ? mehrzahl(meine.length, 'Aufgabe wartet', 'Aufgaben warten') + ' auf dich.' : 'Nichts wartet auf dich.');
  else zeilen.push('Unter Einstellungen einmal den Schlüssel eintragen.');
  // Meldet kein Sender mehr frisch, sagt die Zentrale, wann zuletzt einer da war.
  const zuletzt = L.letzteMeldung(lg);
  if (verbunden && sammel.stufe === 'ruhig' && zuletzt) zeilen.push('Letzte Meldung der Sender ' + L.alterText(zuletzt, jetzt) + '.');
  $('lage-zeilen').textContent = zeilen.join(' ');

  const band = $('band');
  band.hidden = !(zustand.netzFehler && !zustand.laedt);
  if (!band.hidden) band.replaceChildren(leuchte('achtung'), el('span', {}, zustand.netzFehler + (geladen ? (zustand.teilweise ? ' Ein Teil ist noch von ' : ' Du siehst den Stand von ') + standText(geladen, jetzt) + '.' : '')));

  zeichneJetzt(leiter);

  // Meldetableau
  const tableau = $('tableau');
  tableau.replaceChildren(...melderFelder(lg, jetzt, leiter).map((f, i) => el('button', { class: 'melder', 'data-melder': f.id, 'data-stufe': f.stufe, style: '--i:' + i, onclick: f.ziel, 'aria-label': f.name + ': ' + f.sagt },
    Z(f.zeichen || f.id), el('span', { class: 'melder-wert' }, f.wert, f.einheit ? el('small', {}, ' ' + f.einheit) : null), el('span', { class: 'melder-name' }, f.name))));

  // Wartet auf dich: die nächsten drei nach der Leiter, ohne die Karte „Jetzt“
  const aufgaben = leiter.filter((x) => x.aufgabe).map((x) => x.aufgabe);
  const ohneErste = leiter[0] && leiter[0].aufgabe ? aufgaben.slice(1) : aufgaben;
  $('wartet-liste').replaceChildren(...ohneErste.slice(0, 3).map(aufgabeZeile));
  $('wartet-zahl').textContent = meine.length ? String(meine.length) : '';
  $('wartet-leer').hidden = meine.length > 0 || !verbunden;
  $('wartet-block').hidden = !verbunden;
  const alle = $('wartet-alle');
  alle.hidden = meine.length <= ohneErste.slice(0, 3).length;
  alle.textContent = 'Alle ' + meine.length + ' Aufgaben';

  // Kacheln
  $('kacheln').replaceChildren(kachelVerkauf(lg, jetzt), kachelWerkstatt(lg, jetzt), kachelLaeufe(lg, jetzt), kachelFamilie(lg, jetzt), kachelLogbuch(jetzt));

  if (zustand.ersterBlick) {
    zustand.ersterBlick = false;
    sicht.classList.add('auf'); tableau.classList.add('lampentest');
    setTimeout(() => { sicht.classList.remove('auf'); tableau.classList.remove('lampentest'); }, 1400);
  }
}

/* ---------- Ein Bereich im Detail ---------- */

/* Startfelder eines Bereichs: seine Werkzeuge mit eigener Seite (keine Repo-Links) und die Live-Adressen seiner Projekte. */
const adresse = (u) => String(u || '').replace(/^https:\/\//, '').replace(/\/+$/, '').toLowerCase();
function liveLink(live) {
  const t = String(live || '').trim();
  return /^([a-z0-9-]+\.)+[a-z]{2,}(\/[\w\-./]*)?$/i.test(t) ? 'https://' + t : '';
}
function starter(eintraege, projekte) {
  const alle = (zustand.werkzeuge.bereiche || []).flatMap((b) => b.eintraege).filter((e) => e.link);
  const felder = eintraege.filter((e) => e.link && !/^https:\/\/github\.com\//.test(e.link)).map((e) => ({ name: e.name, link: e.link, status: e.status }));
  (projekte || []).forEach((p) => {
    const link = liveLink(p.live);
    if (!link || felder.some((f) => adresse(f.link) === adresse(link))) return;
    const w = alle.find((e) => adresse(e.link) === adresse(link));
    felder.push({ name: w ? w.name : p.projekt, link: w ? w.link : link, status: w ? w.status : (p.status === 'aktiv' || p.status === 'fertig' ? 'läuft' : p.status) });
  });
  if (!felder.length) return null;
  return el('div', { class: 'starter' }, ...felder.map((e) => {
    const name = e.name.replace(/\s*\(.*\)\s*$/, '') || e.name;
    return el('a', { class: 'start', href: e.link, target: '_blank', rel: 'noopener', 'aria-label': name + ' öffnen, Status ' + (e.status || 'unbekannt') },
      el('span', { class: 'oben' }, leuchte(leuchteVonStatus(e.status)), Z('extern')), el('span', { class: 'name' }, name));
  }));
}

const SENDER_NAME = { shop: 'Shopify', etsy: 'Etsy', versand: 'Versand', laeufe: 'Läufe', termine: 'Termine', programme: 'Programme', maschinen: 'Maschinen', geraete: 'Geräte' };
function senderReihen(lg, jetzt) {
  return Object.values(lg).sort((a, b) => a.name.localeCompare(b.name)).map((d) => reihe({ lang: true,
    leuchte: !d.ok ? 'fehler' : d.fehler ? 'achtung' : d.stufe === 'frisch' ? 'ok' : d.stufe === 'alt' ? 'ruht' : 'unbekannt',
    titel: SENDER_NAME[d.name] || d.name, unter: !d.ok ? 'Datei unlesbar: ' + d.grund : [d.schreiber, d.fehler ? 'Quelle nicht lesbar: ' + d.fehler : ''].filter(Boolean).join(' · '),
    rechts: !d.ok ? 'kein Signal' : d.stufe === 'still' ? 'kein Signal seit ' + L.alterText(d.stand, jetzt).replace(/^vor /, '') : L.alterText(d.stand, jetzt) }));
}

function zeichneBereich() {
  const id = zustand.bereich;
  if (!id) return;
  const jetzt = new Date(), lg = lage();
  const b = L.BEREICHE.find((x) => x.id === id) || { id: 'logbuch', name: 'Logbuch', zeichen: 'logbuch', labels: [] };
  $('bereich-titel').replaceChildren(Z(b.zeichen), b.name);
  const teile = [];
  const ueber = (text, zahl) => el('h3', {}, el('span', {}, text), zahl !== undefined ? el('span', { class: 'zahl' }, String(zahl)) : null);

  if (id === 'verkauf') teile.push(kachelVerkauf(lg, jetzt, true));
  if (id === 'werkstatt') teile.push(kachelWerkstatt(lg, jetzt, true));
  if (id === 'familie') teile.push(kachelFamilie(lg, jetzt, true));
  if (id === 'logbuch') teile.push(kachelLogbuch(jetzt, true));
  if (id === 'automatik') {
    teile.push(kachelLaeufe(lg, jetzt, true));
    const sender = senderReihen(lg, jetzt);
    teile.push(ueber('Sender', sender.length), sender.length ? el('div', { class: 'kachel' }, el('div', { class: 'kachel-inhalt' }, ...sender))
      : satz('Noch kein Sender. Sobald ein Lauf seinen Stand ins Repo schreibt, erscheint er hier.'));
  }
  if (id === 'geraete') {
    const live = L.lageDaten(lg, 'geraete');
    const zeile = (g) => {
      const s = live ? live.geraete.find((x) => L.gleicherName(x.name, g.name)) : null;
      return reihe({ zeichen: g.art, lang: true, titel: g.name + (g.zusatz ? ' (' + g.zusatz + ')' : ''), unter: g.rolle,
        leuchte: s ? (s.online ? 'ok' : 'achtung') : null, rechts: s ? (s.online ? 'erreichbar' : 'aus' + (s.zuletzt ? ' seit ' + wannText(s.zuletzt, jetzt) : '')) : '',
        tun: g.projekt ? () => oeffneProjekt(g.projekt, 'bereich') : null });
    };
    const arbeit = zustand.geraete.geraete.filter((g) => !g.eigen), eigen = zustand.geraete.geraete.filter((g) => g.eigen);
    if (arbeit.length) teile.push(el('div', { class: 'kachel' }, el('div', { class: 'kachel-inhalt' }, ...arbeit.map(zeile))));
    if (eigen.length) teile.push(ueber('Läuft eigenständig', eigen.length), el('div', { class: 'kachel' }, el('div', { class: 'kachel-inhalt' }, ...eigen.map(zeile))));
    if (!arbeit.length && !eigen.length) teile.push(satz('Noch keine Geräte geladen.'));
    if (!live) teile.push(satz('Ob ein Gerät gerade erreichbar ist, meldet noch niemand. Die Liste kommt aus GERAETE.md.'));
  }

  const werkzeuge = (zustand.werkzeuge.bereiche || []).filter((w) => L.bereichVonWerkzeugen(w.titel) === id).flatMap((w) => w.eintraege);
  const projekte = zustand.projekte.filter((p) => L.bereichVonLabel(p.bereich) === id).sort((x, y) => String(y.zuletzt).localeCompare(String(x.zuletzt)));
  if (id === 'programme' || id === 'verkauf' || id === 'familie') {
    const s = starter(werkzeuge, projekte);
    if (s) teile.push(ueber(id === 'programme' ? 'Öffnen' : 'Schnell hin'), s);
  }

  if (b.labels.length) {
    const hier = zustand.aufgaben.filter((a) => L.bereichVonAufgabe(a, zustand.projekte) === id);
    const meine = hier.filter((a) => a.fuer === 'daniel'), claude = hier.filter((a) => a.fuer === 'claude');
    if (meine.length) teile.push(ueber('Wartet auf dich', meine.length), el('ul', { class: 'liste' }, ...meine.map(aufgabeZeile)));
    if (claude.length) teile.push(ueber('Bei Claude', claude.length), el('ul', { class: 'liste' }, ...claude.map(aufgabeZeile)));
    const aktiv = projekte.filter((p) => p.status === 'aktiv');
    if (aktiv.length) teile.push(ueber('Aktive Projekte', aktiv.length), el('ul', { class: 'karten' }, ...aktiv.map((p) => projektKarte(p, 'bereich'))));
    const rest = projekte.length - aktiv.length;
    if (rest) teile.push(el('p', { class: 'hinweis' }, mehrzahl(rest, 'weiteres Projekt ruht, ist Idee oder fertig', 'weitere Projekte ruhen, sind Idee oder fertig') + ' (Reiter Projekte).'));
  }

  if (werkzeuge.length) teile.push(ueber(id === 'automatik' ? 'Alle Läufe im Einzelnen' : 'Werkzeuge', werkzeuge.length), el('div', { class: 'bereich' }, el('ul', { class: 'werkzeuge' }, ...werkzeuge.map(werkzeugZeile))));
  $('bereich-inhalt').replaceChildren(...teile.filter(Boolean));
}

function oeffneBereich(id, ohneVerlauf) {
  zustand.bereich = id;
  zeichneBereich();
  zeige('bereich', ohneVerlauf);
}

function zeichneSender() {
  const reihen = senderReihen(lage(), new Date());
  $('e-sender').replaceChildren(...reihen);
  $('e-sender-leer').hidden = reihen.length > 0;
}

function zeichneAlles() {
  zeichneAufgaben(); zeichneProjekte(); zeichneWerkzeuge(); zeichneLager(); zeichneZentrale(); zeichneSender();
  if (zustand.ansicht === 'bereich') zeichneBereich();
}

/* ---------- Ansichten und Verlauf ---------- */

function zeige(name, ohneVerlauf) {
  // Derselbe Reiter noch einmal getippt ist kein neuer Schritt; Bereich und Projekt können dagegen wechseln.
  const gleich = zustand.ansicht === name && name !== 'bereich' && name !== 'projekt';
  zustand.ansicht = name;
  document.querySelectorAll('.ansicht').forEach((s) => { s.hidden = s.id !== 'ansicht-' + name; });
  const reiter = name === 'projekt' ? (zustand.von === 'projekte' ? 'projekte' : 'zentrale') : name === 'bereich' ? 'zentrale' : name === 'lagerteil' ? 'lager' : name;
  document.querySelectorAll('.leiste button').forEach((b) => {
    if (b.dataset.ansicht === reiter) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  // Die Zurück-Geste des Handys soll in der App bleiben: jede Ansicht ist ein Schritt im Verlauf.
  if (!ohneVerlauf && !gleich) {
    zustand.tiefe++;
    const schritt = { ansicht: name, bereich: zustand.bereich, projekt: zustand.offen ? zustand.offen.projekt : '', von: zustand.von, tiefe: zustand.tiefe };
    try { history.pushState(schritt, ''); } catch { /* ohne Verlauf geht es auch */ }
  }
}
/* „‹ Zurück“ in der App ist dasselbe wie die Zurück-Geste. Gibt es keinen Schritt zurück (frisch geöffnet), der Ersatz. */
function zurueck(ersatz) {
  if (zustand.tiefe > 0) history.back(); else ersatz();
}
window.addEventListener('popstate', (e) => {
  const s = e.state;
  zustand.tiefe = s && s.tiefe ? s.tiefe : 0;
  if (!s || !s.ansicht) { zeige('zentrale', true); return; }
  if (s.ansicht === 'bereich' && s.bereich) oeffneBereich(s.bereich, true);
  else if (s.ansicht === 'projekt' && s.projekt && zustand.projekte.some((p) => p.projekt === s.projekt)) { zustand.bereich = s.bereich || ''; oeffneProjekt(s.projekt, s.von, true); }
  else zeige(s.ansicht === 'projekt' ? 'projekte' : s.ansicht === 'lagerteil' ? 'lager' : s.ansicht, true);
});

/* ---------- Verdrahtung ---------- */

document.querySelectorAll('[data-zeichen]').forEach((s) => s.replaceWith(Z(s.dataset.zeichen)));
document.querySelectorAll('.leiste button').forEach((b) => b.addEventListener('click', () => zeige(b.dataset.ansicht)));
document.querySelectorAll('#ansicht-aufgaben .segmente button').forEach((b) => b.addEventListener('click', () => {
  zustand.fuer = b.dataset.fuer;
  document.querySelectorAll('#ansicht-aufgaben .segmente button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  zeichneAufgaben();
}));
document.querySelectorAll('#ansicht-projekte .segmente button').forEach((b) => b.addEventListener('click', () => {
  zustand.status = b.dataset.status;
  document.querySelectorAll('#ansicht-projekte .segmente button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  zeichneProjekte();
}));
$('projekt-suche').addEventListener('input', (e) => { zustand.suche = e.target.value; zeichneProjekte(); });
$('werkzeug-suche').addEventListener('input', (e) => { zustand.wsuche = e.target.value; zeichneWerkzeuge(); });
$('lager-suche').addEventListener('input', (e) => { zustand.lsuche = e.target.value; zeichneLager(); });
$('lager-neu').addEventListener('click', () => oeffneLagerteil());
$('lt-zurueck').addEventListener('click', () => zurueck(() => zeige('lager', true)));
$('lt-speichern').addEventListener('click', () => lagerteilSpeichern(false));
$('lt-weiter').addEventListener('click', () => lagerteilSpeichern(true));
$('lt-entfernen').addEventListener('click', lagerteilEntfernen);
// Der Platz gehört zur Box: wechselt die Box im Formular, zeigt das Feld ihren Platz, solange Daniel dort nichts selbst getippt hat.
$('lt-box').addEventListener('input', () => { if (!$('lt-platz').dataset.selbst) $('lt-platz').value = platzVorgabe($('lt-box').value); });
$('lt-platz').addEventListener('input', () => { $('lt-platz').dataset.selbst = '1'; });
// Beim Verlassen des Felds steht die Box so da, wie sie gespeichert wird: „b3“ wird „B003“.
$('lt-box').addEventListener('change', () => { try { $('lt-box').value = L.lagerEintrag({ box: $('lt-box').value, was: 'x' }).box; } catch { /* leer bleibt leer */ } });
$('zurueck').addEventListener('click', () => zurueck(() => { if (zustand.von === 'bereich' && zustand.bereich) oeffneBereich(zustand.bereich, true); else zeige(zustand.von === 'zentrale' ? 'zentrale' : 'projekte', true); }));
$('bereich-zurueck').addEventListener('click', () => zurueck(() => zeige('zentrale', true)));
$('wartet-alle').addEventListener('click', () => zeige('aufgaben'));
$('neu-laden').addEventListener('click', () => { if (!token()) { zeige('einstellungen'); return; } melden('Lade …'); allesLaden(); });
$('zu-einstellungen').addEventListener('click', () => zeige('einstellungen'));

$('p-speichern').addEventListener('click', () => {
  const p = zustand.offen; if (!p) return;
  projektSpeichern(p, { status: $('p-status').value, naechster: $('p-naechster').value });
});
$('p-status').addEventListener('change', () => {
  const p = zustand.offen; if (!p) return;
  projektSpeichern(p, { status: $('p-status').value });
});
$('p-an-claude').addEventListener('click', async () => {
  if (await aufgabeAnlegen(zustand.offen.projekt, $('p-auftrag').value, 'claude')) { $('p-auftrag').value = ''; zeigeProjektAufgaben(zustand.offen); }
});
$('p-fuer-mich').addEventListener('click', async () => {
  if (await aufgabeAnlegen(zustand.offen.projekt, $('p-auftrag').value, 'daniel')) { $('p-auftrag').value = ''; zeigeProjektAufgaben(zustand.offen); }
});
$('n-an-claude').addEventListener('click', async () => {
  if (await aufgabeAnlegen($('n-projekt').value, $('n-text').value, 'claude')) { $('n-text').value = ''; zeige('aufgaben'); }
});
$('n-fuer-mich').addEventListener('click', async () => {
  if (await aufgabeAnlegen($('n-projekt').value, $('n-text').value, 'daniel')) { $('n-text').value = ''; zeige('aufgaben'); }
});

$('e-speichern').addEventListener('click', async () => {
  const t = $('e-token').value.trim();
  if (!t) { melden('Erst den Schlüssel einfügen.', true); return; }
  try { localStorage.setItem(SPEICHER.token, t); } catch { melden('Der Browser lässt nichts speichern (privates Fenster?).', true); return; }
  $('e-token').value = '';
  try {
    const r = await api('/repos/' + REPO);
    if (!r.permissions || !r.permissions.push) throw new Error('Der Schlüssel darf nur lesen. „Contents: Read and write“ fehlt.');
    $('e-stand').textContent = 'Verbunden mit ' + r.full_name + '.';
    melden('Verbunden.'); zeige('zentrale'); allesLaden();
  } catch (e) { $('e-stand').textContent = e.message; melden(e.message, true); }
});
$('e-loeschen').addEventListener('click', () => {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PRAEFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* nichts zu tun */ }
  Object.assign(zustand, { projekte: [], aufgaben: [], schritte: {}, werkzeuge: { bereiche: [], klaeren: [] }, geraete: { geraete: [], maschinen: [], dienste: [] },
    lageRoh: {}, logbuchRoh: [], erledigt: [], shas: {}, geladen: 0, netzFehler: '', verschoben: {}, laedt: false, lauf: zustand.lauf + 1,
    lager: {}, lSpeichert: false, lForm: null, lPlatzBox: '', lPlatzText: '', lLetzteBox: '', lOrt: '' });
  zustand.zuletztZu.clear(); zustand.lGeschrieben.clear();
  zeichneAlles(); $('e-stand').textContent = 'Schlüssel und Zwischenspeicher entfernt.';
});

/* ---------- Start ---------- */

zustand.projekte = lesen(SPEICHER.projekte, []);
zustand.aufgaben = lesen(SPEICHER.aufgaben, []);
zustand.schritte = lesen(SPEICHER.schritte, {});
zustand.werkzeuge = lesen(SPEICHER.werkzeuge, { bereiche: [], klaeren: [] });
zustand.geraete = lesen(SPEICHER.geraete, { geraete: [], maschinen: [], dienste: [] });
zustand.lageRoh = lesen(SPEICHER.lage, {});
zustand.logbuchRoh = lesen(SPEICHER.logbuch, []);
zustand.erledigt = lesen(SPEICHER.erledigt, []);
zustand.shas = lesen(SPEICHER.shas, {});
zustand.geladen = lesen(SPEICHER.geladen, 0);
zustand.verschoben = lesen(SPEICHER.verschoben, {});
zustand.lager = lesen(SPEICHER.lager, {});
zustand.lOrt = lesen(SPEICHER.lagerOrt, '');
try { history.replaceState({ ansicht: 'zentrale', tiefe: 0 }, ''); } catch { /* ohne Verlauf geht es auch */ }
zeichneAlles();
if (token()) allesLaden(); else zeige('einstellungen', true);

// Eine offene Zentrale zeigt weiter die Wahrheit: jede Minute Alter und Zeiten nachziehen, nach 15 Minuten neu laden.
setInterval(() => {
  if (document.visibilityState !== 'visible' || zustand.laedt) return;
  if (token() && Date.now() - zustand.geladen > 15 * 60000) allesLaden();
  else if (zustand.ansicht === 'zentrale') zeichneZentrale();
}, 60000);

// Kommt die App nach einer Pause wieder nach vorn, den Stand nachziehen.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && token() && Date.now() - zustand.geladen > 5 * 60000) allesLaden();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  // Übernimmt eine neue Fassung die Seite, einmal neu laden, damit nicht alte und neue Dateien gemischt laufen.
  // Beim allerersten Besuch gibt es noch keine alte Fassung, dann nicht neu laden.
  let neuGeladen = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!neuGeladen) { neuGeladen = true; location.reload(); } });
}
