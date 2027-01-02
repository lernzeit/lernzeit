/**
 * „Abgemacht“ in der App (02.01.2027):
 *
 *   npm run build && npm run test:abgemacht
 *
 * Elternteil legt „20 Minuten lesen, 15 Minuten“ an, Kind tippt „Erledigt“, Elternteil genehmigt. Dazu: ohne Premium nur eine,
 * Ladefehler ist nicht „keine“, erlernte Zeit bleibt erhalten. Rechte und Regeln der Datenbank prueft scripts/test-abgemacht.sh;
 * hier antwortet eine Attrappe. Beispieldaten, kein Zugriff auf die Datenbank.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { ELTERN, KIND, beispieldaten, beantworte, offeneAnfrage } from './lib/supabase-attrappe.mjs';

const LOKAL = 'http://127.0.0.1:4183';
const vorschau = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4183', '--strictPort'], { stdio: 'ignore', detached: true });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info ? ` — ${info}` : ''}`); if (!ok) fehler++; };
const bild = async (page, name) => { if (process.env.BILDER) await page.screenshot({ path: `${process.env.BILDER}/${name}.png` }); };
// Mittags, damit „heute“ in UTC und Berlin derselbe Tag ist
const jetzt = new Date(); jetzt.setUTCHours(12, 0, 0, 0);
const abmachung = (id, titel, mehr = {}) => ({ id, titel, minuten: 15, wochentage: null, ruht: false, heute: true, stand: 'offen', ...mehr });

/** `welt` = { premium, abmachungen, d }, von Kind und Elternteil gemeinsam benutzt */
async function oeffne(ich, welt, { ladefehler = false } = {}) {
  const d = welt.d; d.ich = ich;
  const nutzer = { id: ich, aud: 'authenticated', role: 'authenticated', email: 'probe@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: { role: ich === KIND ? 'child' : 'parent' }, created_at: '2026-09-01T10:00:00Z' };
  d.nutzer = nutzer;
  const sitzung = { access_token: 'probe', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(jetzt.getTime() / 1000) + 360000, refresh_token: 'probe', user: nutzer };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctx.addInitScript(([s, id]) => {
    localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    for (const k of [`lernzeit_onboarding_${id}`, `lernzeit_role_confirmed_${id}`]) localStorage.setItem(k, 'true');
    localStorage.setItem(`premiumReferralIntroShown:${id}`, '1');
    localStorage.setItem('referralBannerDismissed', '1');
  }, [sitzung, ich]);
  const aufrufe = [];
  await ctx.route(/supabase\.co/, (r) => {
    const q = r.request(); const name = new URL(q.url()).pathname.split('/rpc/')[1];
    if (!name?.startsWith('abmachung')) return beantworte(r, d);
    if (q.method() === 'OPTIONS') return beantworte(r, d);
    const k = JSON.parse(q.postData() || '{}'); aufrufe.push([name, k]);
    const json = (body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (name === 'abmachungen_des_kindes') {
      if (ladefehler && aufrufe.length === 1) return r.abort();
      return json({ premium: welt.premium, abmachungen: welt.abmachungen });
    }
    if (name === 'abmachung_anlegen') { welt.abmachungen.push(abmachung(crypto.randomUUID(), k.p_titel, { minuten: k.p_minuten, wochentage: k.p_wochentage })); return json({ ok: true }); }
    if (name === 'abmachung_beenden') { welt.abmachungen = welt.abmachungen.filter((a) => a.id !== k.p_id); return json(true); }
    const a = welt.abmachungen.find((z) => z.id === k.p_id); a.stand = 'wartet';
    d.screen_time_requests = [{ ...offeneAnfrage(a.minuten), earned_minutes: 0, created_at: jetzt.toISOString(), abmachung_id: a.id, aufgabe: a.titel }, ...d.screen_time_requests];
    return json({ ok: true, minuten: a.minuten });
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.clock.install({ time: jetzt });
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${LOKAL}/`, { waitUntil: 'networkidle' });
  return { page, ctx, aufrufe };
}
const welt = (premium = false, abmachungen = []) => {
  const d = beispieldaten();
  d.game_sessions = d.game_sessions.slice(0, 2).map((g) => ({ ...g, session_date: jetzt.toISOString() })); // 2 x 150 s = 5 Min.
  return { premium, abmachungen, d };
};
async function bereich(page) {
  await page.getByRole('tab', { name: 'Kinder' }).click();
  await page.getByRole('button', { name: /Mia/ }).first().click();
  await page.getByRole('tab', { name: 'Abgemacht' }).click();
}

async function ablauf() {
  const w = welt();
  {
    const { page, ctx, aufrufe } = await oeffne(ELTERN, w);
    await bereich(page);
    const los = page.getByRole('button', { name: 'Abmachen' });
    await los.waitFor({ timeout: 15000 });
    pruefe('Eltern: ohne Text nicht anlegbar', await los.isDisabled());
    await page.getByRole('button', { name: '20 Minuten lesen' }).click();
    await bild(page, 'eltern-anlegen');
    await los.click();
    await page.getByText('15 Min., einmal').waitFor({ timeout: 5000 });
    const k = aufrufe.find(([n]) => n === 'abmachung_anlegen')[1];
    pruefe('Eltern: angelegt', k.p_kind === KIND && k.p_titel === '20 Minuten lesen' && k.p_minuten === 15 && k.p_wochentage === null, JSON.stringify(k));
    pruefe('Eltern: ohne Premium nur eine', await los.count() === 0 && await page.getByRole('button', { name: 'Premium ansehen' }).count() === 1);
    await bild(page, 'eltern-ohne-premium');
    await ctx.close();
  }
  {
    const { page, ctx } = await oeffne(KIND, w);
    const knopf = page.getByRole('button', { name: '20 Minuten lesen: Erledigt' });
    await knopf.waitFor({ timeout: 15000 });
    await knopf.evaluate((e) => e.scrollIntoView({ block: 'center' })); await bild(page, 'kind-offen');
    await knopf.click();
    await page.getByText('Wartet auf deine Eltern', { exact: true }).waitFor({ timeout: 5000 });
    pruefe('Kind: gemeldet, kein zweiter Tipp', await knopf.count() === 0 && w.d.screen_time_requests.length === 1);
    await bild(page, 'kind-wartet');
    await ctx.close();
  }
  {
    const { page, ctx } = await oeffne(KIND, w);
    await page.getByText('Wartet auf deine Eltern', { exact: true }).waitFor({ timeout: 15000 });
    pruefe('Kind: erlernte 5 Min. bleiben anfragbar', await page.getByRole('button', { name: /5 Min\. anfragen/ }).count() === 1);
    await ctx.close();
  }
  {
    const { page, ctx } = await oeffne(ELTERN, w);
    await page.getByText('Mia möchte 15 Min.').waitFor({ timeout: 15000 });
    pruefe('Eltern: Anfrage nennt die Aufgabe, nicht „durch Lernen verdient“', await page.getByText('Als erledigt gemeldet: 20 Minuten lesen').count() === 1 && await page.getByText('Durch Lernen verdient').count() === 0);
    await bild(page, 'eltern-anfrage');
    await page.getByRole('button', { name: 'Genehmigen' }).click(); await page.waitForTimeout(800);
    const r = w.d.screen_time_requests[0];
    // Bei unbekanntem Geraet fragt die App vorher, welches Handy das Kind hat (wie bei jeder Anfrage)
    if (r.status === 'pending') { await bild(page, 'eltern-geraet'); await page.getByRole('button', { name: /Nur genehmigen/ }).click(); await page.waitForTimeout(800); }
    const g = w.d.screen_time_requests[0];
    pruefe('Eltern: 15 Minuten genehmigt', g.status === 'approved' && g.requested_minutes === 15, g.status);
    await ctx.close();
  }
}
async function premium() {
  const w = welt(true, [abmachung('a1', 'Vokabeln abfragen')]);
  const { page, ctx, aufrufe } = await oeffne(ELTERN, w, { ladefehler: true });
  await bereich(page);
  const neu = page.getByRole('button', { name: 'Noch einmal laden' }); await neu.waitFor({ timeout: 15000 });
  pruefe('Eltern: Ladefehler, nichts anlegbar', await page.getByRole('button', { name: 'Abmachen' }).count() === 0);
  await neu.click();
  await page.getByLabel('Was ist abgemacht?').fill('Klavier');
  await page.getByRole('button', { name: '30', exact: true }).click();
  await page.getByRole('button', { name: 'An Wochentagen' }).click();
  await page.getByRole('button', { name: 'Fr', exact: true }).click();
  await page.getByRole('button', { name: 'Fr', exact: true }).scrollIntoViewIfNeeded(); await bild(page, 'eltern-wochentage');
  await page.getByRole('button', { name: 'Abmachen' }).click();
  await page.getByText('30 Min., Mo, Di, Mi, Do').waitFor({ timeout: 5000 });
  pruefe('Eltern: mit Premium eine zweite an Wochentagen', aufrufe.some(([n, k]) => n === 'abmachung_anlegen' && k.p_wochentage.join() === '1,2,3,4'));
  await page.getByRole('button', { name: '„Vokabeln abfragen“ beenden' }).click(); await page.waitForTimeout(500);
  pruefe('Eltern: beendet', w.abmachungen.length === 1 && await page.getByText('Vokabeln abfragen', { exact: true }).count() === 1);
  await ctx.close();
}
async function auswahl() {
  const w = welt(true, [abmachung('1', 'Eins', { stand: 'genehmigt' }), abmachung('2', 'Zwei'), abmachung('3', 'Drei', { heute: false }), abmachung('4', 'Vier', { ruht: true }),
    abmachung('5', 'Fuenf'), abmachung('6', 'Sechs', { stand: 'abgelehnt' }), abmachung('7', 'Sieben'), abmachung('8', 'Acht')]);
  const { page, ctx } = await oeffne(KIND, w);
  const liste = page.locator('section[aria-labelledby="abgemacht-titel"]'); await liste.waitFor({ timeout: 15000 });
  const zeilen = (await liste.locator('li p:first-child').allTextContents()).join();
  pruefe('Kind: hoechstens drei offene, nichts Ruhendes', zeilen === 'Eins,Zwei,Fuenf,Sechs,Sieben', zeilen);
  await liste.evaluate((e) => e.scrollIntoView({ block: 'center' })); await bild(page, 'kind-auswahl');
  await ctx.close();
  const leer = await oeffne(KIND, welt());
  await leer.page.getByRole('button', { name: 'Lernen starten' }).waitFor({ timeout: 15000 });
  pruefe('Kind: ohne Abmachung kein Abschnitt', await leer.page.getByText('Abgemacht', { exact: true }).count() === 0);
  await leer.ctx.close();
}

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/start`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  await Promise.all([ablauf(), premium(), auswahl()]);
} finally {
  await browser.close();
  try { process.kill(-vorschau.pid); } catch { /* schon beendet */ }
}
if (fehler) { console.log(`\n${fehler} Fehler`); process.exit(1); }
console.log('\nAlle Pruefungen bestanden.');
