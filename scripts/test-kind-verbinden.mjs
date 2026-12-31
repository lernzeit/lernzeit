/**
 * Kind verbinden direkt nach der Registrierung (31.12.2026): beide Wege vom neuen Elternkonto bis zur ersten Runde des Kindes.
 *
 *   npm run build && npm run test:kind-verbinden
 *
 * Kein Zugriff auf die Datenbank: Anmeldung, Codes und Verknüpfung beantwortet der kleine Server unten, alles andere
 * scripts/lib/supabase-attrappe.mjs. Er prüft, was auch der echte prüft: Einwilligung am Code, einlösen darf nur das Kind selbst.
 * Mit BILDER=<ordner> entstehen Bildschirmfotos. Gezählt werden Tipps auf Knöpfe, Haken und Auswahl, ausgefüllte Felder extra.
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

const ADRESSE = 'https://lernzeit.app';
const LOKAL = 'http://127.0.0.1:4179';
const ELTERN = '22222222-2222-4222-8222-222222222222';
const KIND = '77777777-7777-4777-8777-777777777777';
const vorschau = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4179', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info !== '' ? ` — ${info}` : ''}`); if (!ok) fehler++; };

const teil = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (id) => `${teil({ alg: 'HS256', typ: 'JWT' })}.${teil({ sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 36000 })}.${teil('unterschrift')}`;
const nutzer = (id, role, email) => ({ id, aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { role }, created_at: new Date().toISOString() });
const sitzung = (n) => ({ access_token: token(n.id), token_type: 'bearer', expires_in: 36000, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: `r-${n.id}`, user: n });

/** Familie ohne Kind samt kleinem Server. */
function welt() {
  const d = beispieldaten();
  for (const t of ['kind_reise_felder', 'kind_reise_seiten', 'kind_freigeschaltet', 'child_subject_visibility', 'learning_plans', 'review_queue',
    'parent_child_relationships', 'child_settings', 'game_sessions', 'kind_hefte', 'kind_sticker']) d[t] = [];
  d.profiles = [{ ...d.profiles[1], id: ELTERN, created_at: new Date().toISOString() }];
  d.invitation_codes = [];
  const w = { d, konten: { [ELTERN]: nutzer(ELTERN, 'parent', 'anna@example.org') }, passwort: {}, ereignisse: [], geteilt: [], abgewiesen: [], einloesenKaputt: 0 };
  w.antworte = (r) => {
    const q = r.request();
    const u = new URL(q.url());
    const pfad = u.pathname;
    let k = {}; try { k = JSON.parse(q.postData() || '{}'); } catch { /* leer */ }
    const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    let ich = null;
    try { ich = JSON.parse(Buffer.from((q.headers().authorization ?? '').split('.')[1], 'base64url').toString()).sub ?? null; } catch { /* nicht angemeldet */ }
    d.ich = ich;
    d.nutzer = w.konten[ich];
    if (q.method() === 'POST' || q.method() === 'DELETE') {
      if (pfad === '/auth/v1/token') {
        const n = Object.values(w.konten).find((x) => x.email === k.email);
        return n && w.passwort[n.id] === k.password ? json(sitzung(n)) : json({ error: 'invalid_grant', error_description: 'Invalid login credentials' }, 400);
      }
      if (pfad.endsWith('/rpc/generate_invitation_code')) return json(String(482913 + d.invitation_codes.length));
      if (pfad.endsWith('/rest/v1/invitation_codes') && q.method() === 'POST') {
        for (const z of [].concat(k)) d.invitation_codes.push({ id: crypto.randomUUID(), child_id: null, is_used: false, created_at: new Date().toISOString(), geteilt_am: null, ...z });
        return json([], 201);
      }
      if (pfad.endsWith('/rpc/einladung_geteilt')) { w.geteilt.push(k.p_code); return json(null); }
      if (pfad.endsWith('/rpc/get_email_by_username')) return json(null);
      if (pfad.endsWith('/confirm-child-account')) {
        w.anlegenVon = ich;
        const c = d.invitation_codes.find((z) => z.code === k.invitationCode && !z.is_used);
        if (!c?.consent_given_at) { w.abgewiesen.push('Konto ohne Einwilligung'); return json({ error: 'Code ungültig' }, 400); }
        if (k.username === 'vergeben') return json({ error: 'Dieser Benutzername ist bereits vergeben.' }, 409);
        w.konten[KIND] = nutzer(KIND, 'child', k.email);
        w.passwort[KIND] = k.password;
        d.profiles.push({ ...d.profiles[0], id: KIND, name: k.name, role: 'child', grade: k.grade, username: k.username });
        return json({ success: true, user_id: KIND });
      }
      if (pfad.endsWith('/rpc/claim_invitation_code')) {
        if (w.einloesenKaputt-- > 0) return json({ success: false, error: 'Der Code konnte nicht eingelöst werden' });
        const c = d.invitation_codes.find((z) => z.code === k.code_to_claim && !z.is_used);
        if (!c || ich !== k.claiming_child_id) { w.abgewiesen.push('Einlösen'); return json({ success: false, error: 'Nicht erlaubt' }); }
        Object.assign(c, { is_used: true, child_id: ich });
        d.parent_child_relationships.push({ id: crypto.randomUUID(), parent_id: c.parent_id, child_id: ich, created_at: new Date().toISOString() });
        return json({ success: true });
      }
      if (pfad.endsWith('/rest/v1/analytics_events')) { w.ereignisse.push(...[].concat(k)); return json([], 201); }
      if (pfad.endsWith('/rest/v1/game_sessions')) { w.runde = { ...[].concat(k)[0], von: ich }; }
    }
    return beantworte(r, d);
  };
  return w;
}

async function geraet(w, { eltern }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block' });
  await ctx.addInitScript(([s]) => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false }); // sonst misst die App nichts
    window.__geteilt = [];
    navigator.share = async (x) => { window.__geteilt.push(x.text); };
    if (s && !localStorage.getItem('probe')) {
      localStorage.setItem('probe', '1');
      localStorage.setItem(`premiumReferralIntroShown:${s.user.id}`, '1');
      localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    }
  }, [eltern ? sitzung(w.konten[ELTERN]) : null]);
  await ctx.route(`${ADRESSE}/**`, async (r) => {
    const u = new URL(r.request().url());
    const a = await fetch(`${LOKAL}${u.pathname}${u.search}`);
    return r.fulfill({ status: a.status, contentType: a.headers.get('content-type') ?? undefined, body: Buffer.from(await a.arrayBuffer()) });
  });
  await ctx.route(/supabase\.co/, (r) => w.antworte(r));
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  const g = { ctx, page, tipps: 0, felder: 0 };
  g.knopf = (name) => page.getByRole('button', { name });
  g.tippe = async (ort) => { await ort.first().click({ timeout: 10000 }); g.tipps++; };
  g.fuelle = async (ort, wert) => { await ort.fill(wert, { timeout: 10000 }); g.felder++; };
  g.bild = async (name) => { if (process.env.BILDER) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.BILDER}/${name}.png`, fullPage: true }); } };
  return g;
}

/** Erklärseiten des Kindes, dann eine Runde mit fünf Aufgaben. */
async function ersteRunde(g, w) {
  const { page } = g;
  for (let i = 0; i < 3; i++) await g.tippe(g.knopf(/^Weiter/));
  await g.tippe(g.knopf(/Los!|Starten/));
  await g.tippe(g.knopf('Lernen starten'));
  await g.tippe(page.getByText('Mathe', { exact: true }));
  for (let i = 0; i < 5; i++) {
    await page.locator('h1.frage-text').waitFor({ timeout: 15000 });
    await page.waitForTimeout(300);
    const text = await page.locator('h1.frage-text').innerText();
    const antwort = { '7 · 8': '56', 347: '350', '125': '203', 699: '700', '36 : 4': '9' };
    const treffer = Object.entries(antwort).find(([s]) => text.includes(s))[1];
    await g.knopf(treffer).first().click();
    await page.getByRole('button', { name: 'Prüfen', exact: true }).click();
    await page.getByRole('button', { name: /Weiter|Fertig/ }).last().click({ timeout: 10000 });
    await page.waitForTimeout(500);
  }
  for (let i = 0; i < 40 && !w.runde; i++) await page.waitForTimeout(250);
  return w.runde;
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

  await lauf('Eigenes Gerät', async () => {
    const w = welt();
    const g = await geraet(w, { eltern: true });
    await g.page.goto(`${ADRESSE}/`);
    await g.page.getByRole('heading', { name: 'Wo lernt dein Kind?' }).waitFor({ timeout: 15000 });
    pruefe('Eigenes Gerät: erste Frage statt Erklärseiten', (await g.page.getByText('Willkommen bei LernZeit').count()) === 0);
    await g.bild('1-wahl');
    await g.tippe(g.knopf(/eigenen Handy/));
    pruefe('Eigenes Gerät: ohne Einwilligung kein Code', await g.knopf('Einladung senden').isDisabled());
    await g.bild('2-eigenes');
    await g.tippe(g.page.getByRole('checkbox'));
    await g.tippe(g.knopf('Einladung senden'));
    const tippsEinladung = g.tipps;
    await g.page.getByRole('img', { name: /QR-Code/ }).waitFor();
    await g.page.waitForTimeout(400);
    const geteilt = await g.page.evaluate(() => window.__geteilt);
    const link = geteilt[0]?.match(/https:\S+/)?.[0];
    const code = w.d.invitation_codes[0];
    pruefe('Eigenes Gerät: Teilen-Menü öffnet sofort, mit Link', geteilt.length === 1 && link === `${ADRESSE}/start?code=${code.code}`, link);
    pruefe('Eigenes Gerät: Code mit Einwilligung, 7 Tage gültig', !!code.consent_given_at && Math.round((Date.parse(code.expires_at) - Date.now()) / 864e5) === 7);
    pruefe('Eigenes Gerät: Server weiß, dass geteilt wurde', w.geteilt.join() === code.code);
    await g.bild('3-eingeladen');

    const k = await geraet(w, { eltern: false });
    await k.page.goto(link);
    await k.fuelle(k.page.locator('#name'), 'Mia');
    await k.page.getByRole('combobox').or(k.page.locator('select')).first().selectOption('3');
    k.tipps++;
    if (!(await k.page.locator('#username').count())) await k.tippe(k.knopf(/Ohne E-Mail/));
    await k.fuelle(k.page.locator('#username'), 'mia_3');
    await k.fuelle(k.page.locator('#password-signup-nomail'), 'geheim1');
    await k.tippe(k.knopf(/Konto erstellen/));
    const runde = await ersteRunde(k, w);
    pruefe('Eigenes Gerät: Kind verbunden und erste Runde gespielt', runde?.von === KIND && w.d.parent_child_relationships.length === 1);

    await g.tippe(g.knopf('Zur Übersicht'));
    await g.page.getByText('Heute gelernt').waitFor();
    pruefe('Eigenes Gerät: Übersicht zeigt das Kind', (await g.page.getByText('Mia').count()) > 0);
    console.log(`     Tipps Elternteil bis zur Einladung: ${tippsEinladung}, Kind bis zum Rundenstart: ${k.tipps} (und ${k.felder} Felder)`);
    pruefe('Eigenes Gerät: Ereignis verbinden_weg', w.ereignisse.some((e) => e.event_name === 'verbinden_weg' && e.properties?.weg === 'eigenes_geraet'));
    await g.ctx.close(); await k.ctx.close();
  });

  await lauf('Dieses Gerät', async () => {
    const w = welt();
    w.einloesenKaputt = 1;
    const g = await geraet(w, { eltern: true });
    const { page } = g;
    await page.goto(`${ADRESSE}/`);
    await g.tippe(g.knopf(/Auf diesem Gerät/));
    await g.tippe(page.getByRole('checkbox'));
    await g.knopf('Konto anlegen').click();
    pruefe('Dieses Gerät: leere Angaben werden erklärt, kein Code verbraucht', (await page.getByRole('alert').innerText()) === 'Wie heißt dein Kind?' && w.d.invitation_codes.length === 0);
    await g.fuelle(page.getByLabel('Name', { exact: true }), 'Mia');
    await page.getByLabel('Klasse').selectOption('3'); g.tipps++;
    await page.getByLabel('Benutzername').fill('vergeben');
    await g.fuelle(page.getByLabel('Passwort'), 'geheim1');
    await g.bild('4-dieses');
    await g.knopf('Konto anlegen').click();
    await page.getByText('Dieser Benutzername ist bereits vergeben.').waitFor();
    await g.fuelle(page.getByLabel('Benutzername'), 'mia_3');
    await g.tippe(g.knopf('Konto anlegen'));
    await page.getByText('noch nicht verbunden').waitFor();
    pruefe('Dieses Gerät: Verbinden scheitert → Konto bleibt, neuer Versuch', w.d.parent_child_relationships.length === 0 && await page.getByLabel('Benutzername').isDisabled());
    await g.knopf('Verbinden').click();
    await page.getByRole('heading', { name: 'Mia ist mit dir verbunden' }).waitFor();
    pruefe('Dieses Gerät: angelegt mit Eltern-Sitzung, eingelöst vom Kind', w.anlegenVon === ELTERN && w.d.parent_child_relationships[0]?.child_id === KIND && !w.abgewiesen.length, w.abgewiesen.join());
    pruefe('Dieses Gerät: bis zur Übergabe bleibt das Elternteil angemeldet',
      (await page.evaluate(() => JSON.parse(localStorage.getItem('sb-fsmgynpdfxkaiiuguqyr-auth-token')).user.id)) === ELTERN);
    await g.bild('5-verbunden');
    await g.tippe(g.knopf('Jetzt an dein Kind übergeben'));
    await page.waitForURL(`${ADRESSE}/`);
    const tippsUebergabe = g.tipps;
    await g.knopf(/^Weiter/).waitFor();
    await g.bild('8-uebergeben');
    pruefe('Dieses Gerät: vom Elternkonto ist keine Sitzung übrig', (await page.evaluate(() => JSON.stringify(localStorage))).includes('anna@example.org') === false);
    const runde = await ersteRunde(g, w);
    pruefe('Dieses Gerät: Kind angemeldet und erste Runde gespielt', runde?.von === KIND);
    console.log(`     Tipps bis zur Übergabe: ${tippsUebergabe} (und 3 Felder), bis zum Rundenstart: ${g.tipps}`);
    await g.ctx.close();
  });

  await lauf('Später', async () => {
    const w = welt();
    const g = await geraet(w, { eltern: true });
    await g.page.goto(`${ADRESSE}/`);
    await g.tippe(g.knopf('Später'));
    await g.page.getByText('Schritt 1 von 3: Kind verbinden').waitFor();
    pruefe('Später: Übersicht mit Karte', true);
    await g.bild('6-spaeter');
    await g.page.getByRole('tab', { name: 'Konto' }).click();
    await g.knopf(/^Hilfe/).click();
    pruefe('Später: Erklärseiten unter Hilfe', await g.page.getByText('Willkommen bei LernZeit!').isVisible());
    await g.bild('7-hilfe');
    await g.knopf('Überspringen').click();
    await g.page.getByRole('tab', { name: 'Heute' }).click();
    await g.knopf('Kind verbinden').click();
    pruefe('Später: Karte führt zurück zur Frage', await g.page.getByRole('heading', { name: 'Wo lernt dein Kind?' }).isVisible());
    await g.page.waitForTimeout(500);
    pruefe('Später: Ereignis verbinden_weg', w.ereignisse.some((e) => e.event_name === 'verbinden_weg' && e.properties?.weg === 'spaeter'));
    await g.ctx.close();
  });
} catch (e) {
  pruefe('Ablauf', false, e.message);
} finally {
  await browser.close();
  vorschau.kill();
}
if (fehler) { console.error(`${fehler} Fehler`); process.exit(1); }
