/**
 * Hinweis bei der Registrierung von Eltern (§ 7 Abs. 3 UWG).
 *
 * Eine Bitte um Rueckmeldung per E-Mail gilt als Werbung (BGH VI ZR 225/17). Ohne ausdrueckliche Einwilligung ist sie
 * nur erlaubt, wenn wir schon hier klar auf das Widerspruchsrecht hinweisen. Wer den Hinweis gesehen hat, bekommt das
 * Metadatum `nachfrage_hinweis`; nur diese Konten waehlt nachfrage_auswahl() aus. Wird der Text geaendert, NACHFRAGE_HINWEIS
 * erhoehen. Nur fuer Eltern, nie auf Kinderseiten.
 */
export const NACHFRAGE_HINWEIS = '2026-12-29';

export function NachfrageHinweis() {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground" data-testid="nachfrage-hinweis">
      Wir nutzen deine E-Mail-Adresse auch, um dich einmal zu fragen, wie LernZeit bei euch ankommt. Dem kannst du jederzeit
      widersprechen, zum Beispiel per Mail an info@lernzeit.app. Dafür entstehen nur die Übermittlungskosten nach den
      Basistarifen.
    </p>
  );
}
