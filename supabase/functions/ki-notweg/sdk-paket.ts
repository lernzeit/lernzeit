/**
 * Holt das WASM des Privatemode-SDK aus dem npm-Paket (siehe vendor/LIESMICH.md).
 * Gespeichert wird das Paket selbst (6,5 MB statt 29 MB); die Prüfsumme gilt für
 * das ganze Paket, egal ob es aus dem Bucket oder von npm kommt.
 */
export const SDK_VERSION = '1.70.0';
const PAKET_SHA256 = '2eb8d65550070ced01e0e5cbe0f41753240a5410f0c16ed45c6e49e25e91e9d0';
const NPM_ADRESSE = `https://registry.npmjs.org/privatemode-ai/-/privatemode-ai-${SDK_VERSION}.tgz`;
const WASM_PFAD = 'package/dist/privatemode.wasm';
export const BUCKET = 'ki-notweg';
export const PAKET_DATEI = `privatemode-ai-${SDK_VERSION}.tgz`;

async function pruefsumme(daten: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', daten as BufferSource));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Datei aus einem tar-Archiv, ohne Kopie. null = nicht enthalten. */
export function dateiAusTar(tar: Uint8Array, pfad: string): Uint8Array | null {
  const text = (von: number, laenge: number) =>
    new TextDecoder().decode(tar.subarray(von, von + laenge)).split('\0')[0].trim();
  let pos = 0;
  while (pos + 512 <= tar.length) {
    const name = text(pos, 100);
    if (!name) return null;
    const vorsatz = text(pos + 345, 155);
    const groesse = parseInt(text(pos + 124, 12), 8) || 0;
    if ((vorsatz ? `${vorsatz}/${name}` : name) === pfad) return tar.subarray(pos + 512, pos + 512 + groesse);
    pos += 512 + Math.ceil(groesse / 512) * 512;
  }
  return null;
}

async function auspacken(tgz: Uint8Array): Promise<Uint8Array> {
  const strom = new Blob([tgz as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  const wasm = dateiAusTar(new Uint8Array(await new Response(strom).arrayBuffer()), WASM_PFAD);
  if (!wasm) throw new Error('WASM nicht im SDK-Paket gefunden');
  return wasm;
}

export async function ladeWasm(url: string, serviceKey: string): Promise<{ wasm: Uint8Array; quelle: 'bucket' | 'npm' }> {
  const ablage = `${url}/storage/v1/object/${BUCKET}/${PAKET_DATEI}`;
  const kopf = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey };

  const r = await fetch(ablage, { headers: kopf });
  if (r.ok) {
    const tgz = new Uint8Array(await r.arrayBuffer());
    if (await pruefsumme(tgz) === PAKET_SHA256) return { wasm: await auspacken(tgz), quelle: 'bucket' };
    console.error('SDK-Paket im Bucket hat eine falsche Prüfsumme, lade neu von npm');
  } else {
    await r.body?.cancel();
  }

  const n = await fetch(NPM_ADRESSE);
  if (!n.ok) throw new Error(`SDK-Paket nicht erreichbar (npm ${n.status})`);
  const tgz = new Uint8Array(await n.arrayBuffer());
  if (await pruefsumme(tgz) !== PAKET_SHA256) throw new Error('SDK-Paket von npm hat eine falsche Prüfsumme');
  const h = await fetch(ablage, {
    method: 'POST',
    headers: { ...kopf, 'Content-Type': 'application/gzip', 'x-upsert': 'true' },
    body: tgz as BodyInit,
  });
  if (!h.ok) console.warn(`SDK-Paket nicht im Bucket abgelegt (${h.status}): ${(await h.text()).slice(0, 200)}`);
  return { wasm: await auspacken(tgz), quelle: 'npm' };
}
