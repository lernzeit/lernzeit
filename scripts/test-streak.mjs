/**
 * Lerntage in Folge in der App (02.01.2027):
 *
 *   npm run build && npm run test:streak
 *
 * 74 Lerntage in Folge, die App zeigte 19: Sie zaehlte die Tage in den letzten
 * 400 Runden. Seitdem zaehlt die Datenbank (Regel: scripts/test-lerntage.sh).
 * Hier: Kind und Eltern zeigen genau diese Zahl, auch mit 21 Runden am Tag, und
 * bei einem Netzfehler bleibt der gespeicherte Stand stehen, statt ueberschrieben
 * zu werden. Beispieldaten, kein Zugriff auf die Datenbank.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { ELTERN, KIND, beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

const LOKAL = 'http://127.0.0.1:4179';
const vorschau = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4179', '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` — ${info}` : ''}`); if (!ok) fehler++; };
const tag = (vor) => new Date(Date.now() - vor * 864e5).toISOString();

async function oeffne(ich, { netzfehler = false, bild } = {}) {
  const d = beispieldaten();
  const vorlage = d.game_sessions[0];
  d.game_sessions = Array.from({ length: 74 * 21 }, (_, i) => ({ ...vorlage, id: `s${i}`, session_date: tag(Math.floor(i / 21)), created_at: tag(Math.floor(i / 21)) }));
  d.user_streak_states = [{ user_id: KIND, streak_value: 21, status: 'active', last_activity_date: tag(0).slice(0, 10) }];
  d.ich = ich;
  const rolle = ich === KIND ? 'child' : 'parent';
  d.nutzer = { id: ich, aud: 'authenticated', role: 'authenticated', email: 'probe@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: { role: rolle }, created_at: '2026-09-01T10:00:00Z' };
  const sitzung = { access_token: 'probe', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: 'probe', user: d.nutzer };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctx.addInitScript(([s, id]) => {
    localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    for (const k of [`lernzeit_onboarding_${id}`, `lernzeit_role_confirmed_${id}`]) localStorage.setItem(k, 'true');
    localStorage.setItem(`premiumReferralIntroShown:${id}`, '1');
    localStorage.setItem('referralBannerDismissed', '1');
  }, [sitzung, ich]);
  const geschrieben = [];
  await ctx.route(/supabase\.co/, (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/user_streak_states') && r.request().method() === 'POST') geschrieben.push(...[].concat(JSON.parse(r.request().postData())));
    if (netzfehler && u.pathname.endsWith('/rpc/lerntage_in_folge')) return r.abort();
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${LOKAL}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  if (bild && process.env.BILDER) await page.screenshot({ path: `${process.env.BILDER}/${bild}.png`, fullPage: true });
  const text = await page.evaluate(() => document.body.innerText);
  const label = await page.locator('[aria-label$="Tage in Folge"]').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label')));
  await ctx.close();
  return { text, label, geschrieben };
}

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/start`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  const kind = await oeffne(KIND, { bild: 'kind' });
  pruefe('Kind sieht 74 Tage', /\b74\b/.test(kind.text) && !/\b(19|21) Tage/.test(kind.text));
  pruefe('Kind speichert 74', kind.geschrieben.length > 0 && kind.geschrieben.every((z) => z.streak_value === 74), JSON.stringify(kind.geschrieben.map((z) => z.streak_value)));

  const ohneNetz = await oeffne(KIND, { netzfehler: true, bild: 'kind-netzfehler' });
  pruefe('Netzfehler: gespeicherter Stand (21) bleibt sichtbar', /\b21\b/.test(ohneNetz.text));
  pruefe('Netzfehler: nichts überschrieben', ohneNetz.geschrieben.length === 0);

  const eltern = await oeffne(ELTERN, { bild: 'eltern' });
  pruefe('Eltern sehen 74 Tage', eltern.label.includes('74 Tage in Folge'), eltern.label.join(', '));
} finally {
  await browser.close();
  try { process.kill(-vorschau.pid); } catch { /* schon beendet */ }
}
if (fehler) { console.log(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlle Pruefungen bestanden.');
