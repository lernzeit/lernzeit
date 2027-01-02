/**
 * Registrierung mit Google und Apple: Die vorher gewählte Rolle bleibt gewählt, ohne Wahl ist nichts vorausgewählt.
 * Dazu das Passwortfeld (02.01.2027).
 *
 *   npm run build && npm run test:rollenwahl
 *
 * Google, Apple und Supabase sind nachgestellt, kein Zugriff nach außen. BILDER=<ordner> legt Bildschirmfotos ab.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

const ADRESSE = 'https://lernzeit.app';
const LOKAL = 'http://127.0.0.1:4181';
const NEU = '99999999-9999-4999-8999-999999999999';
const SPEICHER = 'lernzeit_gewaehlte_rolle';
const vorschau = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4181', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info !== '' ? ` — ${info}` : ''}`); if (!ok) fehler++; };
const teil = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

async function besuch(anbieter = 'google') {
  const d = beispieldaten();
  d.ich = NEU;
  // So legt die Datenbank ein Konto von Google oder Apple an: ohne gewählte Rolle als Kind, Klasse 1
  d.profiles = [{ ...d.profiles[0], id: NEU, role: 'child', grade: 1, username: null, created_at: new Date().toISOString() }];
  d.parent_child_relationships = [];
  d.nutzer = { id: NEU, aud: 'authenticated', role: 'authenticated', email: 'neu@example.org', email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: anbieter, providers: [anbieter] }, user_metadata: {}, created_at: new Date().toISOString() };
  const exp = Math.floor(Date.now() / 1000) + 36000;
  const token = `${teil({ alg: 'HS256', typ: 'JWT' })}.${teil({ sub: NEU, role: 'authenticated', exp })}.${teil('unterschrift')}`;
  const sitzung = { access_token: token, token_type: 'bearer', expires_in: 36000, expires_at: exp, refresh_token: 'r', user: d.nutzer };
  const b = { ereignisse: [], profil: [], meta: [], angemeldet: 0 };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false })); // sonst misst die App nichts
  await ctx.route(`${ADRESSE}/**`, async (r) => {
    const u = new URL(r.request().url());
    const a = await fetch(`${LOKAL}${u.pathname}${u.search}`);
    return r.fulfill({ status: a.status, contentType: a.headers.get('content-type') ?? undefined, body: Buffer.from(await a.arrayBuffer()) });
  });
  const weiter = (r, ziel) => r.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(ziel)})</script>` });
  await ctx.route(/accounts\.google\.com/, (r) => {
    const p = new URL(r.request().url()).searchParams;
    return weiter(r, `${p.get('redirect_uri')}#id_token=nachgestellt&state=${p.get('state')}`);
  });
  await ctx.route(/supabase\.co/, (r) => {
    const q = r.request();
    const u = new URL(q.url());
    let k = {}; try { k = JSON.parse(q.postData() || '{}'); } catch { /* leer */ }
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (u.pathname === '/auth/v1/authorize') return weiter(r, `${u.searchParams.get('redirect_to')}#access_token=${token}&refresh_token=r&expires_in=36000&expires_at=${exp}&token_type=bearer`);
    if (u.pathname === '/auth/v1/token' && q.method() === 'POST') { b.angemeldet++; return json(sitzung); }
    if (u.pathname === '/auth/v1/user' && q.method() === 'PUT') { b.meta.push(k.data); Object.assign(d.nutzer.user_metadata, k.data); return json(d.nutzer); }
    if (u.pathname.endsWith('/rest/v1/analytics_events') && q.method() === 'POST') { b.ereignisse.push(...[].concat(k)); return json([], 201); }
    if (u.pathname.endsWith('/rest/v1/profiles') && q.method() === 'PATCH' && 'role' in k) { b.profil.push(k); Object.assign(d.profiles[0], k); return json([]); }
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  Object.assign(b, { ctx, page,
    knopf: (name) => page.getByRole('button', { name, exact: typeof name === 'string' }),
    rolle: (name) => page.getByRole('radio', { name }),
    frage: () => page.getByRole('heading', { name: 'Wer nutzt dieses Konto?' }).waitFor({ timeout: 15000 }),
    bild: async (name) => { if (process.env.BILDER) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.BILDER}/${name}.png`, fullPage: true }); } },
    wahl: () => b.ereignisse.filter((e) => e.event_name === 'sign_up_step' && e.properties?.schritt === 'rolle_gewaehlt' && e.properties?.anbieter).map((e) => e.properties),
    gespeichert: async () => { for (let i = 0; i < 40 && !(b.profil.length && b.wahl().length && b.ereignisse.some((e) => e.event_name === 'sign_up_completed')); i++) await page.waitForTimeout(250); },
  });
  await page.goto(`${ADRESSE}/?auth=true`);
  return b;
}

async function lauf(name, tun) {
  try { await tun(); } catch (e) { pruefe(name, false, String(e.message).split('\n').slice(0, 3).join(' ')); }
}

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }

  for (const [anbieter, knopf] of [['google', 'Mit Google registrieren'], ['apple', 'Mit Apple registrieren']]) {
    await lauf(`Elternteil, ${anbieter}`, async () => {
      const b = await besuch(anbieter);
      await b.rolle(/Ich bin Elternteil/).click();
      await b.bild(`1-formular-${anbieter}`);
      await b.knopf(knopf).click();
      await b.frage();
      pruefe(`Elternteil, ${anbieter}: Elternteil ist vorausgewählt`, await b.rolle(/Elternteil/).isChecked() && !(await b.rolle(/bin ein Kind/).isChecked()));
      pruefe(`Elternteil, ${anbieter}: „Weiter“ geht sofort`, await b.knopf('Weiter').isEnabled());
      await b.bild(`2-eltern-${anbieter}`);
      await b.knopf('Weiter').click();
      await b.gespeichert();
      pruefe(`Elternteil, ${anbieter}: als Elternteil ohne Klasse gespeichert, mit Hinweis zur Nachfrage`,
        b.profil[0]?.role === 'parent' && b.profil[0]?.grade === null && b.meta[0]?.role === 'parent' && !!b.meta[0]?.nachfrage_hinweis);
      const e = b.wahl();
      pruefe(`Elternteil, ${anbieter}: Ereignis rolle_gewaehlt`, e.length === 1 && e[0].rolle === 'parent' && e[0].anbieter === anbieter && e[0].uebernommen === 'ja', JSON.stringify(e));
      pruefe(`Elternteil, ${anbieter}: sign_up_completed unverändert`, b.ereignisse.filter((x) => x.event_name === 'sign_up_completed' && x.properties.role === 'parent' && x.properties.method === 'oauth').length === 1);
      pruefe(`Elternteil, ${anbieter}: gemerkte Rolle ist danach weg`, (await b.page.evaluate((s) => localStorage.getItem(s), SPEICHER)) === null);
      await b.ctx.close();
    });
  }

  await lauf('Kind', async () => {
    const b = await besuch();
    await b.rolle(/Ich bin ein Kind/).click();
    await b.knopf('Mit Google registrieren').click();
    await b.frage();
    pruefe('Kind: vorausgewählt, aber keine Klasse', await b.rolle(/bin ein Kind/).isChecked() && (await b.page.locator('button[aria-pressed="true"]').count()) === 0);
    pruefe('Kind: ohne Klasse kein „Weiter“', await b.knopf('Weiter').isDisabled() && await b.page.getByText('Bitte wähle deine Klasse.').isVisible());
    await b.bild('3-kind');
    await b.knopf('Klasse 4').click();
    await b.knopf('Weiter').click();
    await b.gespeichert();
    pruefe('Kind: mit Klasse 4 gespeichert', b.profil[0]?.role === 'child' && b.profil[0]?.grade === 4 && b.meta[0]?.nachfrage_hinweis === undefined);
    await b.ctx.close();
  });

  await lauf('Kind, Klasse schon gewählt', async () => {
    const b = await besuch();
    await b.rolle(/Ich bin ein Kind/).click();
    await b.page.locator('form select').selectOption('6');
    await b.knopf('Mit Google registrieren').click();
    await b.frage();
    pruefe('Kind: im Formular gewählte Klasse ist vorausgewählt', (await b.page.locator('button[aria-pressed="true"]').getAttribute('aria-label')) === 'Klasse 6');
    await b.knopf('Weiter').click();
    await b.gespeichert();
    pruefe('Kind: mit Klasse 6 gespeichert', b.profil[0]?.role === 'child' && b.profil[0]?.grade === 6);
    await b.ctx.close();
  });

  await lauf('Ohne gemerkte Rolle', async () => {
    const b = await besuch();
    // Reiter „Anmelden“ mit einem Google-Konto, das es noch nicht gab; eine alte Wahl im Speicher zählt dann nicht
    await b.page.evaluate((s) => localStorage.setItem(s, JSON.stringify({ rolle: 'child', bis: Date.now() + 60000 })), SPEICHER);
    await b.page.getByRole('tab', { name: 'Anmelden' }).click();
    await b.knopf(/Mit Google/).click();
    await b.frage();
    pruefe('Ohne Rolle: nichts ausgewählt', !(await b.rolle(/Elternteil/).isChecked()) && !(await b.rolle(/bin ein Kind/).isChecked()));
    pruefe('Ohne Rolle: „Weiter“ gesperrt mit Hinweis', await b.knopf('Weiter').isDisabled() && await b.page.getByText('Bitte wähle, wer du bist.').isVisible());
    await b.bild('4-ohne');
    await b.rolle(/Elternteil/).click();
    await b.knopf('Weiter').click();
    await b.gespeichert();
    pruefe('Ohne Rolle: Ereignis mit uebernommen = nein', b.wahl()[0]?.uebernommen === 'nein', JSON.stringify(b.wahl()));
    await b.ctx.close();
  });

  await lauf('Abgelaufen', async () => {
    const b = await besuch();
    await b.rolle(/Ich bin Elternteil/).click();
    await b.knopf('Mit Google registrieren').click();
    await b.frage();
    const gilt = await b.page.evaluate((s) => JSON.parse(localStorage.getItem(s)).bis - Date.now(), SPEICHER);
    pruefe('Abgelaufen: gemerkt wird eine Stunde', gilt > 58 * 60000 && gilt <= 60 * 60000);
    await b.page.reload();
    await b.frage();
    pruefe('Abgelaufen: Neuladen behält die Wahl', await b.rolle(/Elternteil/).isChecked());
    await b.page.evaluate((s) => localStorage.setItem(s, JSON.stringify({ rolle: 'parent', bis: Date.now() - 1 })), SPEICHER);
    await b.page.reload();
    await b.frage();
    pruefe('Abgelaufen: danach ist nichts ausgewählt', !(await b.rolle(/Elternteil/).isChecked()) && await b.knopf('Weiter').isDisabled());
    await b.ctx.close();
  });

  const hinweis = 'Hier fehlt noch dein Passwort.';
  const fokus = (b) => b.page.evaluate(() => document.activeElement?.id);
  await lauf('Passwort Eltern', async () => {
    const b = await besuch();
    await b.rolle(/Ich bin Elternteil/).click();
    const feld = b.page.locator('#password-signup');
    pruefe('Passwort Eltern: Platzhalter', (await feld.getAttribute('placeholder')) === 'Passwort ausdenken' && await b.page.getByText('Mindestens 6 Zeichen').isVisible());
    await b.knopf('Konto erstellen').click();
    pruefe('Passwort Eltern: fehlt mehr, bleibt es beim ersten leeren Feld', (await fokus(b)) === 'name' && (await b.page.getByText(hinweis).count()) === 0);
    await b.page.locator('#name').fill('Anna');
    await b.page.locator('#email-signup').fill('anna@example.org');
    await b.knopf('Konto erstellen').click();
    await b.page.getByText(hinweis).waitFor({ timeout: 5000 });
    pruefe('Passwort Eltern: fehlt nur das Passwort, Hinweis und Fokus', (await fokus(b)) === 'password-signup');
    await b.bild('5-passwort');
    await feld.fill('g');
    pruefe('Passwort Eltern: Hinweis geht beim Tippen weg', (await b.page.getByText(hinweis).count()) === 0);
    await b.page.waitForTimeout(500);
    pruefe('Passwort Eltern: Fehler wird weiter gezählt', b.ereignisse.some((e) => e.event_name === 'sign_up_error' && e.properties.fehler === 'pflichtfeld_leer:password-signup'));
    await b.ctx.close();
  });
  await lauf('Passwort Kind', async () => {
    const b = await besuch();
    await b.rolle(/Ich bin ein Kind/).click();
    await b.knopf(/Ohne E-Mail/).click();
    await b.page.locator('#name').fill('Mia');
    await b.page.locator('#username').fill('mia_3');
    pruefe('Passwort Kind: Platzhalter', (await b.page.locator('#password-signup-nomail').getAttribute('placeholder')) === 'Passwort ausdenken');
    await b.knopf('Konto erstellen').click();
    await b.page.getByText(hinweis).waitFor({ timeout: 5000 });
    pruefe('Passwort Kind: Hinweis und Fokus', (await fokus(b)) === 'password-signup-nomail');
    await b.ctx.close();
  });
} catch (e) {
  pruefe('Ablauf', false, e.message);
} finally {
  await browser.close();
  vorschau.kill();
}
if (fehler) { console.error(`${fehler} Fehler`); process.exit(1); }
