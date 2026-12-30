/**
 * Tagesgrenzen fuer KI-Aufrufe je Konto (29.12.2026).
 *
 * Bis dahin hatte nur das Vorlesen eine Grenze. Ein einzelnes Konto – oder ein Skript mit dessen Anmeldung – konnte
 * Fragen, Erklaerungen, Tutor-Antworten und Lernplaene unbegrenzt abrufen und das KI-Guthaben leeren.
 *
 * Die Werte liegen weit ueber der echten Nutzung: Der hoechste Tageswert eines Kindes waren 215 Fragen.
 * Gezaehlt wird in `ki_nutzung_tag` ueber `ki_nutzung_zaehlen()` (nur Service-Rolle).
 */
export const KI_TAGESGRENZEN = {
  frage: 600,
  erklaerung: 300,
  tutor: 200,
  pruefung: 500,
  lernplan: 20,
} as const;

export type KiArt = keyof typeof KI_TAGESGRENZEN;

interface RpcClient {
  // deno-lint-ignore no-explicit-any
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string } | null }>;
}

/**
 * Zaehlt einen Aufruf und sagt, ob die Tagesgrenze ueberschritten ist.
 *
 * Laesst sich der Zaehler nicht lesen, geht es weiter: Eine Stoerung der Datenbank soll kein Kind aussperren.
 * `userId` null = Server selbst (Pruefzugang), ohne Grenze.
 */
export async function kiGrenzeErreicht(admin: RpcClient, userId: string | null, art: KiArt): Promise<boolean> {
  if (!userId) return false;
  try {
    const { data, error } = await admin.rpc('ki_nutzung_zaehlen', { p_user: userId, p_art: art });
    if (error) {
      console.warn(`[ki-grenze] ${art}: Zaehler nicht lesbar: ${error.message}`);
      return false;
    }
    const erreicht = Number(data) > KI_TAGESGRENZEN[art];
    if (erreicht) console.warn(`[ki-grenze] ${art}: Tagesgrenze ${KI_TAGESGRENZEN[art]} erreicht (${data})`);
    return erreicht;
  } catch (e) {
    console.warn(`[ki-grenze] ${art}:`, e instanceof Error ? e.message : e);
    return false;
  }
}

/** Satz fuer die App, wenn die Grenze erreicht ist. */
export const KI_GRENZE_TEXT = 'Für heute ist die Grenze erreicht. Morgen geht es weiter.';
