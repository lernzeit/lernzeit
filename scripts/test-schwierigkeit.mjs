/**
 * Leichter Anfang und Stoff aus der Vorklasse in der App (02.01.2027):
 *
 *   npm run build && npm run test:schwierigkeit
 *
 * Die allererste Runde in einem Fach beginnt mit zwei leichten Aufgaben, danach gilt die gespeicherte Stufe des
 * Kindes. Eltern lesen in der Lernanalyse, wenn das Kind auch Stoff aus der Vorklasse übt. Wie der Server den Stoff
 * wählt, prüft npm run test:edge (school-year_test.ts). Beispieldaten, kein Zugriff auf die Datenbank.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { ELTERN, KIND, beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

const LOKAL = 'http://127.0.0.1:4181';
const vorschau = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4181', '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` — ${info}` : ''}`); if (!ok) fehler++; };
const START = 'easy,easy,medium,medium,easy';
const STANDARD = 'easy,medium,medium,medium,hard';
// Verschiedene Sätze: Der Vorlader verwirft Aufgaben, die sich nur in den Zahlen unterscheiden
const TEXTE = ['Wie viel ist das Doppelte von 4?', 'Welche Zahl folgt auf 9?', 'Nenne die Hälfte von 10.', 'Addiere 3 und 2.', 'Ziehe 1 von 8 ab.', 'Zähle bis 6.', 'Runde 12 auf Zehner.'];

async function oeffne(ich, aendere, { abfrageDefekt = false, hakt = false } = {}) {
  const d = beispieldaten();
  d.user_difficulty_profiles = [];
  aendere?.(d);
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
  const stufen = [];
  await ctx.route(/supabase\.co/, async (r) => {
    const pfad = new URL(r.request().url()).pathname;
    if (pfad.endsWith('/ai-question-generator') && r.request().method() === 'POST') {
      const k = JSON.parse(r.request().postData());
      const nr = stufen.push(k.difficulty) - 1;
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ success: true, question: { id: `f${nr}`, grade: 3, subject: k.subject, difficulty: k.difficulty, hint: '',
          questionText: TEXTE[nr % TEXTE.length], questionType: 'FREETEXT', correctAnswer: { value: '8' }, createdAt: new Date().toISOString() } }) });
    }
    if (pfad.endsWith('/user_difficulty_profiles')) {
      if (abfrageDefekt) return r.abort();
      if (hakt) return undefined; // nie beantwortet
      await new Promise((w) => setTimeout(w, 400)); // wie im Handynetz
    }
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${LOKAL}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  return { page, stufen, ctx };
}

async function runde(aendere, optionen = {}) {
  const { page, stufen, ctx } = await oeffne(KIND, aendere, optionen);
  if (optionen.lernplan) await page.getByRole('button', { name: /Test am/ }).first().click();
  else {
    await page.getByRole('button', { name: 'Lernen starten' }).click();
    await page.getByText('Mathe', { exact: true }).first().click();
  }
  await page.locator('h1.frage-text').waitFor({ timeout: 15000 });
  for (let i = 0; i < 40 && stufen.length < 5; i++) await page.waitForTimeout(100);
  await ctx.close();
  return stufen.join(',');
}

const ohneRunden = (d) => { d.game_sessions = []; };
const stufe = (wert) => (d) => { d.user_difficulty_profiles = ['math', 'english'].map((category) => ({
  id: `p-${category}`, user_id: KIND, category, grade: 3, current_level: wert, mastery_score: 0.5, learning_velocity: 0, strengths: [], weaknesses: [], last_updated: '2026-12-30T10:00:00Z' })); };

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/start`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  const erste = await runde(ohneRunden);
  pruefe('Allererste Runde: zwei leichte zuerst', erste === START, erste);

  // Stufe 0,1: schwer nur mit 8 %, leicht mit 72 %. In 20 Aufgaben sind mindestens 8 leichte sicher genug.
  const schwach = [];
  for (let i = 0; i < 4; i++) schwach.push(...(await runde(stufe(0.1))).split(','));
  pruefe('Danach gilt die gespeicherte Stufe', schwach.filter((s) => s === 'easy').length >= 8, schwach.join(','));

  const defekt = await runde(ohneRunden, { abfrageDefekt: true });
  pruefe('Profil nicht ladbar: die Runde beginnt trotzdem', defekt.split(',').length === 5, defekt);
  const hakt = await runde(stufe(0.1), { hakt: true });
  pruefe('Abfrage hängt: die Runde beginnt nach kurzer Zeit', hakt === STANDARD, hakt);

  const plan = await runde((d) => { ohneRunden(d); stufe(0.95)(d); }, { lernplan: true });
  pruefe('Lernplan: kein leichter Anfang, gespeicherte Stufe', plan.includes('hard') && !plan.startsWith('easy,easy'), plan);

  const { page, ctx } = await oeffne(ELTERN, (d) => {
    const v = d.game_sessions[0];
    const serie = (fach, richtig) => Array.from({ length: 6 }, (_, i) => ({ ...v, id: `${fach}${i}`, category: fach, correct_answers: richtig,
      session_date: new Date(Date.now() - i * 864e5).toISOString(), created_at: new Date(Date.now() - i * 864e5).toISOString() }));
    d.game_sessions = [...serie('math', 2), ...serie('german', 4), ...serie('english', 2)];
  });
  await page.getByRole('button', { name: 'Kinder', exact: true }).or(page.getByRole('tab', { name: 'Kinder' })).first().click();
  await page.getByRole('button', { name: /Klasse 3/ }).first().click();
  await page.getByText('Fachspezifische Statistiken').waitFor({ timeout: 10000 });
  const saetze = page.getByText(/Übt gerade auch Stoff aus Klasse/);
  // Mathe 40 % → ja. Deutsch 80 % → nein. Englisch 40 %, aber Klasse 3 ist das erste Jahr → nein.
  const texte = await saetze.allInnerTexts();
  pruefe('Eltern: Satz nur beim Fach mit vielen Fehlern', texte.length === 1 && texte[0] === 'Übt gerade auch Stoff aus Klasse 2.', JSON.stringify(texte));
  if (process.env.BILDER) {
    if (texte.length) await saetze.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.BILDER}/lernanalyse.png` });
  }
  await ctx.close();
} finally {
  await browser.close();
  try { process.kill(-vorschau.pid); } catch { /* schon beendet */ }
}
if (fehler) { console.log(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlle Pruefungen bestanden.');
