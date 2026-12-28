/**
 * Nach „Prüfen“ steht die Antwort fest (28.12.2026):
 *
 *   npm run build && npm run test:antwort-sperre
 *
 * Bis dahin ließ sich die Antwort ändern, solange „Wird geprüft …“ lief (1–5 Sekunden, und nur bei
 * falschen Antworten). „Erklärung“ bewertete dann die geänderte Antwort: Zeit wurde gutgeschrieben und
 * die Aufgabe als „falsche Lösung“ gemeldet, obwohl Antwort und Lösung gleich waren.
 *
 * Spielt eine Runde mit Beispieldaten (scripts/lib/supabase-attrappe.mjs, kein Zugriff auf die Datenbank).
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { KIND, beispieldaten, beantworte } from './lib/supabase-attrappe.mjs';

const ADRESSE = 'https://lernzeit.app';
const LOKAL = 'http://127.0.0.1:4177';
const vorschau = spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4177', '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
let fehler = 0;
const pruefe = (name, ok, info = '') => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${name}${info !== '' ? ` — ${info}` : ''}`); if (!ok) fehler++; };

// Verschiedene Sätze: Der Vorlader verwirft Aufgaben, die sich nur in den Zahlen unterscheiden
const AUFGABEN = [
  { questionText: 'Wie viel ist 7 · 8?', questionType: 'MULTIPLE_CHOICE', options: ['54', '56', '64', '48'], correctAnswer: 1 },
  { questionText: 'In einem Karton liegen 40 Stifte. Wie viele Stifte sind in 30 Kartons?', questionType: 'FREETEXT', correctAnswer: { value: '1200' } },
  { questionText: 'Wie heißt ein Stoff aus mehreren Reinstoffen?', questionType: 'FREETEXT', correctAnswer: { value: 'Gemisch' } },
  { questionText: 'Addiere die Zahlen 450 und 230.', questionType: 'FREETEXT', correctAnswer: { value: '158' } },
  { questionText: 'Welche Zahl kommt nach 699?', questionType: 'MULTIPLE_CHOICE', options: ['698', '700', '710', '609'], correctAnswer: 1 },
];

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${LOKAL}/`)).ok) break; } catch { /* noch nicht */ }
    if (i > 40) throw new Error('Die Vorschau startet nicht. Ist die App gebaut (npm run build)?');
    await new Promise((r) => setTimeout(r, 500));
  }
  const d = beispieldaten();
  d.ich = KIND;
  d.nutzer = { id: KIND, aud: 'authenticated', role: 'authenticated', email: 'mia@example.org', email_confirmed_at: '2026-09-01T10:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: { role: 'child' }, created_at: '2026-09-01T10:00:00Z' };
  const sitzung = { access_token: 'probe', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 36000, refresh_token: 'probe', user: d.nutzer };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctx.addInitScript(([s, id]) => {
    localStorage.setItem('sb-fsmgynpdfxkaiiuguqyr-auth-token', JSON.stringify(s));
    localStorage.setItem(`lernzeit_onboarding_${id}`, 'true');
    localStorage.setItem(`lernzeit_role_confirmed_${id}`, 'true');
  }, [sitzung, KIND]);
  await ctx.route(`${ADRESSE}/**`, async (r) => {
    const u = new URL(r.request().url());
    const a = await fetch(`${LOKAL}${u.pathname}${u.search}`);
    return r.fulfill({ status: a.status, contentType: a.headers.get('content-type') ?? undefined, body: Buffer.from(await a.arrayBuffer()) });
  });

  const meldungen = [];
  const erklaerungen = [];
  const runden = [];
  let nr = 0;
  await ctx.route(/supabase\.co/, async (r) => {
    const q = r.request();
    const pfad = new URL(q.url()).pathname;
    const antworte = (body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (q.method() === 'POST') {
      let k = {}; try { k = JSON.parse(q.postData() || '{}'); } catch { /* leer */ }
      if (pfad.endsWith('/ai-question-generator')) {
        const a = AUFGABEN[nr % AUFGABEN.length];
        return antworte({ success: true, question: { id: `f${nr++}`, grade: 3, subject: 'math', difficulty: 'easy', hint: '', createdAt: new Date().toISOString(), ...a } });
      }
      if (pfad.endsWith('/validate-answer')) {
        await new Promise((w) => setTimeout(w, 2500)); // so lange „Wird geprüft …“
        return antworte({ accepted: false, verdict: 'unclear', reason: 'Parse error' });
      }
      if (pfad.endsWith('/ai-explain')) {
        erklaerungen.push(k);
        const verdict = k.userAnswer === '680' ? 'user_correct'
          : [k.correctAnswer, 'Stoffgemisch'].includes(k.userAnswer) ? 'both_correct' : 'stated_correct';
        return antworte({ success: true, explanation: 'So geht das.', verdict, verifiedCorrectAnswer: k.correctAnswer });
      }
      if (pfad.endsWith('/question_feedback')) meldungen.push(...[].concat(k));
      if (pfad.endsWith('/game_sessions')) runden.push(...[].concat(k));
    }
    return beantworte(r, d);
  });
  await ctx.route(/onesignal|googletagmanager|google-analytics|facebook|stripe|cloudflare|turnstile|revenuecat/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.routeWebSocket(/realtime/, () => { /* nie verbinden */ });
  await page.goto(`${ADRESSE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'Lernen starten' }).click();
  await page.getByText('Mathe', { exact: true }).first().click();

  const knopf = (name, exakt = true) => page.getByRole('button', { name, exact: exakt }).first();
  // Tippt wie ein Finger: ohne zu warten, ob das Element bedienbar ist
  const tippe = (ort) => ort.click({ force: true, timeout: 1000 }).catch(() => {});
  const tippeZahl = async (zahl) => { for (const z of zahl) await knopf(z).click(); };
  const wirdGeprueft = () => page.getByText('Wird geprüft …').waitFor({ timeout: 5000 });
  const ergebnis = () => page.getByRole('button', { name: /Weiter|Fertig/ }).last().waitFor({ timeout: 8000 });
  const erklaeren = async () => {
    const vorher = erklaerungen.length;
    await page.getByRole('button', { name: 'Erklärung' }).click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(700);
    return erklaerungen.slice(vorher)[0]?.userAnswer;
  };
  const richtig = () => page.getByText('Richtig!', { exact: true }).count();

  for (let i = 0; i < AUFGABEN.length; i++) {
    const text = (await page.locator('h1.frage-text').innerText({ timeout: 15000 })).trim();
    const vorher = meldungen.length;
    if (text.includes('7 · 8')) {
      await knopf('54').click();
      await knopf('Prüfen').click();
      await wirdGeprueft();
      pruefe('Auswahl: „Lösung zeigen“ während der Prüfung gesperrt', await knopf('Lösung zeigen').isDisabled());
      await tippe(knopf('56'));
      await ergebnis();
      const gesendet = await erklaeren();
      pruefe('Auswahl: Erklärung bekommt die abgegebene Antwort', gesendet === '54', gesendet);
      pruefe('Auswahl: bleibt falsch, keine Meldung', (await richtig()) === 0 && meldungen.length === vorher, `${meldungen.length - vorher} Meldungen`);
    } else if (text.includes('Karton')) {
      await tippeZahl('12000');
      await knopf('Prüfen').click();
      await wirdGeprueft();
      await tippe(page.getByRole('button', { name: /löschen|zurück/i }).last());
      await ergebnis();
      const gesendet = await erklaeren();
      pruefe('Zahl: Erklärung bekommt die abgegebene Antwort', gesendet === '12000', gesendet);
      pruefe('Zahl: bleibt falsch, keine Meldung', (await richtig()) === 0 && meldungen.length === vorher, `${meldungen.length - vorher} Meldungen`);
    } else if (text.includes('Reinstoffen')) {
      await page.getByLabel('Deine Antwort').fill('Stoffgemisch');
      await knopf('Prüfen').click();
      await ergebnis();
      await erklaeren();
      pruefe('Synonym: wird gutgeschrieben, aber nicht als falsche Aufgabe gemeldet', (await richtig()) === 1 && meldungen.length === vorher, `${meldungen.length - vorher} Meldungen`);
    } else if (text.includes('450')) {
      await tippeZahl('680');
      await knopf('Prüfen').click();
      await ergebnis();
      await erklaeren();
      const neu = meldungen.slice(vorher);
      pruefe('Falsche Lösung: gutgeschrieben und einmal gemeldet', (await richtig()) === 1 && neu.length === 1 && neu[0].feedback_type === 'wrong_answer', `${neu.length} Meldungen`);
    } else {
      await page.waitForTimeout(3100); // sonst legt sich „Blitzschnell!“ über die Knöpfe
      await knopf('700').click();
      await knopf('Prüfen').click();
      await ergebnis();
      pruefe('Richtige Antwort: sofort richtig', (await richtig()) === 1);
    }
    await page.getByRole('button', { name: /Weiter|Fertig/ }).last().click();
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(1500);
  const r = runden[0] ?? {};
  pruefe('Runde: 3 von 5 richtig, Zeit genau einmal je richtiger Aufgabe', r.correct_answers === 3 && r.time_earned === 90, `${r.correct_answers} richtig, ${r.time_earned} s`);
  console.log(fehler ? `\n${fehler} Prüfung(en) fehlgeschlagen.` : '\nAlle Prüfungen bestanden.');
  process.exitCode = fehler ? 1 : 0;
} finally {
  await browser.close();
  vorschau.kill();
}
