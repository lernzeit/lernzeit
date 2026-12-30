/**
 * Missbrauchsbremse fuer die code-lose Kinder-Registrierung.
 *
 * Kinder duerfen sich ohne E-Mail-Adresse und ohne Einladungscode anmelden.
 * Damit entfaellt jede Berechtigung, die `confirm-child-account` pruefen
 * koennte — und die Funktion legt Konten ueber die Admin-API an, umgeht also
 * auch die Ratenbegrenzung von Supabase Auth. Diese Bremse ist das, was
 * stattdessen verhindert, dass jemand mit dem oeffentlichen anon-Schluessel
 * beliebig viele Konten erzeugt.
 *
 * Bewusst als eigenes Modul: Die Grenzfaelle (Kontingent erreicht, Zaehler
 * nicht lesbar, keine Adresse ermittelbar) sind sicherheitsrelevant und
 * gehoeren getestet, nicht nur gelesen.
 */

/**
 * Hoechstzahl anonym angelegter Kinderkonten je Herkunft und Stunde.
 *
 * 10 ist grosszuegig genug fuer eine Familie hinter einem Anschluss oder eine
 * Schulklasse, die nacheinander Konten anlegt, und eng genug, dass die
 * massenhafte Anlage auffaellt, bevor sie etwas kostet.
 */
export const SIGNUP_LIMIT_PER_HOUR = 10;

/**
 * Adresse, unter der gezaehlt wird (29.12.2026).
 *
 * Cloudflare vor Supabase weist eine mitgeschickte `cf-connecting-ip` ab (403)
 * und ueberschreibt `x-real-ip` (beides am 30.12.2026 nachgeprueft). Der erste
 * Eintrag in `x-forwarded-for` dagegen stammt vom Aufrufer, wenn er den Kopf
 * mitschickt: Mit einer erfundenen Adresse je Aufruf war die Bremse wirkungslos.
 *
 * IPv6 zaehlt je /64: So viel hat ein einzelner Anschluss, sonst waere jede
 * seiner Adressen ein neues Kontingent.
 */
export function herkunft(req: Request): string {
  const cloudflare = req.headers.get("cf-connecting-ip")?.trim() ?? "";
  // 2a06:98c0:3600::103 steht dort bei Aufrufen aus einem Worker, das ist niemandes Adresse
  const ip = cloudflare && !cloudflare.startsWith("2a06:98c0:3600:")
    ? cloudflare
    : (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  if (!ip.includes(":") || ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);

  const [kopf, ende] = ip.toLowerCase().split("::");
  const links = kopf ? kopf.split(":") : [];
  const rechts = ende ? ende.split(":") : [];
  const nullen = ende === undefined ? 0 : Math.max(0, 8 - links.length - rechts.length);
  return [...links, ...Array(nullen).fill("0"), ...rechts].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/**
 * Pseudonymisiert die Herkunftsadresse.
 *
 * Gespeichert wird ausschliesslich ein HMAC, nie die Adresse selbst: Gezaehlt
 * werden muss, wiedererkannt nicht. Ein reiner SHA-256 waere hier zu wenig — der
 * IPv4-Raum ist klein genug, um ihn vollstaendig durchzurechnen. Der Schluessel
 * bleibt serverseitig.
 *
 * Laesst sich keine Adresse ermitteln, teilen sich alle solchen Aufrufe EINEN
 * Zaehler. Das ist Absicht: lieber ein gemeinsames Kontingent als gar keins.
 */
export async function originHash(req: Request): Promise<string> {
  const ip = herkunft(req);
  if (!ip) return "unbekannt";

  const secret =
    Deno.env.get("SIGNUP_RATELIMIT_SALT") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    "";
  if (!secret) return "unbekannt";

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(ip));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Prueft und vermerkt einen Registrierungsversuch.
 *
 * Gibt eine Antwort zurueck, wenn abgewiesen werden soll — sonst null.
 *
 * Verhalten im Fehlerfall ist bewusst durchlaessig: Laesst sich der Zaehler
 * nicht lesen, wird die Registrierung zugelassen. Eine Datenbankstoerung darf
 * kein Kind aussperren; die Bremse richtet sich gegen Massenanlage, nicht gegen
 * einzelne Nutzer.
 */
export async function enforceSignupLimit(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  req: Request,
  corsHeaders: Record<string, string>,
): Promise<Response | null> {
  try {
    const hash = await originHash(req);
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    // Erst eintragen, dann zaehlen: Andersherum sahen gleichzeitige Aufrufe alle
    // denselben alten Stand und kamen gemeinsam durch.
    const { data: eintrag, error: eintragFehler } = await supabaseAdmin
      .from("signup_attempts")
      .insert({ origin_hash: hash })
      .select("id")
      .single();
    if (eintragFehler) {
      console.warn("[confirm-child-account] Zaehler nicht beschreibbar:", eintragFehler.message);
      return null;
    }

    const { count, error } = await supabaseAdmin
      .from("signup_attempts")
      .select("id", { count: "exact", head: true })
      .eq("origin_hash", hash)
      .gte("created_at", since);

    if (error) {
      console.warn("[confirm-child-account] Zaehler nicht lesbar:", error.message);
      return null;
    }

    if ((count ?? 0) > SIGNUP_LIMIT_PER_HOUR) {
      console.warn(`[confirm-child-account] Kontingent erschoepft (${count})`);
      // Abgewiesene Versuche zaehlen nicht, sonst liefe die Stunde nie ab
      await supabaseAdmin.from("signup_attempts").delete().eq("id", eintrag.id);
      return new Response(
        JSON.stringify({
          error:
            "Es wurden gerade sehr viele Konten angelegt. Bitte versuche es in einer Stunde noch einmal.",
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Aufraeumen nebenher — die Tabelle ist ein Zaehlwerk, kein Archiv.
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const cleanup = supabaseAdmin
      .from("signup_attempts")
      .delete()
      .lt("created_at", cutoff);
    (globalThis as unknown as { EdgeRuntime?: { waitUntil: (p: PromiseLike<unknown>) => void } })
      .EdgeRuntime?.waitUntil(cleanup);

    return null;
  } catch (err) {
    console.warn("[confirm-child-account] Bremse uebersprungen:", err);
    return null;
  }
}
