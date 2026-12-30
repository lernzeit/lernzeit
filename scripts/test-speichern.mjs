/**
 * Netzfehler dürfen nichts überschreiben und nichts verlieren (30.12.2026):
 *
 *   npm run build && npm run test:speichern
 *
 * Bis dahin zeigte „Regeln“ nach einem Ladefehler die Vorgaben, und der nächste Tipp schrieb sie über alle Regeln
 * des Kindes; eine Änderung kurz vor dem Verlassen der Seite wurde verworfen; eine Lernrunde ging verloren, wenn die
 * Verbindung am Rundenende kurz weg war.
 *
 * Beispieldaten aus scripts/lib/supabase-attrappe.mjs, kein Zugriff auf die Datenbank.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { ELTERN, KIND, RUNDE, beantworte, beispieldaten } from './lib/supabase-attrappe.mjs';

const ADRESSE = 'https://lernzeit.app';
const LOKAL = 'http://127.0.0.1:4179';
const vorschau = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4179', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info !== '' ? ` — ${info}` : ''}`); if (!ok) fehler++; };

/** Angemeldete Seite; `vorher(anfrage, pfad, route)` darf Supabase-Aufrufe selbst beantworten (dann true). */
async function seite(ich, rolle, vorher) {
  const d = beispieldaten();
  d.ich = ich;
  d.nutzer = { id: ich, aud: 'authenticated', role: 'authenticated', email: 'probe@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: { role: rolle }, created_at: '2026-09-01T10:00:00Z' };
  const sitzung = { access_token: 'probe', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: 'probe', user: d.nutzer };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctx.addInitScript(([s, id]) => {
    localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    localStorage.setItem(`lernzeit_onboarding_${id}`, 'true');
    localStorage.setItem(`lernzeit_role_confirmed_${id}`, 'true');
    localStorage.setItem(`premiumReferralIntroShown:${id}`, '1');
    localStorage.setItem('referralBannerDismissed', '1');
  }, [sitzung, ich]);
  await ctx.route(`${ADRESSE}/**`, async (r) => {
    const u = new URL(r.request().url());
    const a = await fetch(`${LOKAL}${u.pathname}${u.search}`);
    return r.fulfill({ status: a.status, contentType: a.headers.get('content-type') ?? undefined, body: Buffer.from(await a.arrayBuffer()) });
  });
  await ctx.route(/supabase\.co/, async (r) => ((await vorher(r.request(), new URL(r.request().url()), r)) ? undefined : beantworte(r, d)));
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${ADRESSE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  return page;
}
const ausfall = (r) => r.fulfill({ status: 503, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"Probe"}' });

async function regeln() {
  let netz = true;
  const geschrieben = [];
  const page = await seite(ELTERN, 'parent', async (q, u, r) => {
    if (!u.pathname.endsWith('/rest/v1/child_settings')) return false;
    if (q.method() !== 'GET') { if (q.method() !== 'OPTIONS') geschrieben.push([q.method(), JSON.parse(q.postData())]); return false; }
    if (netz) return false;
    await ausfall(r);
    return true;
  });
  await page.getByRole('tab', { name: 'Kinder' }).click();
  await page.getByText('Mia', { exact: true }).first().click();
  const mehr = page.getByRole('button', { name: 'Werktags: mehr' });

  netz = false;
  await page.getByRole('tab', { name: 'Regeln' }).click();
  await page.waitForTimeout(1200);
  pruefe('Regeln: nach einem Ladefehler nichts zum Ändern', (await mehr.count()) === 0);
  netz = true;
  await page.getByRole('button', { name: 'Noch einmal laden' }).click().catch(() => {});
  await mehr.waitFor();

  await mehr.click(); await mehr.click();
  await page.waitForTimeout(1300);
  const [art, werte = {}] = geschrieben[0] ?? [];
  const spalten = Object.keys(werte).filter((k) => k !== 'updated_at');
  pruefe('Regeln: zwei Tipps, einmal gespeichert, nur der geänderte Wert',
    geschrieben.length === 1 && art === 'PATCH' && spalten.join() === 'weekday_max_minutes' && werte.weekday_max_minutes === 40,
    `${geschrieben.length} × ${art}, ${spalten.length} Spalten, ${werte.weekday_max_minutes}`);

  await mehr.click();
  await page.getByRole('tab', { name: 'Übersicht' }).click();
  await page.waitForTimeout(500);
  pruefe('Regeln: Änderung bleibt, auch wenn man die Seite sofort verlässt', geschrieben[1]?.[1].weekday_max_minutes === 45, geschrieben[1]?.[1].weekday_max_minutes ?? 'nicht gespeichert');
  await page.context().close();
}

/** `verloren` = 'anfrage' (kommt nicht an) oder 'antwort' (gespeichert, aber die Antwort geht verloren) */
async function runde(verloren) {
  const versuche = [];
  let gespeichert = null;
  const page = await seite(KIND, 'child', async (q, u, r) => {
    if (!u.pathname.endsWith('/rest/v1/game_sessions')) return false;
    if (q.method() === 'POST') {
      const zeile = JSON.parse(q.postData());
      versuche.push(zeile);
      if (versuche.length > 1) return false;
      if (verloren === 'antwort') gespeichert = zeile;
      await r.abort('connectionreset');
      return true;
    }
    if (gespeichert && u.searchParams.get('id') === `eq.${gespeichert.id}`) {
      await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ id: gespeichert.id }]) });
      return true;
    }
    return false;
  });
  await page.getByRole('button', { name: 'Lernen starten' }).click();
  await page.getByText('Mathe', { exact: true }).first().click();
  for (let i = 0; i < RUNDE.length; i++) {
    const text = (await page.locator('h1.frage-text').innerText({ timeout: 15000 })).trim();
    await page.waitForTimeout(3100); // sonst legt sich „Blitzschnell!“ über die Knöpfe
    await page.getByRole('button', { name: RUNDE.find((f) => f.text === text).richtig, exact: true }).first().click();
    await page.getByRole('button', { name: 'Prüfen', exact: true }).click();
    await page.getByRole('button', { name: /Weiter|Fertig/ }).last().click();
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(4000);
  const tinte = await page.getByText('+10 Tinte').count();
  if (verloren === 'anfrage') {
    pruefe('Runde: Verbindung kurz weg, dann doch gespeichert', versuche.length === 2 && versuche[1].id === versuche[0].id && versuche[1].time_earned === 150,
      `${versuche.length} Versuche, ${versuche[1]?.time_earned ?? 0} s`);
  } else {
    pruefe('Runde: nur die Antwort fehlte, nicht doppelt gespeichert', versuche.length === 1, `${versuche.length} Versuche`);
  }
  pruefe('Runde: danach Tinte wie immer', tinte === 1);
  await page.context().close();
}

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  const laeufe = await Promise.allSettled([regeln(), runde('anfrage'), runde('antwort')]);
  for (const l of laeufe) if (l.status === 'rejected') pruefe('Ablauf', false, String(l.reason).split('\n')[0]);
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlle Prüfungen bestanden.');
  process.exitCode = fehler ? 1 : 0;
} finally {
  await browser.close();
  vorschau.kill();
}
