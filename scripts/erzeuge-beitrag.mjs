/**
 * Erzeugt einen Beitrag fuer Facebook und Instagram aus einer JSON-Datei.
 *
 *   npm run social:beitrag -- beitrag.json              prueft und erzeugt
 *   npm run social:beitrag -- beitrag.json --pruefen    prueft nur
 *
 * Ergebnis in werbung/ausgabe/<schluessel>/: 1.jpg, 2.jpg … oder video.mp4 mit
 * titel.jpg. Verstoesst der Text gegen scripts/lib/beitrag-regeln.mjs, entsteht
 * nichts. Aufbau der JSON-Datei: werbung/social/README.md.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ladeTs, pruefeBeitrag } from './lib/beitrag-regeln.mjs';
import { blaetter, toene } from './lib/beitrag-vorlagen.mjs';
import { starteBrowser } from './lib/karte.mjs';

const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FPS = 30;
const RATE = 48000;

/** Eigene Toene (keine fremde Musik): Ticken, Blase, Dreiklang. */
function tonspur(datei, sekunden, ereignisse) {
  const n = Math.round(sekunden * RATE);
  const spur = new Float32Array(n);
  const ton = (ab, hz, dauer, laut) => {
    const start = Math.round(ab * RATE);
    for (let i = 0; i < dauer * RATE && start + i < n; i++) {
      const t = i / RATE;
      spur[start + i] += Math.sin(2 * Math.PI * hz * t) * Math.exp((-6 * t) / dauer) * Math.min(1, t * 400) * laut;
    }
  };
  /** Papier: kurzes, weiches Rauschen. */
  const rascheln = (ab) => {
    const start = Math.round(ab * RATE); let tief = 0; let zufall = 1;
    for (let i = 0; i < 0.16 * RATE && start + i < n; i++) {
      zufall = (zufall * 48271) % 2147483647; tief += ((zufall / 1073741823.5 - 1) - tief) * 0.35;
      spur[start + i] += tief * Math.sin((Math.PI * i) / (0.16 * RATE)) * 0.3;
    }
  };
  for (const { t, art } of ereignisse) {
    if (art === 'tick') { ton(t, 1250, 0.05, 0.22); ton(t, 620, 0.07, 0.16); }
    if (art === 'blase') { ton(t, 540, 0.12, 0.2); ton(t + 0.05, 810, 0.14, 0.18); }
    if (art === 'papier') rascheln(t);
    if (art === 'geschafft') [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => ton(t + i * 0.09, hz, 0.7, 0.2));
  }
  const puffer = Buffer.alloc(44 + n * 2);
  puffer.write('RIFF', 0); puffer.writeUInt32LE(36 + n * 2, 4); puffer.write('WAVEfmt ', 8);
  puffer.writeUInt32LE(16, 16); puffer.writeUInt16LE(1, 20); puffer.writeUInt16LE(1, 22);
  puffer.writeUInt32LE(RATE, 24); puffer.writeUInt32LE(RATE * 2, 28); puffer.writeUInt16LE(2, 32); puffer.writeUInt16LE(16, 34);
  puffer.write('data', 36); puffer.writeUInt32LE(n * 2, 40);
  spur.forEach((x, i) => puffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32000), 44 + i * 2));
  writeFileSync(datei, puffer);
}

const [pfad, ...schalter] = process.argv.slice(2);
if (!pfad) { console.error('Nutzung: npm run social:beitrag -- beitrag.json [--pruefen]'); process.exit(2); }
const beitrag = JSON.parse(readFileSync(pfad, 'utf8'));
const { pruefeMotiv } = await ladeTs('supabase/functions/_shared/ad-rules.ts');
const { fehler, hinweise } = pruefeBeitrag(beitrag, pruefeMotiv);
for (const h of hinweise) console.error(`Hinweis: ${h}`);
for (const f of fehler) console.error(`Fehler: ${f}`);
if (fehler.length) process.exit(1);
if (schalter.includes('--pruefen')) { console.error('In Ordnung.'); process.exit(0); }

const ziel = resolve('werbung/ausgabe', beitrag.schluessel);
mkdirSync(ziel, { recursive: true });
const formen = await ladeTs('src/components/klecksi/formen.ts');
const falten = await ladeTs('src/lib/falten.ts');
const dateien = [];
const browser = await starteBrowser();
try {
  for (const [nr, blatt] of blaetter(beitrag, formen, falten).entries()) {
    const seite = await browser.newPage({ viewport: { width: blatt.groesse.breite, height: blatt.groesse.hoehe }, deviceScaleFactor: 1 });
    seite.on('pageerror', (e) => { throw e; });
    await seite.setContent(blatt.html, { waitUntil: 'load' });
    await seite.evaluate(() => window.bereit);
    // Text, der trotz Verkleinern nicht passt, darf nicht online gehen.
    const zuLang = await seite.evaluate(() => [...document.querySelectorAll('[data-hoehe]')].filter((e) => e.scrollHeight > Number(e.dataset.hoehe) + 2).map((e) => e.textContent.trim().slice(0, 60)));
    if (zuLang.length) throw new Error(`Text passt nicht: ${zuLang.join(' | ')}`);
    if (!blatt.dauer) {
      await seite.evaluate(() => window.render(1000));
      const datei = join(ziel, `${nr + 1}.jpg`);
      await seite.screenshot({ path: datei, type: 'jpeg', quality: 90 });
      dateien.push(datei);
    } else {
      const bilder = mkdtempSync(join(tmpdir(), 'lernzeit-reel-'));
      try {
        const anzahl = Math.round(blatt.dauer * FPS);
        for (let i = 0; i < anzahl; i++) {
          await seite.evaluate((t) => window.render(t), i / FPS);
          await seite.screenshot({ path: join(bilder, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 94 });
        }
        tonspur(join(bilder, 'ton.wav'), blatt.dauer, toene(beitrag, falten));
        const datei = join(ziel, 'video.mp4');
        execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(bilder, '%04d.jpg'), '-i', join(bilder, 'ton.wav'),
          '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
          '-shortest', '-movflags', '+faststart', datei], { stdio: 'inherit' });
        // Titelbild: beim Raetsel die offene Frage, sonst das fertige Bild.
        await seite.evaluate((t) => window.render(t), { raetsel: 1.2, suchbild: 1.2, streichholz: 1.2, taeuschung: 1.2, zaehlen: 1.2, haende: 4.6 }[beitrag.vorlage] ?? 1000);
        await seite.screenshot({ path: join(ziel, 'titel.jpg'), type: 'jpeg', quality: 90 });
        dateien.push(datei, join(ziel, 'titel.jpg'));
      } finally {
        rmSync(bilder, { recursive: true, force: true });
      }
    }
    await seite.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ schluessel: beitrag.schluessel, dateien: dateien.map((d) => ({ datei: d, kb: Math.round(statSync(d).size / 1024) })) }, null, 2));
