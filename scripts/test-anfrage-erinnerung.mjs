/**
 * Offene Anfrage in der App (02.01.2027):
 *
 *   npm run build && npm run test:anfrage-erinnerung
 *
 * Kind: Nach 45 Minuten wechselt der Hinweis von selbst auf „Noch keine Antwort …“. Eltern: Schalter „An offene Anfragen
 * erinnern“ speichert, springt bei einem Fehler zurück und ist gesperrt, wenn das Profil nicht geladen wurde.
 * Wer wann erinnert wird, prueft scripts/test-anfrage-erinnern.sh. Beispieldaten, kein Zugriff auf die Datenbank.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { ELTERN, KIND, beispieldaten, beantworte, offeneAnfrage } from './lib/supabase-attrappe.mjs';

const LOKAL = 'http://127.0.0.1:4181';
const vorschau = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4181', '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` — ${info}` : ''}`); if (!ok) fehler++; };
const bild = async (page, name) => { if (process.env.BILDER) await page.screenshot({ path: `${process.env.BILDER}/${name}.png`}); };
const NEU = 'Noch keine Antwort. Frag deine Eltern am besten direkt.';
const ALT = 'Du kannst in der Zwischenzeit weiterlernen.';

/** `stoerung`: 'speichern' = Speichern schlaegt fehl, 'laden' = Profil mit den Mitteilungen laedt nicht */
async function oeffne(ich, { alter = null, stoerung = null } = {}) {
  const d = beispieldaten();
  // Mittags, damit „heute“ in UTC und Berlin derselbe Tag ist
  const jetzt = new Date(); jetzt.setUTCHours(12, 0, 0, 0);
  if (alter !== null) d.screen_time_requests = [{ ...offeneAnfrage(15), created_at: new Date(jetzt.getTime() - alter * 60_000).toISOString() }];
  d.ich = ich;
  d.nutzer = { id: ich, aud: 'authenticated', role: 'authenticated', email: 'probe@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: { role: ich === KIND ? 'child' : 'parent' }, created_at: '2026-09-01T10:00:00Z' };
  const sitzung = { access_token: 'probe', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(jetzt.getTime() / 1000) + 360000, refresh_token: 'probe', user: d.nutzer };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctx.addInitScript(([s, id]) => {
    localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    for (const k of [`lernzeit_onboarding_${id}`, `lernzeit_role_confirmed_${id}`]) localStorage.setItem(k, 'true');
    localStorage.setItem(`premiumReferralIntroShown:${id}`, '1');
    localStorage.setItem('referralBannerDismissed', '1');
  }, [sitzung, ich]);
  const geschrieben = [];
  await ctx.route(/supabase\.co/, (r) => {
    const q = r.request(); const u = new URL(q.url());
    if (u.pathname.endsWith('/profiles')) {
      if (q.method() === 'PATCH' && /anfrage_erinnerung/.test(q.postData() ?? '')) {
        geschrieben.push(JSON.parse(q.postData()));
        if (stoerung === 'speichern') return r.abort();
      }
      if (q.method() === 'GET' && stoerung === 'laden' && /anfrage_erinnerung/.test(u.search)) return r.abort();
    }
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.clock.install({ time: jetzt });
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${LOKAL}/`, { waitUntil: 'networkidle' });
  return { page, ctx, geschrieben };
}

async function schalter(stoerung) {
  const { page, ctx, geschrieben } = await oeffne(ELTERN, { stoerung });
  await page.getByRole('button', { name: 'Konto' }).or(page.getByRole('tab', { name: 'Konto' })).first().click();
  const s = page.locator('#anfrage-erinnerung');
  await s.waitFor({ timeout: 15000 });
  return { page, ctx, geschrieben, s };
}

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/start`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  {
    const { page, ctx } = await oeffne(KIND, { alter: 43 });
    await page.getByText(ALT).waitFor({ timeout: 15000 });
    pruefe('Kind, 43 Minuten: normaler Hinweis', await page.getByText(NEU).count() === 0);
    await page.clock.runFor(3 * 60_000);
    pruefe('Kind, nach 45 Minuten: wechselt von selbst', await page.getByText(NEU).count() === 1 && await page.getByText(ALT).count() === 0);
    await bild(page, 'kind-ohne-antwort');
    await ctx.close();
  }
  {
    const { page, ctx, geschrieben, s } = await schalter(null);
    pruefe('Eltern: Schalter ist an', await s.getAttribute('aria-checked') === 'true');
    await s.evaluate((e) => e.scrollIntoView({ block: 'center' })); await bild(page, 'eltern-schalter');
    await s.click(); await page.waitForTimeout(800);
    pruefe('Eltern: Ausschalten wird gespeichert', await s.getAttribute('aria-checked') === 'false' && geschrieben.length === 1 && geschrieben[0].anfrage_erinnerung === false, JSON.stringify(geschrieben));
    await ctx.close();
  }
  {
    const { page, ctx, s } = await schalter('speichern');
    await s.click(); await page.waitForTimeout(800); await page.clock.runFor(10_000); await page.waitForTimeout(500);
    pruefe('Eltern: Fehler beim Speichern, Schalter springt zurück', await s.getAttribute('aria-checked') === 'true');
    await ctx.close();
  }
  {
    const { ctx, s } = await schalter('laden');
    pruefe('Eltern: nicht geladen, nicht änderbar', await s.isDisabled());
    await ctx.close();
  }
} finally {
  await browser.close();
  try { process.kill(-vorschau.pid); } catch { /* schon beendet */ }
}
if (fehler) { console.log(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlle Pruefungen bestanden.');
