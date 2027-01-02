/**
 * „Bist du ein Elternteil?“ auf dem Kind-Start (02.01.2027):
 *
 *   npm run build && npm run test:elternteil-frage
 *
 * Karte nur, wenn der Server es sagt; Ja macht ein Elternkonto und zeigt dort einmal den Hinweis zur Nachfrage, erst danach das
 * Metadatum; Nein blendet dauerhaft aus. Wer wechseln darf, prueft scripts/test-rolle-zu-eltern.sh. Kein Zugriff auf die Datenbank.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { KIND, beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

const LOKAL = 'http://127.0.0.1:4185';
const vorschau = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4185', '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` — ${info}` : ''}`); if (!ok) fehler++; };
const bild = async (page, name) => { if (process.env.BILDER) await page.screenshot({ path: `${process.env.BILDER}/${name}.png` }); };

/** `antwort` = was rolle_frage_zeigen sagt (true, false, 'fehler'), `wechsel` = Antworten von rolle_zu_eltern der Reihe nach */
async function oeffne({ antwort = true, wechsel = [true], verbunden = false } = {}) {
  const d = beispieldaten(); d.ich = KIND; d.game_sessions = []; d.learning_plans = [];
  if (!verbunden) d.parent_child_relationships = [];
  const meta = { role: 'child', grade: 3 };
  d.nutzer = { id: KIND, aud: 'authenticated', role: 'authenticated', email: 'probe@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: meta, created_at: '2026-09-01T10:00:00Z' };
  const sitzung = () => ({ access_token: 'probe', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: 'probe', user: d.nutzer });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctx.addInitScript(([s, id]) => {
    if (!localStorage.getItem('sb-fsmgynpdfxkaiiuguqyr-auth-token')) localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    for (const k of [`lernzeit_onboarding_${id}`, `lernzeit_role_confirmed_${id}`]) localStorage.setItem(k, 'true');
    localStorage.setItem(`premiumReferralIntroShown:${id}`, '1');
  }, [sitzung(), KIND]);
  const protokoll = { meta: [], rpc: [] };
  await ctx.route(/supabase\.co/, (r) => {
    const q = r.request(); const pfad = new URL(q.url()).pathname;
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(body) });
    if (q.method() === 'OPTIONS') return json({});
    if (pfad === '/auth/v1/token') return json(sitzung());
    if (pfad === '/auth/v1/user' && q.method() === 'PUT') { const n = JSON.parse(q.postData()).data; protokoll.meta.push(n); Object.assign(meta, n); return json(d.nutzer); }
    if (pfad.endsWith('/rpc/rolle_frage_zeigen')) { protokoll.rpc.push('frage'); return antwort === 'fehler' ? r.abort() : json(antwort); }
    if (pfad.endsWith('/rpc/rolle_zu_eltern')) {
      protokoll.rpc.push('wechsel'); const a = wechsel.shift(); if (a === 'fehler') return r.abort();
      if (a) { Object.assign(d.profiles.find((p) => p.id === KIND), { role: 'parent', grade: null }); meta.role = 'parent'; }
      return json(a);
    }
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${LOKAL}/`, { waitUntil: 'networkidle' });
  return { page, ctx, protokoll, karte: page.getByRole('heading', { name: 'Bist du ein Elternteil?' }) };
}
const start = (page) => page.getByRole('button', { name: 'Lernen starten' }).waitFor({ timeout: 15000 });

async function ja() {
  const { page, ctx, protokoll, karte } = await oeffne({ wechsel: ['fehler', true] });
  await karte.waitFor({ timeout: 15000 }); await bild(page, 'karte');
  const knopf = page.getByRole('button', { name: 'Ja, Elternkonto daraus machen' });
  await knopf.click(); await page.getByText('Das hat nicht geklappt.').first().waitFor({ timeout: 5000 });
  pruefe('Ja, Netzfehler: Karte bleibt, erneut möglich', await karte.count() === 1 && await knopf.isEnabled());
  await knopf.click();
  await page.getByText('Das ist jetzt ein Elternkonto.').waitFor({ timeout: 15000 }); await page.getByText('Wo lernt dein Kind?').waitFor({ timeout: 15000 });
  pruefe('Ja: Eltern-Dashboard mit Hinweis, noch ohne Metadatum', await page.getByTestId('nachfrage-hinweis').count() === 1 && !protokoll.meta.some((m) => m.nachfrage_hinweis));
  await bild(page, 'eltern-hinweis');
  await page.reload({ waitUntil: 'networkidle' }); await page.getByText('Das ist jetzt ein Elternkonto.').waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Verstanden' }).click(); await page.waitForTimeout(500);
  pruefe('Verstanden: Metadatum gesetzt, Hinweis weg', protokoll.meta.some((m) => m.nachfrage_hinweis) && await page.getByTestId('nachfrage-hinweis').count() === 0);
  await page.reload({ waitUntil: 'networkidle' }); await page.getByText('Wo lernt dein Kind?').waitFor({ timeout: 15000 });
  pruefe('Hinweis nur einmal', await page.getByText('Das ist jetzt ein Elternkonto.').count() === 0);
  await ctx.close();
}
async function nein() {
  const { page, ctx, protokoll, karte } = await oeffne();
  await karte.waitFor({ timeout: 15000 }); await page.getByRole('button', { name: 'Nein, ich lerne hier' }).click(); await page.waitForTimeout(400);
  pruefe('Nein: Karte weg, am Konto gemerkt', await karte.count() === 0 && protokoll.meta[0]?.rolle_bestaetigt === 'child' && !protokoll.rpc.includes('wechsel'));
  await page.reload({ waitUntil: 'networkidle' }); await start(page);
  pruefe('Nein: bleibt weg', await karte.count() === 0);
  await ctx.close();
}
async function ohneKarte(name, lage) {
  const { page, ctx, karte } = await oeffne(lage); await start(page); await page.waitForTimeout(400);
  pruefe(`Keine Karte: ${name}`, await karte.count() === 0); await ctx.close();
}
async function abgelehnt() {
  const { page, ctx, karte } = await oeffne({ wechsel: [false] });
  await karte.waitFor({ timeout: 15000 }); await page.getByRole('button', { name: 'Ja, Elternkonto daraus machen' }).click();
  await page.getByText('bleibt ein Kinderkonto').first().waitFor({ timeout: 5000 });
  pruefe('Server lehnt ab: bleibt Kinderkonto', await karte.count() === 0 && await page.getByRole('button', { name: 'Lernen starten' }).count() === 1); await ctx.close();
}

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/start`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  await Promise.all([ja(), nein(), abgelehnt()]);
  await Promise.all([ohneKarte('Server sagt nein', { antwort: false }), ohneKarte('Netzfehler', { antwort: 'fehler' }), ohneKarte('verbunden', { verbunden: true })]);
} finally {
  await browser.close();
  try { process.kill(-vorschau.pid); } catch { /* schon beendet */ }
}
if (fehler) { console.log(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlle Pruefungen bestanden.');
