/** Aufgaben der Proberunde (src/data/demoQuestions.ts) für Tests und Aufnahmen laden. */
import * as esbuild from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const gebaut = new Map();
/** `frisch`: eigene Kopie des Moduls mit leerem Gedächtnis (Runden merken sich, was schon dran war) */
export async function ladeModul(datei, frisch = 0) {
  if (!gebaut.has(datei) || !frisch) {
    const aus = join(await mkdtemp(join(tmpdir(), 'lernzeit-modul-')), 'modul.mjs');
    await esbuild.build({ entryPoints: [datei], bundle: true, format: 'esm', outfile: aus, logLevel: 'error', alias: { '@': './src' } });
    gebaut.set(datei, aus);
  }
  return import(`${gebaut.get(datei)}?${frisch}`);
}

/**
 * Ersetzt Math.random durch eine feste Zahlenfolge; läuft in Node und mit page.evaluate im Browser. Die Folge beginnt
 * nach jeder Unterbrechung neu, damit andere Stellen der App, die auch würfeln, die Runde nicht verschieben.
 */
export function festerZufall(startwert) {
  let s = null;
  Math.random = () => {
    if (s === null) { s = startwert; queueMicrotask(() => { s = null; }); }
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Startwert für `festerZufall`, mit dem die erste Runde so aussieht, wie `passt(runde)` es will. Runden sind sonst
 * zufällig; für Aufnahmen soll immer dieselbe Aufgabe im ersten Bild stehen.
 */
export async function startwertFuerRunde(klasse, fach, passt) {
  const echt = Math.random;
  try {
    for (let i = 1; i < 5000; i++) {
      const { getDemoQuestions } = await ladeModul('src/data/demoQuestions.ts', i);
      festerZufall(i);
      const runde = getDemoQuestions(klasse, fach, 5);
      Math.random = echt;
      if (passt(runde)) return i;
    }
  } finally { Math.random = echt; }
  throw new Error('Keine Runde passt zur Aufnahme.');
}

/** { Aufgabentext: Lösung } für eine Klasse */
export async function demoAntworten(klasse, fach = 'math') {
  const { demoVorrat } = await ladeModul('src/data/demoQuestions.ts');
  return Object.fromEntries(demoVorrat(klasse, fach).map((a) => [a.text, a.loesung]));
}
