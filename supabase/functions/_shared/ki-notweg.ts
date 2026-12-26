/**
 * Regeln für den letzten Ausweg der KI (Funktion `ki-notweg`, Privatemode).
 * Er greift erst, wenn Gemini UND OpenRouter nicht antworten, und nur dort, wo
 * jemand auf die Antwort wartet. Hintergrundjobs holen den Lauf später nach.
 */

/** Anwendungen, bei denen ein Kind oder Elternteil wartet. */
const WARTENDE = new Set([
  'question_generator_live',
  'validate_answer',
  'validate_question',
  'ai_explain',
  'ai_tutor',
  'learning_plan',
  'lernplan_fach',
]);

/**
 * Bis hierhin dürfen Gemini und OpenRouter zusammen brauchen, bevor der Notweg
 * übernimmt. Die App bricht eine Frage nach 30 Sekunden ab; ohne diese Grenze
 * wären bei drei Zeitüberschreitungen schon 36 Sekunden vergangen.
 */
export const NOTWEG_NACH_MS = 18_000;
/** Kürzere Versuche lohnen nicht mehr. */
const MINDEST_VERSUCH_MS = 2_000;

export function notwegErlaubt(useCase: string | undefined, messages: Array<Record<string, unknown>>, schluessel: string | undefined): boolean {
  if (!schluessel || !useCase || !WARTENDE.has(useCase)) return false;
  // Das Modell liest keine Bilder.
  return !messages.some((m) => Array.isArray(m.content) && (m.content as Array<{ type?: string }>).some((t) => t?.type === 'image_url'));
}

/** Zeit für den nächsten Versuch bei Gemini/OpenRouter; null = jetzt der Notweg. */
export function versuchZeit(vergangenMs: number, normalMs: number): number | null {
  const rest = NOTWEG_NACH_MS - vergangenMs;
  return rest < MINDEST_VERSUCH_MS ? null : Math.min(normalMs, rest);
}

export interface NotwegAnfrage {
  messages: Array<Record<string, unknown>>;
  temperature?: number;
  tools?: unknown[];
  tool_choice?: unknown;
  stream?: boolean;
}

/** Anfrage im OpenAI-Format; das Modell setzt die Funktion `ki-notweg` ein. */
export function notwegAnfrage(o: NotwegAnfrage, denkstufe: string | null, maxTokens: number | null): Record<string, unknown> {
  return {
    messages: o.messages,
    ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
    ...(o.tools ? { tools: o.tools } : {}),
    ...(o.tool_choice ? { tool_choice: o.tool_choice } : {}),
    ...(o.stream ? { stream: true, stream_options: { include_usage: true } } : {}),
    ...(maxTokens ? { max_tokens: maxTokens } : {}),
    // „minimal“ kennt dort kein Modell; „medium“ passt `ki-notweg` an das Modell an
    reasoning_effort: denkstufe === 'medium' || denkstufe === 'high' ? denkstufe : 'low',
  };
}
