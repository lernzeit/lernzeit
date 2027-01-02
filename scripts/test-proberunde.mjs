/**
 * Proberunde vor der Registrierung (02.01.2027).
 *
 *   npm run build && npm run test:proberunde
 *
 * 1. Aufgabenvorrat: Jede Mathe-Aufgabe wird aus ihrem Text nachgerechnet, jede Auswahl hat genau eine richtige Antwort.
 * 2. Ablauf im Browser: Website, App im Flugmodus, Übergabe von Rolle und Klasse. Alles nachgestellt, kein Zugriff nach
 *    außen. BILDER=<ordner> legt Bildschirmfotos ab. NUR_VORRAT=1 lässt den Browser weg.
 */
import { spawn } from 'node:child_process';
import { ladeModul } from './lib/demo-aufgaben.mjs';

let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info !== '' ? ` — ${info}` : ''}`); if (!ok) fehler++; };

/* ── 1. Vorrat ─────────────────────────────────────────────────────────────── */

const { demoVorrat, getDemoQuestions, getAllDemoQuestionTexts } = await ladeModul('src/data/demoQuestions.ts');
const { vergleicheAntwort, antwortZaehlt, zahlenGleich } = await ladeModul('src/lib/antwortVergleich.ts');
const { probeZeitSatz } = await ladeModul('src/lib/proberunde.ts');
const rolle = await ladeModul('src/lib/gewaehlteRolle.ts');

const HOCH = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9, '⁻': '-', 'ˣ': 'x' };
/** Schreibweise der Aufgabe → Zahl; `x` und `a` stehen für den übergebenen Wert. */
function rechne(text, x) {
  const js = String(text)
    .replace(/\.(?=\d{3}(\D|$))/g, '').replace(/(\d),(\d)/g, '$1.$2').replace(/−/g, '-')
    .replace(/log₂\((\d+)\)/g, '(Math.log($1)/Math.log(2))').replace(/log₁₀\((\d+)\)/g, '(Math.log($1)/Math.log(10))')
    .replace(/(sin|cos)\((\d+)°\)/g, '(Math.$1($2*Math.PI/180))')
    .replace(/(\d*)√(\d+)/g, (_, f, w) => `(${f || 1}*Math.sqrt(${w}))`)
    .replace(/(\d+)\/(\d+)/g, '($1/$2)')
    .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁻ˣ]+)/g, (h) => `**(${[...h].map((z) => HOCH[z]).join('')})`)
    .replace(/·/g, '*').replace(/:/g, '/')
    .replace(/(\d|\))\s*(?=[xa(])/g, '$1*').replace(/[xa](?=\()/g, '$&*')
    .replace(/(?<![a-zA-Z.])[xa](?![a-zA-Z])/g, '(X)');
  if (!/^[\d\s.+\-*/()XMathlogsincoqrPI]*$/.test(js)) throw new Error(`nicht rechenbar: ${text} → ${js}`);
  return Function('X', `"use strict"; return (${js});`)(x);
}
const gleich = (a, b) => Math.abs(a - b) < 1e-9;
/** Terme sind gleich, wenn sie an mehreren Stellen denselben Wert haben. */
const termGleich = (a, b) => [-3, 0.5, 2, 7].every((x) => gleich(rechne(a, x), rechne(b, x)));
const loest = (gleichung, x) => { const [l, r] = gleichung.split('='); return gleich(rechne(l, x), rechne(r, x)); };
const zahl = (s) => rechne(s);
const wert = (n) => (o) => gleich(zahl(o), n);
const prim = (n) => n > 1 && Array.from({ length: n - 2 }, (_, i) => i + 2).every((t) => n % t);
const MASS = { 'Minuten<Stunden': 60, 'Sekunden<Minuten': 60, 'Zentimeter<Meter': 100, 'Millimeter<Zentimeter': 10, 'Gramm<Kilogramm': 1000, 'Meter<Kilometer': 1000 };
const STELLE = { Zehner: 10, Hunderter: 100, Tausender: 1000 };
const runde = (n, s) => Math.floor(n / s + 0.5) * s;

/** Je Formulierung ein Rechenweg: [Muster, (Treffer, Optionen) → Prüfung für eine Antwort]. Genau eines muss passen. */
const WEGE = [
  [/^Wie viel ist (\d+a [+-] \d+a)\?$/, (m) => (o) => termGleich(o, m[1])],
  [/^Wie viel ist ([^a]+)\?$/, (m) => wert(zahl(m[1]))],
  [/^f\(x\) = (.+)\. Wie viel ist f\((\d+)\)\?$/, (m) => wert(rechne(m[1], Number(m[2])))],
  [/^Wie viel sind (\d+) % von (\d+)\?$/, (m) => wert((m[1] * m[2]) / 100)],
  [/^Wie viel Prozent sind (\d+) von (\d+)\?$/, (m) => wert((m[1] / m[2]) * 100)],
  [/^Welche Zahl kommt (nach|vor) ([\d.]+)\?$/, (m) => wert(zahl(m[2]) + (m[1] === 'nach' ? 1 : -1))],
  [/^Welche[r]? (?:Zahl|Bruch) ist am (größten|kleinsten)\?$/, (m, o) => wert(Math[m[1] === 'größten' ? 'max' : 'min'](...o.map(zahl)))],
  [/^Welcher Bruch ist gleich (.+)\?$/, (m) => wert(zahl(m[1]))],
  [/^Welche Zahl gerundet auf Zehner ergibt (\d+)\?$/, (m) => (o) => runde(zahl(o), 10) === Number(m[1])],
  [/^Runde ([\d.]+) auf (Zehner|Hunderter|Tausender)\.$/, (m) => wert(runde(zahl(m[1]), STELLE[m[2]]))],
  [/^Welche Zahl fehlt\? (.+)$/, (m) => (o) => loest(m[1].replace('?', 'x'), zahl(o))],
  [/^Was ist das Doppelte von (\d+)\?$/, (m) => wert(m[1] * 2)],
  [/^Was ist die Hälfte von ([\d.]+)\?$/, (m) => wert(zahl(m[1]) / 2)],
  [/^Wie viele (\w+) sind (\d+) (\w+)\?$/, (m) => wert(m[2] * MASS[`${m[1]}<${m[3] === 'Stunde' ? 'Stunden' : m[3]}`])],
  [/^Ein Rechteck ist (\d+) cm lang und (\d+) cm breit\. Wie viele cm ist sein Umfang lang\?$/, (m) => wert(2 * (+m[1] + +m[2]))],
  [/^Ein Rechteck ist (\d+) cm lang und (\d+) cm breit\. Wie viele cm² groß ist seine Fläche\?$/, (m) => wert(m[1] * m[2])],
  [/^Ein Würfel hat (\d+) cm lange Kanten\. Wie viele cm³ groß ist sein Volumen\?$/, (m) => wert(m[1] ** 3)],
  [/^Ein Dreieck hat die Winkel (\d+)° und (\d+)°\. Wie viel Grad hat der dritte Winkel\?$/, (m) => wert(180 - m[1] - m[2])],
  [/^Ein rechtwinkliges Dreieck hat die Katheten (\d+) cm und (\d+) cm\. Wie viele cm lang ist die Hypotenuse\?$/, (m) => wert(Math.hypot(+m[1], +m[2]))],
  [/^Welche Zahl ist eine Primzahl\?$/, () => (o) => prim(zahl(o))],
  [/^Welche Zahl ist durch (\d+) teilbar\?$/, (m) => (o) => zahl(o) % m[1] === 0],
  [/^Wie groß ist der Mittelwert von (\d+), (\d+) und (\d+)\?$/, (m) => wert((+m[1] + +m[2] + +m[3]) / 3)],
  // Gekürzt heißt: gleicher Wert und kein gemeinsamer Teiler
  [/^Kürze (\d+\/\d+) so weit wie möglich\.$/, (m) => (o) => gleich(zahl(o), zahl(m[1])) && o.split('/').every((n, _, [a, b]) => ![2, 3, 5, 7].some((t) => a % t === 0 && b % t === 0))],
  [/^Löse: (.+=.+)\. x = \?$/, (m) => (o) => loest(m[1], zahl(o))],
  [/^Löse: (.+=.+)\. Wie groß ist die positive Lösung\?$/, (m) => (o) => zahl(o) > 0 && loest(m[1], zahl(o))],
  [/^Welche Lösungen hat (.+=.+)\?$/, (m) => (o) => { const [a, b] = o.split(' und ').map(zahl); return a !== b && loest(m[1], a) && loest(m[1], b); }],
  [/^(?:Vereinfache|Multipliziere aus|Klammere aus): (.+)$/, (m) => (o) => (/[xa]/.test(m[1]) ? termGleich(o, m[1]) : gleich(zahl(o), zahl(m[1])))],
  [/^Welche Steigung hat die Gerade y = (.+)\?$/, (m) => wert(rechne(m[1], 1) - rechne(m[1], 0))],
  [/^An welcher Stelle x hat die Gerade y = (.+) ihre Nullstelle\?$/, (m) => (o) => gleich(rechne(m[1], zahl(o)), 0)],
  // Scheitel: Punkt liegt auf der Parabel, links und rechts davon gleich hoch
  [/^Welchen Scheitelpunkt hat y = (.+)\?$/, (m) => (o) => { const [x, y] = o.slice(1, -1).split('|').map(zahl); return gleich(rechne(m[1], x), y) && gleich(rechne(m[1], x - 1), rechne(m[1], x + 1)); }],
  [/^Du wirfst einen Würfel\. Wie wahrscheinlich ist eine (\d)\?$/, () => wert(1 / 6)],
  [/^Du wirfst einen Würfel\. Wie wahrscheinlich ist eine gerade Zahl\?$/, () => wert([1, 2, 3, 4, 5, 6].filter((n) => n % 2 === 0).length / 6)],
  [/^Ein Preis von (\d+) € steigt um (\d+) %\. Wie viele Euro kostet es dann\?$/, (m) => wert(m[1] * (1 + m[2] / 100))],
  [/^Ein Wert wächst jedes Jahr um (\d+) %\. Wie groß ist der Wachstumsfaktor\?$/, (m) => wert(1 + m[1] / 100)],
];

const schlecht = [];
const nein = (k, a, grund) => schlecht.push(`Klasse ${k}: „${a.text}“ ${grund}`);
for (let k = 1; k <= 10; k++) {
  for (const fach of ['math', 'german']) {
    const v = demoVorrat(k, fach);
    pruefe(`Klasse ${k}, ${fach}: mindestens 12 verschiedene Aufgaben`, v.length >= 12 && new Set(v.map((a) => a.text)).size === v.length, v.length);
    if (v.filter((a) => a.stufe === 'easy').length < 3) nein(k, v[0], 'zu wenig Leichtes zum Anfangen');
    for (const a of v) {
      if (/<|\*\*|unterstrichen|fett gedruckt|"/.test(a.text)) nein(k, a, 'enthält Zeichen, die die App nicht zeigt');
      if (a.optionen) {
        if (a.auch) nein(k, a, 'Auswahl braucht keine weiteren Schreibweisen');
        if (new Set(a.optionen).size !== a.optionen.length || a.optionen.length < 2) nein(k, a, 'hat doppelte oder zu wenige Optionen');
        if (a.optionen.filter((o) => o === a.loesung).length !== 1) nein(k, a, 'Lösung steht nicht genau einmal in der Auswahl');
      } else {
        // Ziffernfeld: bis 8 Zeichen, Komma und Minus gibt es dort nicht zusammen
        if (fach === 'math' && !/^(-?\d{1,7}|\d+,\d{1,3})$/.test(a.loesung)) nein(k, a, 'lässt sich mit dem Ziffernfeld nicht eingeben');
        for (const s of [a.loesung, ...(a.auch ?? [])]) {
          if (![a.loesung, ...(a.auch ?? [])].some((l) => antwortZaehlt(vergleicheAntwort(s, l, fach)))) nein(k, a, `erkennt „${s}“ nicht`);
        }
        if (fach === 'german' && zahlenGleich('1', a.loesung)) nein(k, a, 'würde als Zahl gewertet');
      }
      if (fach !== 'math') continue;
      const passend = WEGE.map(([muster, weg]) => [a.text.match(muster), weg]).filter(([m]) => m);
      if (passend.length !== 1) { nein(k, a, `hat ${passend.length} Rechenwege im Test`); continue; }
      try {
        const stimmt = passend[0][1](passend[0][0], a.optionen ?? []);
        if (!stimmt(a.loesung)) nein(k, a, `Lösung ${a.loesung} ist falsch`);
        if (a.optionen && a.optionen.filter(stimmt).length !== 1) nein(k, a, `richtig wären: ${a.optionen.filter(stimmt).join(' | ') || 'keine'}`);
      } catch (e) { nein(k, a, e.message); }
    }
  }
}
pruefe('Alle Mathe-Aufgaben nachgerechnet, jede Auswahl hat genau eine richtige Antwort', schlecht.length === 0, schlecht.join('\n       '));
{
  const auswahl = (fach, text) => { const a = demoVorrat(3, fach).find((x) => x.text === text); return a && `${a.optionen.join(' ')} → ${a.loesung}`; };
  pruefe('Rundungsaufgabe der Startseite', auswahl('math', 'Welche Zahl gerundet auf Zehner ergibt 80?') === '71 77 86 89 → 77');
  pruefe('Großschreibung: nur ein Nomen zur Wahl, alles klein geschrieben', auswahl('german', 'Welches Wort schreibt man groß?') === 'schnell gelb hund lachen → hund');
}
pruefe('Keine Klasse bekommt Aufgaben einer anderen', demoVorrat(11, 'math').length === 0 && demoVorrat(6, 'math') !== demoVorrat(5, 'math'));

for (let i = 0; i < 200; i++) {
  const k = 1 + (i % 10), fach = i % 2 ? 'german' : 'math';
  const r = getDemoQuestions(k, fach, 5);
  const texte = new Set(demoVorrat(k, fach).map((a) => a.text));
  const rang = r.map((q) => ['easy', 'medium', 'hard'].indexOf(q.difficulty));
  if (r.length !== 5 || new Set(r.map((q) => q.questionText)).size !== 5 || r.some((q) => q.grade !== k || !texte.has(q.questionText)) || rang.some((x, j) => j && x < rang[j - 1])) {
    pruefe('Runde: fünf verschiedene Aufgaben der Klasse, Leichtes zuerst', false, `Klasse ${k} ${fach}`); break;
  }
  if (i === 199) pruefe('Runde: fünf verschiedene Aufgaben der Klasse, Leichtes zuerst', true);
}
const frisch = await ladeModul('src/data/demoQuestions.ts');
const zwei = [...frisch.getDemoQuestions(3, 'math', 5), ...frisch.getDemoQuestions(3, 'math', 5)];
pruefe('Zweite Runde bringt neue Aufgaben', new Set(zwei.map((q) => q.questionText)).size === 10);
pruefe('Aufräumen nach der Anmeldung kennt alle Aufgaben', getAllDemoQuestionTexts().has('Wie viel ist 3 + 4?') && getAllDemoQuestionTexts().has('Welches Wort ist ein Tier?'));
pruefe('Satz am Ende', [0, 1, 2, 3, 4, 5].map(probeZeitSatz).join('|') === [
  'Jede richtige Aufgabe wären 30 Sekunden Bildschirmzeit.', 'Das wären 30 Sekunden Bildschirmzeit.', 'Das wäre 1 Minute Bildschirmzeit.',
  'Das wären 1,5 Minuten Bildschirmzeit.', 'Das wären 2 Minuten Bildschirmzeit.', 'Das wären 2,5 Minuten Bildschirmzeit.'].join('|'));

{
  const ablage = new Map();
  globalThis.localStorage = { getItem: (s) => ablage.get(s) ?? null, setItem: (s, v) => ablage.set(s, v), removeItem: (s) => ablage.delete(s) };
  const gemerkt = (...a) => { rolle.merkeRolle(...a); return JSON.stringify(rolle.gemerkteWahl()); };
  pruefe('Gemerkte Wahl: Klasse nur beim Kind und nur, wenn gewählt',
    gemerkt('child', 6) === '{"rolle":"child","klasse":6}' && gemerkt('child') === '{"rolle":"child","klasse":null}'
    && gemerkt('parent', 6) === '{"rolle":"parent","klasse":null}' && gemerkt('child', 99) === '{"rolle":"child","klasse":null}' && gemerkt(null) === 'null');
}

if (process.env.NUR_VORRAT) process.exit(fehler ? 1 : 0);

/* ── 2. Ablauf ─────────────────────────────────────────────────────────────── */

const { chromium } = await import('playwright');
const { beispieldaten, beantworte } = await import('./lib/supabase-attrappe.mjs');
const ADRESSE = 'https://lernzeit.app';
const LOKAL = 'http://127.0.0.1:4187';
const vorschau = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4187', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

/** `app`: meldet sich als Android-App. `flugmodus`: Nur die eingebauten Dateien kommen an, jede andere Anfrage scheitert. */
async function besuch({ app = false, flugmodus = false, pfad = '/start' } = {}) {
  const b = { ereignisse: [], netz: [], kinderkonto: null };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' });
  await ctx.addInitScript((istApp) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (istApp) window.CapacitorCustomPlatform = { name: 'android', plugins: {} };
  }, app);
  await ctx.route(/.*/, async (r) => {
    const q = r.request();
    const u = new URL(q.url());
    if (u.origin === ADRESSE) {
      const a = await fetch(`${LOKAL}${u.pathname}${u.search}`);
      return r.fulfill({ status: a.status, contentType: a.headers.get('content-type') ?? undefined, body: Buffer.from(await a.arrayBuffer()) });
    }
    if (!/supabase\.co$/.test(u.hostname)) return r.abort('internetdisconnected');
    let k = {}; try { k = JSON.parse(q.postData() || '{}'); } catch { /* leer */ }
    if (u.pathname.endsWith('/analytics_events') && q.method() === 'POST') {
      b.ereignisse.push(...[].concat(k));
      return flugmodus ? r.abort('internetdisconnected') : r.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
    }
    if (q.method() !== 'OPTIONS') b.netz.push(`${q.method()} ${u.pathname}`);
    if (flugmodus) return r.abort('internetdisconnected');
    if (u.pathname.endsWith('/functions/v1/confirm-child-account')) {
      if (q.method() === 'POST') b.kinderkonto = k;
      return r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"Test zu Ende"}' });
    }
    return beantworte(r, beispieldaten());
  });
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  Object.assign(b, { ctx, page,
    knopf: (name) => page.getByRole('button', { name, exact: typeof name === 'string' }),
    bild: async (name) => { if (process.env.BILDER) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.BILDER}/${name}.png` }); } },
    von: (name) => b.ereignisse.filter((e) => e.event_name === name).map((e) => e.properties),
  });
  await page.goto(`${ADRESSE}${pfad}`, { waitUntil: 'load' });
  return b;
}

/** /start ist vorgerendert: Ein Tipp, bevor React übernommen hat, verpufft. */
async function zurKlassenwahl(b) {
  for (let i = 0; i < 6; i++) {
    await b.knopf('Erste Runde ausprobieren').first().click();
    try { await b.page.getByRole('heading', { name: 'In welche Klasse gehst du?' }).waitFor({ timeout: 3000 }); return; } catch { /* noch einmal */ }
  }
  throw new Error('Klassenwahl erscheint nicht');
}

/** Spielt fünf Aufgaben, die ersten `falsch` davon falsch. Gibt die Aufgabentexte zurück. */
async function spiele(b, klasse, fach, falsch = 0) {
  const vorrat = demoVorrat(klasse, fach);
  const gesehen = [];
  for (let n = 0; n < 5; n++) {
    const ueberschrift = b.page.locator('h1.frage-text');
    await ueberschrift.waitFor({ timeout: 15000 });
    await b.page.waitForFunction((alt) => document.querySelector('h1.frage-text')?.textContent?.trim() !== alt, gesehen.at(-1) ?? null);
    const text = (await ueberschrift.textContent()).trim();
    const a = vorrat.find((x) => x.text === text);
    if (!a) throw new Error(`Aufgabe gehört nicht zu Klasse ${klasse}, ${fach}: ${text}`);
    gesehen.push(text);
    const daneben = n < falsch;
    if (a.optionen) {
      await b.page.locator('fieldset').getByRole('button', { name: daneben ? a.optionen.find((o) => o !== a.loesung) : a.loesung, exact: true }).click();
    } else if (fach === 'math') {
      const feld = b.page.getByRole('group', { name: 'Ziffernfeld' });
      for (const z of daneben ? '1234567' : a.loesung) await feld.getByRole('button', { name: z === '-' ? 'Minus' : z === ',' ? 'Komma' : z, exact: true }).click();
    } else {
      await b.page.locator('fieldset input').fill(daneben ? 'xyz' : a.loesung);
    }
    if (n === 0) await b.bild(`aufgabe-${klasse}-${fach}`);
    await b.knopf('Prüfen').click();
    await b.page.getByText(daneben ? /^(Fast\.|Nicht ganz\.)$/ : /^Richtig!$/).first().waitFor({ timeout: 5000 });
    if (n === 0) await b.bild(`ergebnis-${klasse}-${fach}`);
    await b.knopf(n === 4 ? /Fertig/ : 'Weiter').click();
  }
  return gesehen;
}

async function lauf(name, tun) {
  try { await tun(); } catch (e) { pruefe(name, false, String(e.message).split('\n').slice(0, 4).join(' ')); }
}

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }

  await lauf('App im Flugmodus', async () => {
    const b = await besuch({ app: true, flugmodus: true, pfad: '/' });
    await b.knopf('Erste Runde ausprobieren').waitFor({ timeout: 20000 });
    const hero = b.page.locator('[data-abschnitt="hero"]');
    pruefe('App-Start: genau zwei Knöpfe', (await hero.getByRole('button').allTextContents()).map((s) => s.trim()).join('|') === 'Erste Runde ausprobieren|Ich habe schon ein Konto');
    await b.bild('app-start');
    await zurKlassenwahl(b);
    await b.bild('klassenwahl');
    await b.knopf('Klasse 6').click();
    const g = await spiele(b, 6, 'math', 1);
    pruefe('App: Klasse 6 bekommt Aufgaben der Klasse 6', g.length === 5);
    await b.page.getByText('4 von 5 richtig.').waitFor({ timeout: 5000 });
    pruefe('App: „Das wären 2 Minuten Bildschirmzeit.“', await b.page.getByText('Das wären 2 Minuten Bildschirmzeit.').isVisible());
    pruefe('App: kein Aufruf außer den Ereignissen', b.netz.length === 0, b.netz.join(', '));
    await b.bild('ende');
    for (let i = 0; i < 40 && !b.von('demo_beendet').length; i++) await b.page.waitForTimeout(250);
    pruefe('App: demo_started mit app_start, demo_beendet mit Klasse und Ergebnis',
      b.von('demo_started')[0]?.position === 'app_start' && b.von('demo_beendet').length === 1 && b.von('demo_beendet')[0].klasse === 6 && b.von('demo_beendet')[0].richtig === 4, JSON.stringify(b.von('demo_beendet')));
    await b.knopf('Noch eine Runde ausprobieren').click();
    await b.page.getByRole('heading', { name: 'In welche Klasse gehst du?' }).waitFor({ timeout: 5000 });
    await b.page.getByRole('radio', { name: 'Deutsch' }).click();
    await b.bild('klassenwahl-deutsch');
    await b.knopf('Klasse 2').click();
    await spiele(b, 2, 'german', 0);
    pruefe('App: zweite Runde in Deutsch', await b.page.getByText('Das wären 2,5 Minuten Bildschirmzeit.').isVisible());
    await b.ctx.close();
  });

  await lauf('App, schon ein Konto', async () => {
    const b = await besuch({ app: true, pfad: '/' });
    await b.knopf('Ich habe schon ein Konto').click();
    await b.page.getByRole('tab', { name: 'Anmelden', selected: true }).waitFor({ timeout: 10000 });
    pruefe('App: „Ich habe schon ein Konto“ öffnet die Anmeldung', true);
    await b.ctx.close();
  });

  await lauf('Website, Kind', async () => {
    const b = await besuch();
    const hero = b.page.locator('[data-abschnitt="hero"]');
    await hero.getByRole('button', { name: 'Kostenlos registrieren' }).waitFor({ timeout: 15000 });
    pruefe('Website: Proberunde vor Registrieren', (await hero.getByRole('button').allTextContents()).map((s) => s.trim()).slice(0, 2).join('|') === 'Erste Runde ausprobieren|Kostenlos registrieren');
    await b.bild('website-hero');
    await zurKlassenwahl(b);
    const vorher = b.netz.length;
    await b.knopf('Klasse 6').click();
    await spiele(b, 6, 'math', 2);
    pruefe('Website: auch hier kein Aufruf während der Runde', b.netz.length === vorher, b.netz.slice(vorher).join(', '));
    await b.knopf('Ich lerne selbst').click();
    await b.page.getByText('Kinder-Konto', { exact: false }).waitFor({ timeout: 10000 });
    pruefe('Kind: Klasse 6 steht im Formular', (await b.page.locator('form select').inputValue()) === '6');
    await b.bild('formular-kind');
    for (let i = 0; i < 40 && !(b.von('demo_konto').length && b.von('sign_up_step').length); i++) await b.page.waitForTimeout(250); // Ereignisse kommen nach
    pruefe('Website: demo_started mit hero, demo_konto mit Rolle', b.von('demo_started')[0]?.position === 'hero' && b.von('demo_konto')[0]?.rolle === 'child');
    pruefe('Kind: Rollenschritt wird gezählt', b.von('sign_up_step').some((e) => e.schritt === 'rolle_gewaehlt' && e.rolle === 'child'));
    await b.knopf(/Ohne E-Mail/).click();
    await b.page.locator('#name').fill('Mia');
    await b.page.locator('#username').fill('mia_6');
    await b.page.locator('#password-signup-nomail').fill('geheim123');
    await b.knopf('Konto erstellen').click();
    for (let i = 0; i < 40 && !b.kinderkonto; i++) await b.page.waitForTimeout(250);
    pruefe('Kind: Konto wird mit Rolle Kind und Klasse 6 angelegt', b.kinderkonto?.role === 'child' && b.kinderkonto?.grade === 6, JSON.stringify({ r: b.kinderkonto?.role, k: b.kinderkonto?.grade }));
    await b.page.locator('form select').selectOption('7');
    pruefe('Kind: Klasse lässt sich ändern', (await b.page.locator('form select').inputValue()) === '7');
    await b.knopf('Rolle ändern').click();
    pruefe('Kind: Rolle lässt sich ändern', await b.page.getByText('Wer legt hier ein Konto an?').isVisible());
    await b.ctx.close();
  });

  await lauf('Website, Elternteil', async () => {
    const b = await besuch({ pfad: '/?demo=true' });
    await b.page.getByRole('radio', { name: 'Deutsch' }).click();
    await b.knopf('Klasse 9').click();
    await spiele(b, 9, 'german', 5);
    pruefe('Alles falsch: freundlicher Satz', await b.page.getByText('Jede richtige Aufgabe wären 30 Sekunden Bildschirmzeit.').isVisible());
    await b.knopf('Ich bin Mama oder Papa').click();
    await b.page.getByText('Eltern-Konto', { exact: false }).waitFor({ timeout: 10000 });
    pruefe('Elternteil: Eltern-Formular ohne Klasse', (await b.page.locator('form select').count()) === 0);
    await b.bild('formular-eltern');
    await b.ctx.close();
  });
} catch (e) {
  pruefe('Ablauf', false, e.message);
} finally {
  await browser.close();
  vorschau.kill();
}
if (fehler) { console.error(`${fehler} Fehler`); process.exit(1); }
