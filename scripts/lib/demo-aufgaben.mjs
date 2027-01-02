/** Aufgaben der Proberunde (src/data/demoQuestions.ts) für Tests und Aufnahmen laden. */
import * as esbuild from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function ladeModul(datei) {
  const aus = join(await mkdtemp(join(tmpdir(), 'lernzeit-modul-')), 'modul.mjs');
  await esbuild.build({ entryPoints: [datei], bundle: true, format: 'esm', outfile: aus, logLevel: 'error', alias: { '@': './src' } });
  return import(aus);
}

/** { Aufgabentext: Lösung } für eine Klasse */
export async function demoAntworten(klasse, fach = 'math') {
  const { demoVorrat } = await ladeModul('src/data/demoQuestions.ts');
  return Object.fromEntries(demoVorrat(klasse, fach).map((a) => [a.text, a.loesung]));
}
