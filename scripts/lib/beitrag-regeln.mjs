/**
 * Regeln fuer Beitraege auf Facebook und Instagram.
 *
 * Diese Beitraege gehen ohne Einzelfreigabe online. Deshalb prueft diese Datei
 * streng: Ein Fehler verhindert den Beitrag, ein Hinweis soll den Agenten zum
 * Umschreiben bringen.
 *
 * Die Werberegeln aus supabase/functions/_shared/ad-rules.ts gelten mit; nur
 * Regeln, die fuer Anzeigen gedacht sind (Siezen, Laenge), bleiben weg.
 */
import * as esbuild from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FALTMODELLE, SUCHMOTIVE, WELTEN } from './beitrag-bildformate.mjs';
import { RAETSELFORMATE, pruefeRaetselformat } from './beitrag-raetselformate.mjs';

/** Laedt eine TypeScript-Datei des Projekts, damit es keine zweite Fassung gibt. */
export async function ladeTs(pfad) {
  const dir = mkdtempSync(join(tmpdir(), 'lernzeit-ts-'));
  try {
    const ziel = join(dir, 'modul.mjs');
    await esbuild.build({ entryPoints: [pfad], bundle: true, format: 'esm', outfile: ziel, logLevel: 'error' });
    return await import(pathToFileURL(ziel).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const VORLAGEN = ['suchbild', 'falten', 'haende', ...RAETSELFORMATE, 'raetsel', 'tipps', 'satz', 'chat'];
export const FORMATE = { suchbild: ['reel'], falten: ['reel'], haende: ['reel'], streichholz: ['reel'], taeuschung: ['reel'], zaehlen: ['reel'], raetsel: ['karussell', 'reel'], tipps: ['karussell'], satz: ['bild'], chat: ['bild', 'reel'] };
export const ZIELGRUPPEN = ['eltern', 'jugendliche', 'familie'];

/** Regeln aus ad-rules.ts, die auch hier einen Fehler bedeuten. */
const WERBEREGELN = new Set(['6.3', '6.5', '6.6', '6.7', 'Datenschutz', 'V2', 'V3', 'V6']);

/** [Name, Muster, Erklaerung]; gilt fuer Bildtexte und Beschreibung. */
const VERBOTEN = [
  ['Politik', /\b(AfD|CDU|CSU|SPD|FDP|BSW|Grünen?|Linkspartei|Bundestag|Minister(?:in|ium)?|Kanzler(?:in)?|Handyverbot|Social-Media-Verbot|Mindestalter|Altersgrenze)\b/i,
    'Keine politischen Themen.'],
  ['Gesundheit', /\b(ADHS|ADS|Depression\w*|Therapie\w*|Diagnose\w*|Medikament\w*|Handysucht|süchtig|Sucht)\b/i,
    'Keine Aussagen zu Krankheiten oder Sucht.'],
  ['Herabsetzung', /\b(dumm\w*|faul\w*|blöd\w*|Versager\w*|Rabeneltern|Rabenmutter|Helikopter\w*)\b/i,
    'Niemanden herabsetzen, weder Kinder noch Eltern.'],
  ['Versprechen', /garantiert|100 ?%|nie wieder|bessere[nr]? Noten|Noten verbessern|nachweislich|unumgehbar|Testsieger|von (?:Experten|Ärzten|Lehrern) empfohlen/i,
    'Kein Versprechen, das LernZeit nicht belegen kann.'],
  ['Person', /\b(Vater|Mutter|Papa|Mama) von\b|\bmeine[nr]? (Tochter|Töchter|Sohn|Söhne|Kinder)\b|ich als Gründer/i,
    'LernZeit tritt als Seite auf, nicht als Person, und erfindet keine Familiengeschichten.'],
  ['Automatische Freigabe', /automatisch (?:frei|genehmigt)|gibt (?:die )?Zeit automatisch/i,
    'Genehmigen ist immer ein Schritt der Eltern (docs/funktionsstand.md).'],
];

/**
 * Klingt wie eine Kundenstimme. Erlaubt sind nur echte Aussagen mit Erlaubnis; erfundene sind irrefuehrend und
 * immer unzulaessig (UWG, Anhang Nr. 23c), auch mit KI-Hinweis.
 */
const KUNDENSTIMME = /\b(?:Kundenstimmen?|Elternstimmen?|Echte Stimmen?|Testimonials?|Erfahrungsberichte?|Rezension(?:en)?|Kundenbewertung(?:en)?)\b|[★⭐]|\b\d(?:,\d)? Sterne\b|\b(?:seit (?:wir|ich) LernZeit|dank LernZeit|LernZeit hat (?:uns|mir|unser\w*))\b|\b(?:sagt|schreibt|berichtet) (?:eine? )?(?:Mutter|Vater|Mama|Papa|Nutzerin|Nutzer|Kundin|Kunde|Familie)\b/i;
const mitErlaubnis = (s) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(s?.karte ?? '') && /^20\d\d-\d\d-\d\d$/.test(s?.erlaubnis ?? '');

const HINWEISE = [
  [/nicht nur\b[^.]*\bsondern auch/i, '„Nicht nur …, sondern auch …“ klingt nach KI-Text.'],
  [/—|\s–\s/, 'Gedankenstrich als Rhythmusmittel: Punkt oder Komma wirken natürlicher.'],
  [/\bin der heutigen (?:Zeit|Welt)|tauche? ein|entdecke|revolution|mühelos|nahtlos|im Handumdrehen/i, 'Typisches Werbevokabular.'],
  [/\p{Extended_Pictographic}/u, 'Emoji: höchstens eines, besser keines.'],
];

/** Alle Texte, die auf dem Bild oder im Video stehen. */
export function bildtexte(b) {
  const i = b.inhalt ?? {};
  return [i.oben, i.frage, i.abspann, ...(i.optionen ?? []), i.erklaerung, i.titel, i.notiz, i.satz, i.quelle, i.schluss,
    ...(i.punkte ?? []).flatMap((p) => [p.titel, p.text]), ...(i.nachrichten ?? []).map((n) => n.text)]
    .filter((t) => typeof t === 'string' && t.trim());
}

/** Rechnet einen einfachen Ausdruck aus Zahlen, + - * / ( ) aus. Alles andere: null. */
export function rechne(ausdruck) {
  const s = String(ausdruck).replaceAll('·', '*').replaceAll(':', '/').replaceAll('−', '-').replaceAll(',', '.');
  if (!/^[\d\s.+\-*/()]+$/.test(s)) return null;
  try {
    const wert = Function(`"use strict"; return (${s});`)();
    return Number.isFinite(wert) ? Math.round(wert * 1e6) / 1e6 : null;
  } catch {
    return null;
  }
}

const alsZahl = (t) => {
  const m = String(t).replaceAll('.', '').replace(',', '.').replace('−', '-').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** Prueft einen Beitrag. `pruefeMotiv` kommt aus ad-rules.ts. */
export function pruefeBeitrag(b, pruefeMotiv) {
  const fehler = [];
  const hinweise = [];
  const text = b.text ?? '';
  const bild = bildtexte(b);
  const alles = [text, ...bild].join('\n');

  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(b.schluessel ?? '')) fehler.push('schluessel: nur Kleinbuchstaben, Ziffern und Bindestrich.');
  if (!VORLAGEN.includes(b.vorlage)) fehler.push(`vorlage: eine von ${VORLAGEN.join(', ')}.`);
  else if (!FORMATE[b.vorlage].includes(b.format)) fehler.push(`format: bei „${b.vorlage}“ nur ${FORMATE[b.vorlage].join(' oder ')}.`);
  if (!ZIELGRUPPEN.includes(b.zielgruppe)) fehler.push(`zielgruppe: eine von ${ZIELGRUPPEN.join(', ')}.`);
  if (!b.thema) fehler.push('thema fehlt.');

  // Beschreibung
  if (text.length < 40 || text.length > 1500) fehler.push('text: 40 bis 1500 Zeichen.');
  if (!/\bKI\b/.test(text)) fehler.push('KI-Hinweis fehlt (letzte Zeile, z. B. „Erstellt mit KI.“).');
  if ((text.match(/#[\p{L}\d_]+/gu) ?? []).length > 5) fehler.push('Höchstens 5 Hashtags.');
  if (/(^|\s)@(?!lernzeit_app\b)[\w.]+/.test(text)) fehler.push('Keine anderen Konten markieren.');
  if (/https?:\/\//i.test(text)) fehler.push('Kein Link im Text (Instagram macht ihn nicht klickbar). Besser: „Link im Profil“.');
  const ersteZeile = text.split('\n')[0];
  if (ersteZeile.length > 125) hinweise.push('Erste Zeile ist länger als 125 Zeichen und wird abgeschnitten.');

  const echteStimme = mitErlaubnis(b.stimme);
  if ((b.stimme || KUNDENSTIMME.test(alles)) && !echteStimme) {
    fehler.push('Kundenstimme: nur echte Aussagen, mit stimme.karte (freigegebene Karte) und stimme.erlaubnis (Datum). Nie erfinden.');
  }
  for (const [name, muster, warum] of VERBOTEN) {
    if (name === 'Person' && echteStimme) continue;
    const treffer = alles.match(muster);
    if (treffer) fehler.push(`${name}: „${treffer[0]}“. ${warum}`);
  }
  if (b.zielgruppe === 'jugendliche' && /\b(kauf\w*|Premium|Abo|bestell\w*)\b|jetzt holen|sag deinen Eltern/i.test(alles)) {
    fehler.push('Keine Kaufaufforderung an Kinder und Jugendliche (UWG, Anhang Nr. 28).');
  }
  // Zahlen ueber Menschen brauchen eine Quelle im Bild oder in der Beschreibung.
  if (/\d+ ?(?:%|Prozent)|\b(?:Studie|Umfrage)\b|jede[rs]? (?:zweite|dritte|vierte|fünfte)/i.test(alles) && !/Quelle:/i.test(alles) && b.vorlage !== 'raetsel') {
    fehler.push('Zahl oder Studie ohne „Quelle: …“.');
  }
  for (const f of pruefeMotiv({ ueberschrift: '', text: b.vorlage === 'raetsel' ? text : alles })) {
    if (f.schwere === 'verstoss' && WERBEREGELN.has(f.regel) && !(f.regel === '6.6' && /Quelle:/i.test(alles))) {
      fehler.push(`Werberegel ${f.regel}: „${f.fundstelle}“. ${f.erklaerung}`);
    }
  }
  for (const [muster, warum] of HINWEISE) if (muster.test(alles)) hinweise.push(warum);

  // Aufbau je Vorlage
  const i = b.inhalt ?? {};
  // Bild-Formate: hoechstens eine kurze Zeile auf dem Bild, das Bild erklaert sich selbst.
  if (RAETSELFORMATE.includes(b.vorlage)) fehler.push(...pruefeRaetselformat(b));
  if (['suchbild', 'falten', 'haende', ...RAETSELFORMATE].includes(b.vorlage)) {
    if (i.welt && !WELTEN[i.welt]) fehler.push(`welt: eine von ${Object.keys(WELTEN).join(', ')}.`);
    if (i.frage && i.frage.length > 42) fehler.push(`${b.vorlage}: frage höchstens 42 Zeichen, das Bild soll wirken.`);
    if (typeof i.abspann === 'string' && i.abspann.length > 80) fehler.push('abspann: höchstens 80 Zeichen.');
    if (text.length > 260) fehler.push('text: bei Bild-Formaten höchstens 260 Zeichen.');
  }
  if (b.vorlage === 'suchbild' && !SUCHMOTIVE[i.motiv]) fehler.push(`suchbild: motiv eines von ${Object.keys(SUCHMOTIVE).join(', ')}.`);
  if (b.vorlage === 'falten' && (!FALTMODELLE.includes(i.modell) || !i.frage)) fehler.push(`falten: frage und modell (${FALTMODELLE.join(', ')}) angeben.`);
  if (b.vorlage === 'haende' && !(i.beispiele?.length === 2 && i.beispiele.every((n) => Number.isInteger(n) && n >= 2 && n <= 9) && i.beispiele[0] !== i.beispiele[1])) {
    fehler.push('haende: beispiele sind zwei verschiedene ganze Zahlen von 2 bis 9.');
  }
  if (b.vorlage === 'raetsel') {
    const o = i.optionen ?? [];
    if (!i.frage || i.frage.length > 120) fehler.push('raetsel: frage fehlt oder ist länger als 120 Zeichen.');
    if (o.length !== 3) fehler.push('raetsel: genau 3 Antworten.');
    if (new Set(o.map((x) => String(x).trim().toLowerCase())).size !== o.length) fehler.push('raetsel: Antworten doppelt.');
    if (o.some((x) => String(x).length > 40)) fehler.push('raetsel: Antworten höchstens 40 Zeichen.');
    if (!Number.isInteger(i.richtig) || i.richtig < 0 || i.richtig >= o.length) fehler.push('raetsel: richtig = Position der richtigen Antwort (0, 1 oder 2).');
    if (!i.erklaerung || i.erklaerung.length > 160) fehler.push('raetsel: erklaerung fehlt oder ist länger als 160 Zeichen.');
    if (i.rechnung) {
      const wert = rechne(i.rechnung);
      if (wert === null) fehler.push('raetsel: rechnung enthält mehr als Zahlen und + - * / ( ).');
      else {
        const passend = o.map((x, n) => (alsZahl(x) !== null && Math.abs(alsZahl(x) - wert) < 1e-6 ? n : -1)).filter((n) => n >= 0);
        if (passend.length !== 1 || passend[0] !== i.richtig) {
          fehler.push(`raetsel: Die Rechnung ergibt ${wert}, das passt nicht zu genau der markierten Antwort.`);
        }
      }
    } else if (!i.geprueft) {
      fehler.push('raetsel: Ohne rechnung muss geprueft sagen, wie die Lösung geprüft wurde und warum die anderen Antworten falsch sind.');
    }
  }
  if (b.vorlage === 'tipps') {
    const p = i.punkte ?? [];
    if (!i.titel || i.titel.length > 70) fehler.push('tipps: titel fehlt oder ist länger als 70 Zeichen.');
    if (p.length < 3 || p.length > 6) fehler.push('tipps: 3 bis 6 Punkte.');
    if (p.some((x) => !x.titel || x.titel.length > 50 || !x.text || x.text.length > 190)) fehler.push('tipps: je Punkt titel (höchstens 50) und text (höchstens 190 Zeichen).');
  }
  if (b.vorlage === 'satz' && (!i.satz || i.satz.length > 150)) fehler.push('satz: satz fehlt oder ist länger als 150 Zeichen.');
  if (b.vorlage === 'chat') {
    const n = i.nachrichten ?? [];
    if (n.length < 3 || n.length > 7) fehler.push('chat: 3 bis 7 Nachrichten.');
    if (n.some((x) => !['kind', 'eltern'].includes(x.von) || !x.text || x.text.length > 90)) fehler.push('chat: je Nachricht von (kind oder eltern) und text (höchstens 90 Zeichen).');
  }
  return { fehler, hinweise };
}
