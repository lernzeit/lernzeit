/**
 * Tests der Regeln fuer automatische Beitraege.   npm run test:social
 */
import { ladeTs, pruefeBeitrag, rechne } from './lib/beitrag-regeln.mjs';

const { pruefeMotiv } = await ladeTs('supabase/functions/_shared/ad-rules.ts');
let fehler = 0;
const pruefe = (name, ok, zusatz = '') => { if (!ok) { fehler++; console.error(`FEHLER ${name} ${zusatz}`); } else console.log(`ok     ${name}`); };
const grund = (b) => pruefeBeitrag(b, pruefeMotiv).fehler;

const raetsel = {
  schluessel: 'test-raetsel', vorlage: 'raetsel', format: 'reel', zielgruppe: 'familie', thema: 'Punkt vor Strich',
  text: 'Schaffst du das im Kopf?\n\nErstellt mit KI-Unterstützung.\n#mathe',
  inhalt: { oben: 'Erst denken', fach: 'Mathe, Klasse 5', frage: '2 + 3 · 4 = ?', optionen: ['20', '14', '24'], richtig: 1, erklaerung: 'Punkt vor Strich.', rechnung: '2+3*4' },
};
const satz = { schluessel: 'test-satz', vorlage: 'satz', format: 'bild', zielgruppe: 'eltern', thema: 'Alltag',
  text: 'Wie ist das bei euch zu Hause?\n\nErstellt mit KI-Unterstützung.', inhalt: { satz: '„Nur noch fünf Minuten.“ Seit einer Stunde.' } };
const mit = (b, aenderung) => ({ ...b, ...aenderung, inhalt: { ...b.inhalt, ...(aenderung.inhalt ?? {}) } });
const bemaengelt = (name, b, wort) => { const g = grund(b); pruefe(name, g.some((x) => x.includes(wort)), JSON.stringify(g)); };

pruefe('gutes Rätsel', grund(raetsel).length === 0, JSON.stringify(grund(raetsel)));
pruefe('guter Satz', grund(satz).length === 0, JSON.stringify(grund(satz)));
bemaengelt('falsche Lösung fällt auf', mit(raetsel, { inhalt: { richtig: 0 } }), 'Rechnung ergibt 14');
bemaengelt('zwei richtige Antworten fallen auf', mit(raetsel, { inhalt: { optionen: ['14', '14,0', '24'], richtig: 0 } }), 'nicht zu genau');
bemaengelt('Rätsel ohne Rechnung braucht Prüfvermerk', mit(raetsel, { inhalt: { rechnung: undefined } }), 'geprueft');
bemaengelt('KI-Hinweis Pflicht', mit(satz, { text: 'Wie ist das bei euch zu Hause? Schreibt es gern in die Kommentare.' }), 'KI-Hinweis');
bemaengelt('Versprechen', mit(satz, { text: 'Mit LernZeit gibt es garantiert keinen Streit mehr. Erstellt mit KI.' }), 'Versprechen');
bemaengelt('Politik', mit(satz, { text: 'Was haltet ihr vom Handyverbot an Schulen? Erstellt mit KI.' }), 'Politik');
bemaengelt('Person', mit(satz, { text: 'Als Vater von drei Kindern kenne ich das gut. Erstellt mit KI.' }), 'Person');
bemaengelt('Zahl ohne Quelle', mit(satz, { inhalt: { satz: '54 % der Eltern streiten übers Handy.' } }), 'Quelle');
pruefe('Zahl mit Quelle', grund(mit(satz, { inhalt: { satz: 'Mehr als die Hälfte streitet übers Handy.', quelle: 'Quelle: AXA Schweiz, 2025' } })).length === 0);
bemaengelt('Kaufaufforderung an Jugendliche', mit(satz, { zielgruppe: 'jugendliche', text: 'Hol dir jetzt Premium und lerne los. Erstellt mit KI.' }), 'Kaufaufforderung');
bemaengelt('fremde Konten markieren', mit(satz, { text: 'Danke an @anna.k für die Idee zu diesem Beitrag. Erstellt mit KI.' }), 'markieren');
bemaengelt('zu viele Hashtags', mit(satz, { text: 'Wie ist das bei euch? Erstellt mit KI. #a1 #b2 #c3 #d4 #e5 #f6' }), 'Hashtags');
bemaengelt('Nutzerzahlen', mit(satz, { text: 'Schon über 1.000 Familien nutzen LernZeit jeden Tag. Erstellt mit KI.' }), '6.6');
// Kundenstimmen: nur echte Aussagen mit Erlaubnis, nie erfundene (UWG, Anhang Nr. 23c).
const lob = mit(satz, { inhalt: { oben: 'Echte Stimme', satz: '„Meine Tochter fragt jetzt selbst nach Aufgaben.“', quelle: 'Eine Mutter, per Nachricht, mit Erlaubnis' } });
bemaengelt('Kundenstimme ohne Erlaubnis', lob, 'Kundenstimme');
bemaengelt('erfundenes Lob', mit(satz, { inhalt: { satz: '„Seit wir LernZeit nutzen, ist abends Ruhe.“' } }), 'Kundenstimme');
bemaengelt('Sterne', mit(satz, { inhalt: { satz: '★★★★★ Endlich Ruhe beim Handy.' } }), 'Kundenstimme');
bemaengelt('Erlaubnis ohne Karte', { ...lob, stimme: { erlaubnis: '2027-01-12' } }, 'Kundenstimme');
pruefe('echte Stimme mit Erlaubnis', grund({ ...lob, stimme: { karte: 'f864add6-b66d-44d0-a37e-f37ba09f8ebc', erlaubnis: '2027-01-12' } }).length === 0,
  JSON.stringify(grund({ ...lob, stimme: { karte: 'f864add6-b66d-44d0-a37e-f37ba09f8ebc', erlaubnis: '2027-01-12' } })));
pruefe('Klecksi erzählt', grund(mit(satz, { inhalt: { oben: 'Klecksi erzählt', satz: 'Zwei Tage ohne Aufgaben. Ich trockne hier gerade ein.' } })).length === 0);
bemaengelt('Herabsetzung', mit(satz, { inhalt: { satz: 'Mein Kind ist einfach faul.' } }), 'Herabsetzung');
bemaengelt('unbekannte Vorlage', mit(satz, { vorlage: 'quatsch' }), 'vorlage');
bemaengelt('Tipps nur als Karussell', mit(satz, { vorlage: 'tipps', format: 'reel' }), 'format');
// Bild-Formate: das Bild traegt, hoechstens eine kurze Zeile
const such = { schluessel: 'test-such', vorlage: 'suchbild', format: 'reel', zielgruppe: 'familie', thema: 'Suchbild',
  text: 'Wie viele Sekunden hast du gebraucht?\n\nErstellt mit KI.', inhalt: { motiv: 'huetchen', welt: 'silvester' } };
pruefe('gutes Suchbild', grund(such).length === 0, JSON.stringify(grund(such)));
bemaengelt('Suchbild: unbekanntes Motiv', mit(such, { inhalt: { motiv: 'hase' } }), 'motiv');
const holz = mit(such, { vorlage: 'streichholz', inhalt: { start: '5+7=2', ziel: '9-7=2' } });
pruefe('Streichholz mit einer Lösung', grund(holz).length === 0, JSON.stringify(grund(holz)));
bemaengelt('Streichholz: falsche Lösung', mit(such, { vorlage: 'streichholz', inhalt: { start: '5+7=2', ziel: '5+7=12' } }), 'nicht mit einem');
bemaengelt('Streichholz: mehrere Lösungen verschwiegen', mit(such, { vorlage: 'streichholz', inhalt: { start: '6+4=4', ziel: '0+4=4' } }), 'mehrere');
bemaengelt('Zählen: zu viele', mit(such, { vorlage: 'zaehlen', inhalt: { farbe: 'blau', anzahl: 20 } }), 'anzahl');
bemaengelt('Täuschung unbekannt', mit(such, { vorlage: 'taeuschung', inhalt: { art: 'x' } }), 'art');
bemaengelt('Bild-Format: Zeile zu lang', mit(such, { inhalt: { frage: 'Findest du unter allen diesen vielen bunten Figuren den einen ohne Hut?' } }), '42 Zeichen');
bemaengelt('Abspann zu lang', mit(such, { inhalt: { abspann: 'LernZeit '.repeat(10) } }), 'abspann');
bemaengelt('Bild-Format: Beschreibung zu lang', mit(such, { text: `${'Such mit deinem Kind. '.repeat(13)}Erstellt mit KI.` }), '260');
bemaengelt('Falten: unbekanntes Modell', mit(such, { vorlage: 'falten', inhalt: { modell: 'elefant', frage: 'Was wird das?' } }), 'modell');
pruefe('Falten', grund(mit(such, { vorlage: 'falten', inhalt: { modell: 'hund', frage: 'Was wird das?' } })).length === 0);
bemaengelt('Hände: nur 2 bis 9', mit(such, { vorlage: 'haende', inhalt: { beispiele: [1, 7] } }), 'beispiele');
pruefe('rechne: Punkt vor Strich', rechne('2 + 3 · 4') === 14);
pruefe('rechne: Komma und Division', rechne('60 : 0,8') === 75);
pruefe('rechne: führt keinen Code aus', rechne('process.exit(1)') === null && rechne('1;2') === null);

if (fehler) { console.error(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlle Regeln geprüft.');
