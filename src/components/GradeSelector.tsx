import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DemoFach } from '@/data/demoQuestions';

interface GradeSelectorProps {
  onStart: (klasse: number, fach: DemoFach) => void;
}

const FAECHER: { id: DemoFach; name: string }[] = [
  { id: 'math', name: 'Mathe' },
  { id: 'german', name: 'Deutsch' },
];

const JUNG = [1, 2, 3, 4];
// Was in der Proberunde drankommt (src/data/demoMathe.ts, demoDeutsch.ts)
const AELTER: { klasse: number; stoff: Record<DemoFach, string> }[] = [
  { klasse: 5, stoff: { math: 'Rechenregeln, Flächen, Einheiten', german: 'Wortarten, Zeiten, Kommas' } },
  { klasse: 6, stoff: { math: 'Brüche und Dezimalzahlen', german: 'Satzglieder, das und dass' } },
  { klasse: 7, stoff: { math: 'Prozente, Gleichungen, Winkel', german: 'Passiv, Konjunktiv, Stilmittel' } },
  { klasse: 8, stoff: { math: 'Terme und lineare Funktionen', german: 'Indirekte Rede, Nebensätze' } },
  { klasse: 9, stoff: { math: 'Wurzeln, Pythagoras, Parabeln', german: 'Argumente, Gedichte, Drama' } },
  { klasse: 10, stoff: { math: 'Potenzen, Logarithmus, Sinus', german: 'Epochen, Erörterung, Stilmittel' } },
];

/**
 * Start der Proberunde: Fach steht auf Mathe, ein Tipp auf die Klasse startet fünf Aufgaben (02.01.2027). Vorher
 * folgte noch die Fachauswahl der App.
 */
export function GradeSelector({ onStart }: GradeSelectorProps) {
  const [fach, setFach] = useState<DemoFach>('math');
  return (
    <div className="min-h-[100dvh] bg-background pt-safe-top pb-safe-bottom">
      <div className="mx-auto w-full max-w-2xl px-4 pb-12 pt-3">
        <Link
          to="/start"
          className="-ml-2 inline-flex h-11 items-center gap-1 rounded-full pl-1 pr-4 text-[0.9375rem] font-bold text-tinte transition-colors hover:bg-muted"
        >
          <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
          Zur Startseite
        </Link>

        <h1 className="mt-4 text-[2rem] font-extrabold leading-tight sm:text-[2.5rem]">In welche Klasse gehst du?</h1>
        <p className="mt-2 max-w-md text-muted-foreground">Tippe auf deine Klasse. Dann kommen fünf Aufgaben, ganz ohne Anmeldung.</p>

        <div role="radiogroup" aria-label="Fach" className="mt-6 grid h-12 max-w-sm grid-cols-2 rounded-full bg-muted p-1">
          {FAECHER.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={fach === f.id}
              onClick={() => setFach(f.id)}
              className={cn(
                'rounded-full text-base font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                fach === f.id ? 'bg-card text-tinte shadow-sm' : 'text-muted-foreground',
              )}
            >
              {f.name}
            </button>
          ))}
        </div>

        <section aria-labelledby="grundschule" className="mt-8">
          <h2 id="grundschule" className="mb-3 text-base font-extrabold">Grundschule, Klasse 1 – 4</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {JUNG.map((klasse) => (
              <li key={klasse}>
                <button
                  type="button"
                  onClick={() => onStart(klasse, fach)}
                  aria-label={`Klasse ${klasse}`}
                  className="heft-karo flex aspect-square w-full flex-col items-center justify-center rounded-[24px] bg-card ring-1 ring-inset ring-karo transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="text-sm font-bold text-muted-foreground">Klasse</span>
                  <span className="tabular text-[3.5rem] font-extrabold leading-none text-tinte">{klasse}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="weiterfuehrend" className="mt-8">
          <h2 id="weiterfuehrend" className="mb-3 text-base font-extrabold">Weiterführende Schule, Klasse 5 – 10</h2>
          <ul className="divide-y divide-karo rounded-[20px] bg-card ring-1 ring-inset ring-karo">
            {AELTER.map(({ klasse, stoff }) => (
              <li key={klasse}>
                <button
                  type="button"
                  onClick={() => onStart(klasse, fach)}
                  aria-label={`Klasse ${klasse}`}
                  className="flex w-full items-center gap-4 px-4 py-3 text-left"
                >
                  <span className="tabular grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-muted text-xl font-extrabold text-tinte">{klasse}</span>
                  <span className="min-w-0">
                    <span className="block font-bold text-tinte">Klasse {klasse}</span>
                    <span className="block truncate text-sm text-muted-foreground">{stoff[fach]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
