/**
 * Nachrichten fuer den KI-Tutor (26.12.2026).
 *
 * Rollen und Anweisungen bestimmt nur der Server. Alles vom Geraet – Aufgabe, Antwort des Kindes und der bisherige
 * Verlauf samt angeblicher Tutor-Antworten – steht als gekennzeichneter Inhalt in EINER Nutzer-Nachricht. Frueher
 * wurden „assistant“-Nachrichten des Aufrufers als echte Tutor-Antworten weitergereicht.
 */
export interface TutorNachricht { role: 'system' | 'user'; content: string }

export interface TutorAufgabe { frage: string; richtig: string; antwort?: string }

const kuerzen = (s: unknown, n: number) => (typeof s === 'string' ? s.slice(0, n) : '');

export function tutorNachrichten(anweisung: string, aufgabe: TutorAufgabe, verlauf: unknown): TutorNachricht[] {
  const zeilen = (Array.isArray(verlauf) ? verlauf.slice(-20) : [])
    .map((m) => ({ vomTutor: m?.role === 'assistant', text: kuerzen(m?.content, 1000).trim() }))
    .filter((m) => m.text);
  // Die letzte Nachricht des Kindes ist die, auf die geantwortet wird
  let letzte = zeilen.length - 1;
  while (letzte >= 0 && zeilen[letzte].vomTutor) letzte--;
  const inhalt = {
    aufgabe: kuerzen(aufgabe.frage, 500),
    richtige_antwort: kuerzen(aufgabe.richtig, 500),
    ...(aufgabe.antwort ? { antwort_des_kindes: kuerzen(aufgabe.antwort, 500) } : {}),
    bisheriger_verlauf: zeilen.slice(0, Math.max(letzte, 0)).map((m) => ({ von: m.vomTutor ? 'tutor' : 'kind', text: m.text })),
    neue_nachricht_des_kindes: letzte >= 0 ? zeilen[letzte].text : '',
  };
  return [
    { role: 'system', content: anweisung },
    { role: 'user', content: JSON.stringify(inhalt) },
  ];
}
