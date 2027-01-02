/** Angaben für ein Kinderkonto ohne E-Mail: Prüfung wie in supabase/functions/_shared/kinderkonto.ts (Test: npm run test:reise). */
export interface Kindangaben {
  name: string;
  klasse: number | null;
  benutzername: string;
  passwort: string;
}

/** Erster Fehler in den Angaben oder null. */
export function kindangabenFehler(k: Kindangaben): string | null {
  if (!k.name.trim()) return 'Wie heißt dein Kind?';
  if (!k.klasse || k.klasse < 1 || k.klasse > 10) return 'In welche Klasse geht dein Kind?';
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(k.benutzername)) {
    return 'Der Benutzername braucht 3 bis 20 Zeichen: Buchstaben ohne Umlaute, Zahlen und _.';
  }
  if (k.passwort.length < 6 || new TextEncoder().encode(k.passwort).length > 72) return 'Das Passwort braucht 6 bis 72 Zeichen.';
  return null;
}

/** Kinderkonten haben keine echte E-Mail-Adresse, Supabase verlangt aber eine. */
export function neueKinderAdresse(benutzername: string): string {
  const zufall = Math.random().toString(36).substring(2, 6);
  return `${benutzername.toLowerCase()}_${zufall}@lernzeit.internal`;
}
