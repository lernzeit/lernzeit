#!/usr/bin/env node
/**
 * Prüft, ob ein Webserver LernZeit richtig ausliefert. Nur lesende Aufrufe.
 *   npm run test:hosting -- https://lernzeit.app
 *   npm run test:hosting -- http://localhost:8099 --ohne-https
 * Ablauf des Umzugs: docs/lovable-umzug.md
 */
import { readFileSync } from 'node:fs';

const [basis = '', ...rest] = process.argv.slice(2);
if (!/^https?:\/\//.test(basis)) { console.error('Adresse fehlt, z. B. https://lernzeit.app'); process.exit(2); }
const B = basis.replace(/\/$/, '');
const ohneHttps = rest.includes('--ohne-https');
let fehler = 0;
const pruefe = (ok, text, info = '') => { if (!ok) fehler++; console.log(`${ok ? '✓' : '✗'} ${text}${ok || !info ? '' : ` → ${info}`}`); };
const hole = async (pfad) => {
  const r = await fetch(encodeURI(B + pfad), { redirect: 'manual' });
  return { status: r.status, typ: r.headers.get('content-type') ?? '', cache: r.headers.get('cache-control') ?? '', kopf: r.headers, text: await r.text() };
};

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const appRouten = [...app.matchAll(/path="([^":*]+)"/g)].map((m) => m[1]);
const sitemap = await hole('/sitemap.xml');
const ausSitemap = [...sitemap.text.matchAll(/<loc>https:\/\/lernzeit\.app([^<]*)<\/loc>/g)].map((m) => m[1] || '/');
pruefe(ausSitemap.length > 10, `Sitemap mit ${ausSitemap.length} Seiten`);

for (const pfad of new Set([...appRouten, ...ausSitemap])) {
  const r = await hole(pfad);
  pruefe(r.status === 200 && r.typ.includes('text/html') && r.text.includes('id="root"'), `${pfad}`, `${r.status} ${r.typ}`);
  if (ausSitemap.includes(pfad) && pfad !== '/') {
    pruefe(r.text.includes(`https://lernzeit.app${pfad}"`), `${pfad}: eigenes vorgerendertes HTML`, 'Canonical fehlt');
    pruefe((await hole(`${pfad}/`)).status === 200, `${pfad}/ ohne Weiterleitung`);
  }
}
const start = await hole('/start?utm_source=test');
pruefe(start.status === 200, '/start mit Parametern', String(start.status));
const wurzel = await hole('/');
pruefe(/no-cache|max-age=0/.test(wurzel.cache), 'HTML wird nicht zwischengespeichert', wurzel.cache || 'kein Cache-Control');

for (const pfad of ['/gibt-es-nicht', '/ratgeber/gibt-es-nicht', '/assets/gibt-es-nicht.js', '/assets', '/.htaccess', '/.env']) {
  const r = await hole(pfad);
  const erlaubt = pfad.startsWith('/.') ? [403, 404] : [404];
  pruefe(erlaubt.includes(r.status), `${pfad} antwortet mit ${erlaubt.join(' oder ')}`, String(r.status));
  pruefe(!/immutable/.test(r.cache), `${pfad}: 404 bleibt nicht im Zwischenspeicher`, r.cache);
}

for (const pfad of ['/.well-known/apple-app-site-association', '/.well-known/assetlinks.json']) {
  const r = await hole(pfad);
  let gleich = false;
  try { gleich = JSON.stringify(JSON.parse(r.text)) === JSON.stringify(JSON.parse(readFileSync(new URL(`../public${pfad}`, import.meta.url), 'utf8'))); } catch { /* kein JSON */ }
  pruefe(r.status === 200 && r.typ.startsWith('application/json') && gleich, pfad, `${r.status} ${r.typ} Inhalt ${gleich ? 'gleich' : 'anders'}`);
}
const google = await hole('/google-rueckkehr.html');
pruefe(google.status === 200 && google.text.includes('lz_google_state'), '/google-rueckkehr.html', String(google.status));
for (const [pfad, typ] of [['/sw.js', 'javascript'], ['/manifest.webmanifest', 'manifest+json'], ['/robots.txt', 'text/plain'], ['/llms.txt', 'text/plain'], ['/og-image.png', 'image/png']]) {
  const r = await hole(pfad);
  pruefe(r.status === 200 && r.typ.includes(typ), pfad, `${r.status} ${r.typ}`);
  if (typ === 'javascript' || typ === 'manifest+json') pruefe(/no-cache/.test(r.cache), `${pfad} wird nicht zwischengespeichert`, r.cache || 'kein Cache-Control');
}
const dateien = [...new Set([...wurzel.text.matchAll(/\/assets\/[\w.-]+\.(?:js|css)/g)].map((m) => m[0]))];
pruefe(dateien.length > 0, 'Startseite verweist auf /assets');
for (const d of dateien) {
  const r = await hole(d);
  pruefe(r.status === 200 && /javascript|css/.test(r.typ), d, `${r.status} ${r.typ}`);
  pruefe(/immutable/.test(r.cache), `${d}: lange zwischengespeichert`, r.cache || 'kein Cache-Control');
}
for (const k of ['strict-transport-security', 'x-content-type-options', 'referrer-policy', 'x-frame-options']) pruefe(wurzel.kopf.has(k), `Kopfzeile ${k}`);
if (!ohneHttps) {
  try {
    const r = await fetch(`${B.replace('https:', 'http:')}/start`, { redirect: 'manual' });
    pruefe([301, 302, 307, 308].includes(r.status) && (r.headers.get('location') ?? '').startsWith('https://'), 'http leitet auf https', String(r.status));
  } catch (e) { console.log(`– http → https nicht prüfbar von hier (${e.cause?.code ?? e.message})`); }
}
console.log(fehler ? `\n${fehler} Prüfungen fehlgeschlagen` : '\nAlles in Ordnung');
process.exit(fehler ? 1 : 0);
