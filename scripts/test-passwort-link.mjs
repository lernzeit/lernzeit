/**
 * Link aus „Passwort vergessen?“ führt immer zum Formular für das neue Passwort (26.12.2026):
 *
 *   npm run build && npm run test:passwort-link
 *
 * In der App angefordert, landete der Link auf der Startseite (capacitor://localhost steht nicht
 * auf Supabases Liste): angemeldet, aber ohne Formular. Kein Zugriff auf die Datenbank,
 * alle Supabase-Aufrufe beantwortet scripts/lib/supabase-attrappe.mjs.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { ELTERN, beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

const ADRESSE = 'https://lernzeit.app';
const LOKAL = 'http://127.0.0.1:4176';
const vorschau = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4176', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` — ${info}` : ''}`); if (!ok) fehler++; };
const TOKENS = 'access_token=probe&expires_in=3600&refresh_token=probe&token_type=bearer';

async function lauf(name, start, pruefung, { langsam = 0 } = {}) {
  const d = beispieldaten();
  d.ich = ELTERN;
  d.nutzer = { id: ELTERN, aud: 'authenticated', role: 'authenticated', email: 'anna@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: { role: 'parent' }, created_at: '2026-09-01T10:00:00Z' };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', serviceWorkers: 'block' });
  const gesendet = [];
  await ctx.route(`${ADRESSE}/**`, async (r) => {
    const u = new URL(r.request().url());
    if (langsam && /ResetPassword/.test(u.pathname)) await new Promise((w) => setTimeout(w, langsam));
    const a = await fetch(`${LOKAL}${u.pathname}${u.search}`);
    return r.fulfill({ status: a.status, contentType: a.headers.get('content-type') ?? undefined, body: Buffer.from(await a.arrayBuffer()) });
  });
  await ctx.route(/supabase\.co/, async (r) => {
    const q = r.request();
    if (new URL(q.url()).pathname === '/auth/v1/user' && q.method() === 'PUT') {
      gesendet.push(JSON.parse(q.postData() || '{}'));
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(d.nutzer) });
    }
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  try {
    await page.goto(`${ADRESSE}${start}`, { waitUntil: 'load' });
    await pruefung(page, gesendet, name);
  } catch (e) {
    pruefe(name, false, `${new URL(page.url()).pathname}: ${String(e.message).split('\n')[0]}`);
  }
  await ctx.close();
}

const formular = async (page, gesendet, name) => {
  await page.locator('#new-password').waitFor({ timeout: 8000 });
  pruefe(`${name}: Formular da, Zugangsdaten nicht in der Adresse`, !page.url().includes('access_token'), page.url());
  await page.reload({ waitUntil: 'load' });
  await page.locator('#new-password').waitFor({ timeout: 8000 });
  pruefe(`${name}: Formular auch nach Neuladen`, true);
  await page.locator('#new-password').fill('probe-passwort-1');
  await page.locator('#confirm-password').fill('probe-passwort-1');
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  await page.getByRole('heading', { name: 'Passwort geändert!' }).waitFor({ timeout: 5000 });
  pruefe(`${name}: neues Passwort gespeichert`, gesendet.length === 1 && gesendet[0].password === 'probe-passwort-1');
};
const keinFormular = async (page, _g, name) => {
  await page.waitForTimeout(3000);
  pruefe(name, (await page.locator('#new-password').count()) === 0 && !page.url().includes('/reset-password'), page.url());
};
const ungueltig = async (page, _g, name) => {
  await page.getByText('Ungültiger Link').waitFor({ timeout: 8000 });
  pruefe(name, (await page.locator('#new-password').count()) === 0);
};

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/start`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  await Promise.all([
    lauf('Link auf die Startseite (alte App-Fassungen)', `/#${TOKENS}&type=recovery`, formular),
    lauf('Link auf /reset-password', `/reset-password#${TOKENS}&type=recovery`, formular),
    lauf('Link auf /reset-password, langsames Netz', `/reset-password#${TOKENS}&type=recovery`, formular, { langsam: 2500 }),
    lauf('E-Mail-Bestätigung führt nicht zum Passwort', `/#${TOKENS}&type=signup`, keinFormular),
    lauf('Abgelaufener Link: Hinweis', '/reset-password#error=access_denied&error_code=otp_expired', ungueltig),
    lauf('Ohne Link: kein Formular', '/reset-password', ungueltig),
  ]);
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlle Prüfungen bestanden.');
  process.exitCode = fehler ? 1 : 0;
} finally {
  await browser.close();
  vorschau.kill();
}
