/**
 * Letzter Ausweg für die KI: Privatemode (Edgeless Systems, Deutschland), wenn
 * weder Gemini noch OpenRouter antworten. Nur `_shared/ai-client.ts` ruft diese
 * Funktion auf (Service-Rolle), im OpenAI-Format hin und zurück.
 *
 * Eigene Funktion, weil das SDK 29 MB WebAssembly lädt (~130 MB Speicher): Es
 * prüft damit den Server von Privatemode und verschlüsselt Anfrage und Antwort.
 * Es werden keine Inhalte protokolliert.
 */
import { PrivatemodeCore } from './vendor/privatemode-ai.js';
import { createWasmClient, initWasm } from './vendor/wasm.js';
import { ladeWasm, SDK_VERSION } from './sdk-paket.ts';

// Vergleich vom 26.12.2026 mit echten Aufgaben: DeepSeek 17 von 17 Lösungen richtig,
// GLM Flash mit einzelnen Rechenfehlern, gpt-oss-120b bei Sortieraufgaben 3 von 6 falsch.
const STANDARD_MODELL = 'deepseek-flash-latest';
/** Falls Privatemode das Modell (dort noch „Vorschau“) aus dem Angebot nimmt. */
const ERSATZ_MODELL = 'glm-5.3-flash';
const HOECHSTENS_MS = 60_000;

const json = (daten: unknown, status = 200) =>
  new Response(JSON.stringify(daten), { status, headers: { 'Content-Type': 'application/json' } });

const zeiten: Record<string, number | string> = {};
let wasmBereit: Promise<void> | null = null;

function wasmLaden(): Promise<void> {
  wasmBereit ??= (async () => {
    const start = Date.now();
    const { wasm, quelle } = await ladeWasm(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    zeiten.paket_ms = Date.now() - start;
    zeiten.paket_quelle = quelle;
    await initWasm(wasm);
    zeiten.wasm_ms = Date.now() - start - (zeiten.paket_ms as number);
  })();
  wasmBereit.catch(() => { wasmBereit = null; });
  return wasmBereit;
}

class Notweg extends PrivatemodeCore {
  // Das Original liest das WASM von der Festplatte, die es hier nicht gibt.
  override async loadWasm() {
    await wasmLaden();
    // deno-lint-ignore no-explicit-any
    const selbst = this as any;
    selbst.wasmClient ??= createWasmClient(false);
  }
}

let verbindung: Promise<Notweg> | null = null;

/** Einmal je Instanz: Server prüfen (Attestierung) und Schlüssel aushandeln. */
function verbinden(apiKey: string): Promise<Notweg> {
  verbindung ??= (async () => {
    const client = new Notweg({ apiKey, enableWasmLogging: false });
    await client.loadWasm();
    let t = Date.now();
    await client.verify();
    zeiten.pruefung_ms = Date.now() - t;
    t = Date.now();
    await client.refreshSecret();
    zeiten.schluessel_ms = Date.now() - t;
    return client;
  })();
  verbindung.catch(() => { verbindung = null; });
  return verbindung;
}

function fehlerAntwort(err: unknown): Response {
  const e = err as { name?: string; message?: string; status?: number };
  const status = typeof e?.status === 'number' && e.status >= 400 ? e.status : e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 504 : 502;
  console.error(`Notweg fehlgeschlagen (${status}): ${String(e?.message ?? err).slice(0, 300)}`);
  return json({ error: { message: String(e?.message ?? err).slice(0, 300), type: 'ki_notweg' } }, status);
}

Deno.serve(async (req) => {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  if (!serviceKey || token !== serviceKey) return json({ error: 'Nicht autorisiert' }, 401);

  const apiKey = Deno.env.get('PRIVATEMODE_API_KEY') ?? '';
  // deno-lint-ignore no-explicit-any
  const body: any = await req.json().catch(() => ({}));

  // Nur Betrieb: Läuft das SDK hier, und welche Modelle kennt der Schlüssel?
  // Ohne Schlüssel endet die Probe nach der Prüfung des Servers.
  if (body?.probe) {
    const start = Date.now();
    const stand = () => ({ sdk: SDK_VERSION, schluessel_hinterlegt: !!apiKey, ...zeiten, gesamt_ms: Date.now() - start, speicher_mb: Math.round(Deno.memoryUsage().rss / 1e6) });
    try {
      if (!apiKey) {
        const client = new Notweg({ apiKey: 'probe-ohne-schluessel', enableWasmLogging: false });
        await client.loadWasm();
        const t = Date.now();
        await client.verify();
        zeiten.pruefung_ms = Date.now() - t;
        return json({ ok: true, ...stand() });
      }
      const client = await verbinden(apiKey);
      const { body: modelle } = await client.listModels({});
      return json({ ok: true, ...stand(), modelle });
    } catch (err) {
      return json({ ok: false, fehler: String((err as Error)?.message ?? err).slice(0, 500), ...stand() });
    }
  }

  if (!apiKey) return json({ error: { message: 'PRIVATEMODE_API_KEY fehlt', type: 'ki_notweg' } }, 503);
  if (!Array.isArray(body?.messages) || body.messages.length === 0) return json({ error: { message: 'messages fehlt', type: 'ki_notweg' } }, 400);

  // `modell` nur zum Vergleichen von Hand; callAI schickt es nicht mit.
  const { modell, ...rest } = body;
  const anfrage = { ...rest, model: modell || Deno.env.get('PRIVATEMODE_MODELL') || STANDARD_MODELL };
  // Nur gpt-oss kennt die mittlere Denkstufe.
  if (anfrage.reasoning_effort === 'medium' && !anfrage.model.includes('gpt-oss')) anfrage.reasoning_effort = 'low';
  const signal = AbortSignal.timeout(HOECHSTENS_MS);

  try {
    const start = Date.now();
    const client = await verbinden(apiKey);

    const mitErsatz = async <T>(tu: () => Promise<T>): Promise<T> => {
      try {
        return await tu();
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if ((status !== 400 && status !== 404) || anfrage.model === ERSATZ_MODELL) throw err;
        console.warn(`Modell ${anfrage.model} abgelehnt (${status}), weiter mit ${ERSATZ_MODELL}`);
        anfrage.model = ERSATZ_MODELL;
        return await tu();
      }
    };

    if (!body.stream) {
      const { body: antwort } = await mitErsatz(() => client.chatCompletions(anfrage, { signal }));
      console.log(`🟣 Privatemode ${anfrage.model}: ${Date.now() - start} ms`);
      return json(antwort);
    }

    // Erst antworten, wenn der erste Teil da ist – vorher ist ein Fehler noch ein HTTP-Status.
    const { teile, erster } = await mitErsatz(async () => {
      const teile = client.streamChatCompletions(anfrage, { signal })[Symbol.asyncIterator]();
      return { teile, erster: await teile.next() };
    });
    let naechster = erster;
    const enc = new TextEncoder();
    return new Response(new ReadableStream({
      async pull(c) {
        if (naechster.done) {
          c.enqueue(enc.encode('data: [DONE]\n\n'));
          c.close();
          return;
        }
        c.enqueue(enc.encode(`data: ${JSON.stringify(naechster.value)}\n\n`));
        naechster = await teile.next();
      },
      async cancel() { await teile.return?.(undefined); },
    }), { headers: { 'Content-Type': 'text/event-stream' } });
  } catch (err) {
    return fehlerAntwort(err);
  }
});
