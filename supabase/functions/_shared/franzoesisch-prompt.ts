/**
 * Vorgaben für Französisch-Aufgaben (22.12.2026), gemeinsam für Live-Erzeugung und Vorproduktion.
 *
 * Französisch ist in Deutschland meist die zweite Fremdsprache (Beginn Klasse 5, 6 oder 7). Der Stoff richtet sich
 * deshalb nach Lernjahren und bleibt am unteren Rand der Klasse.
 */
export function franzoesischStoff(klasse: number): string {
  if (klasse <= 6) {
    return '1. Lernjahr: Begrüßung, Familie, Schule, Zahlen bis 60, Farben, Tiere, Hobbys, Uhrzeit. Artikel le/la/l’/les und un/une/des, être, avoir, Verben auf -er im Präsens, einfache Verneinung ne … pas, mon/ma/mes. KEINE Vergangenheitszeiten.';
  }
  if (klasse === 7) {
    return '1.–2. Lernjahr: Einkaufen, Essen, Wegbeschreibung, Kleidung, Tagesablauf. Verben auf -er, aller, faire, prendre, pouvoir, vouloir im Präsens, futur proche, Zusammenziehungen au/aux und du/des, Teilungsartikel, Adjektive angleichen, passé composé mit avoir (regelmäßig).';
  }
  if (klasse === 8) {
    return '2.–3. Lernjahr: Reisen, Medien, Gesundheit, Frankreich kennenlernen. passé composé mit avoir und être, Verben auf -ir und -re, Verben mit se, Objektpronomen (le, la, les, lui, leur), Vergleiche plus/moins/aussi … que, Relativsätze mit qui/que/où.';
  }
  return '3.–5. Lernjahr: Gesellschaft, Umwelt, Berufe, Frankophonie. imparfait und passé composé, futur simple, conditionnel, Bedingungssätze mit si, Pronomen y und en, häufige Auslöser des subjonctif, Adverbien auf -ment, Redewendungen.';
}

export const FRANZOESISCH_REGEL = `FRANZÖSISCH – VERBINDLICH:
- Arbeitsanweisung auf Deutsch, Beispielsätze und gesuchte Wörter auf Französisch (oder Übersetzung ins Deutsche).
- Alle französischen Wörter mit den richtigen Sonderzeichen schreiben: é è ê ë à â ç î ï ô ù û œ. Nie weglassen, nie umschreiben (école, garçon, être, sœur, où). Apostroph als ' schreiben (l'ami, j'ai).
- Nomen, deren Geschlecht sonst unklar wäre, mit Artikel abfragen („das Haus“ → la maison) und die Frage so stellen, dass klar ist, ob der Artikel zur Antwort gehört.
- Genau eine Lösung: Bei Lücken Person und Zeit eindeutig machen, Grundform des Verbs in Klammern, bei Vergangenheit ein Signalwort (hier, …). Kein Satz, in dem auch ein anderes Wort oder eine andere Zeit passt.
- Auswahlantworten nie nur durch einen Akzent unterscheiden, außer die Aufgabe fragt genau danach.
- Lücke mit jeder Antwort laut lesen: Kein Wort doppelt (falsch: „nous ___“ mit Option „nous nous préparons“ – entweder steht das Subjekt im Satz oder in der Option) und Elision vor der Lücke beachten (qu'il ___, nicht „que ___“ mit Option „il aille“).
- Sortieraufgaben: Wörter EINES französischen Satzes mit nur einer möglichen Reihenfolge.`;
