/**
 * Zahlende Eltern dürfen die Premium-Sperre nie sehen, auch nicht kurz (31.10.2026):
 *
 *   npm run build && npm run test:premium-sperre
 *
 * Meldet ein Premium-Elternteil mit Beispieldaten an (scripts/lib/supabase-attrappe.mjs,
 * kein Zugriff auf die Datenbank), öffnet Kind → Übersicht (Lernanalyse) und Kind → Regeln
 * und prüft: kein „Premium erforderlich“ im Bild, kein Ereignis trial_ended_paywall_seen.
 * Die Prüfung der Anmeldung (/auth/v1/user) antwortet absichtlich langsam wie im
 * Mobilnetz – genau dann zeigte die App vorher kurz die Sperre.
 *
 * Weg zum Abo (02.01.2027): In der Testphase steht der Hinweis auf „Heute“, und ohne Premium führen
 * „Upgraden“ (Regeln) und „Premium ansehen“ (Lernplan) zum Reiter „Abo“, ohne Meldung. Die Vorteile
 * kommen überall aus PREMIUM_VORTEILE.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { ELTERN, beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

// Chromium erzwingt für .app HTTPS (HSTS); die Antworten kommen trotzdem von der lokalen Vorschau, siehe ctx.route unten
const ADRESSE = 'https://lernzeit.app';
const LOKAL = 'http://127.0.0.1:4175';
const vorschau = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4175', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
});
let fehler = 0;
const VORTEILE = [...readFileSync(new URL('../src/config/pricing.ts', import.meta.url), 'utf8')
  .split('PREMIUM_VORTEILE = [')[1].split(']')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` — ${info}` : ''}`); if (!ok) fehler++; };

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/start`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
/** @param {'bezahlt'|'testphase'|'vorbei'} stand */
async function lauf(stand) {
  const premium = stand === 'bezahlt';
  const inTagen = (t) => new Date(Date.now() + t * 864e5).toISOString();
  const abo = stand === 'testphase'
    ? { subscribed: true, plan: 'premium', status: 'trialing', trial_end: inTagen(11.5), subscription_end: inTagen(11.5) }
    : { subscribed: false, trial_end: inTagen(-3) }; // wie check-subscription: nach der Testphase ohne status
  const d = beispieldaten();
  d.screen_time_requests = []; // Kind hat gespielt, aber nie Zeit angefragt (wie die Kundin)
  d.ich = ELTERN;
  d.nutzer = { id: ELTERN, aud: 'authenticated', role: 'authenticated', email: 'anna@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: { role: 'parent' }, created_at: '2026-09-01T10:00:00Z' };
  const sitzung = { access_token: 'probe', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: 'probe', user: d.nutzer };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  await ctx.addInitScript(([s, id]) => {
    localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    localStorage.setItem(`lernzeit_onboarding_${id}`, 'true');
    localStorage.setItem(`lernzeit_role_confirmed_${id}`, 'true');
    localStorage.setItem(`premiumReferralIntroShown:${id}`, '1');
    localStorage.setItem('referralBannerDismissed', '1');
    // Jede Sperre, die je ins Bild kommt, merken (auch nur für einen Augenblick)
    new MutationObserver(() => {
      const text = document.body?.innerText ?? '';
      if (/Premium erforderlich|Premium-Feature/.test(text)) window.__sperreGesehen = true;
      if (text.includes('Testphase: noch')) window.__testphaseGesehen = true;
      if (/nur für Premium-Nutzer/.test(text)) window.__toastGesehen = true;
    }).observe(document, { subtree: true, childList: true, characterData: true });
  }, [sitzung, ELTERN]);
  const ereignisse = [];
  await ctx.route(`${ADRESSE}/**`, async (r) => {
    const u = new URL(r.request().url());
    const a = await fetch(`${LOKAL}${u.pathname}${u.search}`);
    return r.fulfill({ status: a.status, contentType: a.headers.get('content-type') ?? undefined, body: Buffer.from(await a.arrayBuffer()) });
  });
  await ctx.route(/supabase\.co/, async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/analytics_events') && r.request().method() === 'POST') {
      try { ereignisse.push(...[].concat(JSON.parse(r.request().postData() || '[]'))); } catch { /* egal */ }
    }
    if (u.pathname === '/auth/v1/user') await new Promise((w) => setTimeout(w, 900));
    if (!premium && u.pathname.endsWith('/check-subscription')) {
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(abo) });
    }
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${ADRESSE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const aboOffen = async () => (await page.getByRole('tab', { name: 'Abo' }).getAttribute('aria-selected')) === 'true'
    && (await page.getByText('Das ist in Premium enthalten').isVisible());
  const bild = async (name) => { if (process.env.BILDER) await page.screenshot({ path: `${process.env.BILDER}/${stand}-${name}.png` }); };
  if (stand === 'testphase') {
    const hinweis = page.getByText('Testphase: noch 12 Tage alle Funktionen');
    pruefe('Testphase: Hinweis auf „Heute“', (await hinweis.count()) === 1 && await hinweis.isVisible());
    await bild('heute');
    await page.getByRole('button', { name: 'Premium ansehen' }).click();
    await page.waitForTimeout(800);
    pruefe('Testphase: „Premium ansehen“ öffnet den Reiter „Abo“', await aboOffen());
    pruefe('Testphase: kein checkout_started durch den Hinweis', !ereignisse.some((e) => e.event_name === 'checkout_started'));
    const text = await page.locator('body').innerText();
    pruefe('Reiter „Abo“: alle Vorteile aus der gemeinsamen Liste', VORTEILE.length === 7 && VORTEILE.every((v) => text.includes(v)));
    await page.getByText('Das ist in Premium enthalten').scrollIntoViewIfNeeded();
    await bild('abo');
  }
  const onboardingKarte = await page.getByText('Mit jeder gelösten Aufgabe sammelt').count();
  await page.getByRole('tab', { name: 'Kinder' }).click();
  await page.waitForTimeout(800);
  await page.getByText('Mia', { exact: true }).first().click();
  await page.waitForTimeout(2500);
  await page.getByRole('tab', { name: 'Regeln' }).click();
  await page.waitForTimeout(2500);
  await bild('regeln');
  await page.getByRole('tab', { name: 'Lernplan' }).click();
  await page.waitForTimeout(1200);
  await bild('lernplan');
  await page.getByRole('tab', { name: 'Übersicht' }).click();
  await page.waitForTimeout(2500);
  const paywall = ereignisse.filter((e) => e.event_name === 'trial_ended_paywall_seen').map((e) => e.properties?.feature);
  const gesehen = await page.evaluate(() => window.__sperreGesehen === true);
  if (premium) {
    pruefe('Premium: kein trial_ended_paywall_seen', paywall.length === 0, paywall.join(', '));
    pruefe('Premium: keine Sperre im Bild (Lernanalyse, Regeln, Lernplan)', !gesehen);
    pruefe('Premium: nie ein Testphasen-Hinweis', !(await page.evaluate(() => window.__testphaseGesehen === true)));
    pruefe('Premium: Lernanalyse sichtbar', (await page.getByText('Gesamtübersicht').count()) > 0);
    pruefe('Onboarding: Schritt 3 weg, sobald das Kind gespielt hat (auch ohne Anfrage)', onboardingKarte === 0,
      `Karte ${onboardingKarte}, Ereignisse ${ereignisse.filter((e) => e.event_name === 'onboarding_step_viewed').length}`);
  } else if (stand === 'testphase') {
    pruefe('Testphase: keine Sperre im Bild', !gesehen && paywall.length === 0, paywall.join(', '));
  } else {
    pruefe('Ohne Premium: Sperre sichtbar und gemeldet', gesehen && paywall.length > 0, paywall.join(', '));
    for (const [reiter, knopf] of [['Regeln', 'Upgraden'], ['Lernplan', 'Premium ansehen']]) {
      await page.getByRole('tab', { name: 'Kinder' }).click();
      await page.waitForTimeout(500);
      await page.getByText('Mia', { exact: true }).first().click();
      await page.getByRole('tab', { name: reiter }).click();
      await page.getByRole('button', { name: knopf, exact: true }).click();
      await page.waitForTimeout(800);
      pruefe(`Ohne Premium: ${reiter} → „${knopf}“ öffnet den Reiter „Abo“`, await aboOffen());
      pruefe(`Ohne Premium: ${reiter}, Seite steht oben`, (await page.evaluate(() => window.scrollY)) === 0);
    }
    pruefe('Ohne Premium: keine Meldung statt des Abos', !(await page.evaluate(() => window.__toastGesehen === true)));
    pruefe('Ohne Premium: kein Testphasen-Hinweis', !(await page.evaluate(() => window.__testphaseGesehen === true)));
  }
  await ctx.close();
}
// Alle drei Listen aus PREMIUM_VORTEILE (das Kauffenster gibt es nur in den Apps, deshalb im Quelltext)
const quelle = (datei) => readFileSync(new URL(`../src/components/${datei}`, import.meta.url), 'utf8');
pruefe('Abo und Willkommensfenster nutzen PREMIUM_VORTEILE', quelle('ParentDashboard.tsx').split('PREMIUM_VORTEILE.map(').length === 3);
pruefe('Kauffenster nutzt PREMIUM_VORTEILE', quelle('RevenueCatPaywall.tsx').includes('PREMIUM_VORTEILE.map('));
for (const datei of ['ParentDashboard.tsx', 'RevenueCatPaywall.tsx']) {
  pruefe(`${datei}: weder Fächer noch Support als Premium`, !/Alle Fächer|Prioritätssupport/.test(quelle(datei)));
}
// Eigene Browser-Kontexte, unabhängig voneinander: gleichzeitig spart zwei Drittel der Zeit
await Promise.all(['bezahlt', 'testphase', 'vorbei'].map(lauf));
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlle Prüfungen bestanden.');
  process.exitCode = fehler ? 1 : 0;
} finally {
  await browser.close();
  vorschau.kill();
}
