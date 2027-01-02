/** Google Search Console: nur lesend, mit einem Dienstkonto (Secret SEARCH_CONSOLE_SCHLUESSEL, die JSON-Datei von Google). */
const API = 'https://www.googleapis.com/webmasters/v3';
const RECHT = 'https://www.googleapis.com/auth/webmasters.readonly';

export interface Zeile { name: string; klicks: number; gezeigt: number; position?: number }
type Roh = { keys?: string[]; clicks?: number; impressions?: number; position?: number };
type Holen = typeof fetch;

export const tag = (d: Date) => d.toISOString().slice(0, 10);
/** Google liefert endgueltige Zahlen erst nach etwa drei Tagen. */
export function zeitraeume(heute: Date) {
  const vor = (n: number) => tag(new Date(heute.getTime() - n * 86_400_000));
  return { jetzt: { von: vor(30), bis: vor(3) }, davor: { von: vor(58), bis: vor(31) } };
}
export const alsZeilen = (rows: Roh[] | undefined): Zeile[] => (rows ?? []).map((r) => ({
  name: r.keys?.join(' | ') ?? 'gesamt', klicks: r.clicks ?? 0, gezeigt: r.impressions ?? 0,
  ...(typeof r.position === 'number' ? { position: Math.round(r.position * 10) / 10 } : {}),
}));
/** Domain-Property zuerst: Sie enthaelt auch www und http. */
export function waehleProperty(seiten: { siteUrl: string; permissionLevel?: string }[]): string | null {
  const ok = seiten.filter((s) => s.permissionLevel !== 'siteUnverifiedUser').map((s) => s.siteUrl);
  return ok.find((s) => s === 'sc-domain:lernzeit.app') ?? ok.find((s) => s === 'https://lernzeit.app/') ?? null;
}
export const adressen = (sitemap: string) => [...sitemap.matchAll(/<loc>\s*(https:\/\/lernzeit\.app\/[^<\s]*)\s*<\/loc>/g)].map((m) => m[1]);

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** Beim Einfuegen ins Dashboard werden aus den \\n im Schluessel manchmal echte Zeilenumbrueche; dann ist es kein gueltiges JSON mehr, die Felder sind aber lesbar. */
export function leseSchluessel(text: string): { client_email: string; private_key: string } {
  const feld = (name: string) => text.match(new RegExp(`${name}\\\\?["']?\\s*:\\s*\\\\?["']([^"']+?)\\\\?["']`))?.[1] ?? '';
  let k: { client_email?: string; private_key?: string } | null = null;
  try { k = JSON.parse(text.trim()); } catch { /* unten feldweise */ }
  const client_email = k?.client_email || feld('client_email');
  const private_key = k?.private_key || feld('private_key');
  if (!client_email) throw new Error('schluessel_ohne_adresse');
  if (!private_key.includes('PRIVATE KEY')) throw new Error('schluessel_ohne_schluessel');
  return { client_email, private_key };
}

/** Verschwindet beim Einfuegen nur der Backslash, bleibt vor jeder 64er-Zeile ein „n“ stehen; das wird hier entfernt. */
export function alsDer(pem: string): Uint8Array {
  let text = pem.replace(/^[\s\S]*?BEGIN[^-]*-----/, '').replace(/-----END[\s\S]*$/, '').replace(/\\+[nr]|\s/g, '');
  if (text.startsWith('nMII')) text = text.replace(/n(.{1,64})/g, '$1').replace(/n$/, '');
  if (text.length < 1500) throw new Error('schluessel_unvollstaendig');
  try { return Uint8Array.from(atob(text), (c) => c.charCodeAt(0)); } catch { throw new Error('schluessel_zeichen'); }
}

export async function zugang(schluessel: string, jetzt: Date, holen: Holen = fetch): Promise<string> {
  const k = leseSchluessel(schluessel);
  const key = await crypto.subtle.importKey('pkcs8', alsDer(k.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
    .catch(() => { throw new Error('schluessel_aufbau'); });
  const teil = (x: unknown) => b64url(new TextEncoder().encode(JSON.stringify(x)));
  const iat = Math.floor(jetzt.getTime() / 1000);
  const kopf = `${teil({ alg: 'RS256', typ: 'JWT' })}.${teil({ iss: k.client_email, scope: RECHT, aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 })}`;
  const sig = b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(kopf))));
  const r = await holen('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${kopf}.${sig}` }),
  });
  if (!r.ok) throw new Error(`anmeldung_${r.status}`);
  return (await r.json()).access_token;
}

export async function holeSuchzahlen(token: string, heute: Date, sitemap: string, holen: Holen = fetch) {
  const ruf = async (url: string, body?: unknown) => {
    const r = await holen(url, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!r.ok) throw new Error(`google_${r.status}`);
    return await r.json();
  };
  const property = waehleProperty((await ruf(`${API}/sites`)).siteEntry ?? []);
  if (!property) throw new Error('keine_freigabe');
  const { jetzt, davor } = zeitraeume(heute);
  const frage = async (z: { von: string; bis: string }, dimensions: string[], rowLimit: number, scope = 'overall') =>
    alsZeilen((await ruf(`${API}/sites/${encodeURIComponent(property)}/searchAnalytics/query`, { startDate: z.von, endDate: z.bis, dimensions, rowLimit, scope })).rows);
  const [gesamt, gesamtDavor, begriffe, seiten, geraete, ki, kiDavor, kiSeiten] = await Promise.all([
    frage(jetzt, [], 1), frage(davor, [], 1), frage(jetzt, ['query'], 100), frage(jetzt, ['page'], 50), frage(jetzt, ['device'], 5),
    frage(jetzt, [], 1, 'generativeAi'), frage(davor, [], 1, 'generativeAi'), frage(jetzt, ['page'], 30, 'generativeAi'),
  ]);
  // Welche Seiten kennt Google? Einzelne Ausfaelle sind kein Grund, alles zu verwerfen.
  const index: { seite: string; stand: string }[] = [];
  for (const seite of adressen(sitemap).slice(0, 40)) {
    try {
      const r = await ruf('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: seite, siteUrl: property, languageCode: 'de-DE' });
      index.push({ seite, stand: r.inspectionResult?.indexStatusResult?.coverageState ?? 'unbekannt' });
    } catch { index.push({ seite, stand: 'nicht abrufbar' }); }
  }
  return { von: jetzt.von, bis: jetzt.bis, daten: {
    gesamt: { jetzt: gesamt[0] ?? null, davor: gesamtDavor[0] ?? null }, begriffe, seiten, geraete,
    ki_antworten: { jetzt: ki[0] ?? null, davor: kiDavor[0] ?? null, seiten: kiSeiten }, index,
  } };
}
