import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { ANFRAGEN_GEAENDERT, erledigtFehler, fuerHeute, ladeAbmachungen, type Abmachung } from '@/lib/abgemacht';

/**
 * Aufgaben der Eltern auf dem Kind-Start (02.01.2027). „Erledigt“ stellt eine normale Anfrage, die Eltern genehmigen wie immer.
 * Lässt sich die Liste nicht laden, bleibt der letzte Stand stehen; ohne einen fehlt der Abschnitt.
 */
export function AbgemachtListe({ kindId }: { kindId: string }) {
  const [liste, setListe] = useState<Abmachung[]>([]);
  const [sendet, setSendet] = useState<string | null>(null);

  const laden = useCallback(async () => {
    const d = await ladeAbmachungen(kindId);
    if (d) setListe(d.abmachungen);
  }, [kindId]);

  useEffect(() => {
    void laden();
    // Antwort der Eltern, und neuer Tag oder neue Abmachung beim Zurückkommen in die App
    const neu = () => { if (document.visibilityState === 'visible') void laden(); };
    window.addEventListener(ANFRAGEN_GEAENDERT, neu);
    document.addEventListener('visibilitychange', neu);
    return () => {
      window.removeEventListener(ANFRAGEN_GEAENDERT, neu);
      document.removeEventListener('visibilitychange', neu);
    };
  }, [laden]);

  const erledigt = async (a: Abmachung) => {
    setSendet(a.id);
    const { data, error } = await supabase.rpc('abmachung_erledigt', { p_id: a.id });
    const d = error ? null : (data as { ok?: boolean; minuten?: number; grund?: string } | null);
    if (d?.ok) {
      const minuten = d.minuten ?? a.minuten;
      toast.success('Deine Eltern wissen Bescheid.', minuten < a.minuten
        ? { description: `Bis zum Tageslimit sind noch ${minuten} Min. frei, deshalb fragst du nach ${minuten} statt ${a.minuten} Min.` }
        : undefined);
    } else {
      toast.error(erledigtFehler(d?.grund));
    }
    await laden();
    setSendet(null);
  };

  const heute = fuerHeute(liste);
  if (heute.length === 0) return null;
  return (
    <section aria-labelledby="abgemacht-titel">
      <h2 id="abgemacht-titel" className="mb-1 text-lg font-extrabold leading-tight">Abgemacht</h2>
      <p className="mb-3 text-sm text-muted-foreground">Mit deinen Eltern. Bist du fertig, tipp auf „Erledigt“.</p>
      <ul className="divide-y divide-karo rounded-[20px] bg-card px-4 ring-1 ring-inset ring-karo">
        {heute.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-words font-extrabold leading-snug text-tinte">{a.titel}</p>
              <p className={`text-sm ${a.stand === 'genehmigt' ? 'font-bold text-gruen-text' : 'text-muted-foreground'}`}>
                {a.stand === 'wartet' ? 'Wartet auf deine Eltern'
                  : a.stand === 'genehmigt' ? 'Genehmigt'
                    : a.stand === 'abgelehnt' ? 'Heute nicht genehmigt'
                      : `${a.minuten} Min. Bildschirmzeit`}
              </p>
            </div>
            {a.stand === 'offen' && (
              <Button variant="outline" className="shrink-0" disabled={sendet !== null} aria-label={`${a.titel}: Erledigt`} onClick={() => void erledigt(a)}>
                Erledigt
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
