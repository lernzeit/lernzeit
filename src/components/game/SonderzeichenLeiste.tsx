import { useEffect, useRef, useState, type RefObject } from 'react';
import { FRANZOESISCHE_ZEICHEN } from '@/lib/franzoesisch';

/**
 * Tasten für é, ç, œ … unter der Aufgabe (Französisch, 22.12.2026): Auf einer deutschen Tastatur sind sie nur über
 * langes Drücken oder gar nicht zu finden. Getippt wird in das zuletzt benutzte Textfeld innerhalb von `bereich`,
 * an der Stelle des Cursors; die Bildschirmtastatur bleibt dabei offen.
 */
export function SonderzeichenLeiste({ bereich }: { bereich: RefObject<HTMLElement> }) {
  const zuletzt = useRef<HTMLInputElement | null>(null);
  const [gross, setGross] = useState(false);

  useEffect(() => {
    const el = bereich.current;
    if (!el) return;
    const merken = (e: FocusEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') zuletzt.current = e.target;
    };
    el.addEventListener('focusin', merken);
    return () => el.removeEventListener('focusin', merken);
  }, [bereich]);

  const einfuegen = (zeichen: string) => {
    const gemerkt = zuletzt.current;
    const feld = gemerkt?.isConnected && !gemerkt.disabled
      ? gemerkt
      : bereich.current?.querySelector<HTMLInputElement>('input[type="text"]:not(:disabled)');
    if (!feld) return;
    const von = feld.selectionStart ?? feld.value.length;
    const bis = feld.selectionEnd ?? von;
    // React merkt sich den Wert am Element: über den Setter des Prototyps setzen, sonst bleibt onChange aus.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      ?.call(feld, feld.value.slice(0, von) + zeichen + feld.value.slice(bis));
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    feld.focus({ preventScroll: true });
    const neu = von + zeichen.length;
    feld.setSelectionRange(neu, neu);
    setGross(false);
  };

  const taste = 'grid h-11 place-items-center rounded-xl bg-card text-lg font-bold text-tinte ring-1 ring-inset ring-karo transition-colors hover:bg-muted active:bg-primary/10';

  return (
    <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Französische Sonderzeichen">
      {/* preventDefault: sonst verliert das Textfeld den Fokus und die Tastatur geht zu */}
      <button
        type="button"
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setGross((g) => !g)}
        aria-pressed={gross}
        aria-label="Großbuchstaben"
        className={`${taste} ${gross ? 'bg-primary/10 text-primary ring-primary' : ''}`}
      >
        ⇧
      </button>
      {FRANZOESISCHE_ZEICHEN.map((z) => {
        const zeichen = gross ? z.toUpperCase() : z;
        return (
          <button
            key={z}
            type="button"
            lang="fr"
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => einfuegen(zeichen)}
            aria-label={z === "'" ? 'Apostroph' : zeichen}
            className={taste}
          >
            {z === "'" ? '’' : zeichen}
          </button>
        );
      })}
    </div>
  );
}
