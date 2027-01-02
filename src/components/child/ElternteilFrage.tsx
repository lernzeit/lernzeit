import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { trackFireAndForget } from '@/lib/analytics';
import { merkeRolleKorrigiert } from '@/lib/rolleKorrigiert';

const neinSchluessel = (kontoId: string) => `lernzeit_kein_elternteil_${kontoId}`;
const schonNein = (kontoId: string) => { try { return localStorage.getItem(neinSchluessel(kontoId)) === '1'; } catch { return false; } };

/**
 * Aus Versehen ein Kinderkonto angelegt? (02.01.2027) Nur für unbenutzte Konten; wer wechseln darf, entscheidet die Datenbank
 * (rolle_frage_zeigen, rolle_zu_eltern). Ohne Antwort vom Server erscheint nichts.
 */
export function ElternteilFrage({ kontoId, onGewechselt }: { kontoId: string; onGewechselt: () => Promise<void> | void }) {
  const [zeigen, setZeigen] = useState(false);
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    if (schonNein(kontoId)) return;
    let aktiv = true;
    supabase.rpc('rolle_frage_zeigen').then(({ data, error }) => { if (aktiv && !error) setZeigen(data === true); });
    return () => { aktiv = false; };
  }, [kontoId]);

  if (!zeigen) return null;

  const ja = async () => {
    setLaeuft(true);
    const { data, error } = await supabase.rpc('rolle_zu_eltern');
    if (error) {
      toast.error('Das hat nicht geklappt. Bitte versuch es noch einmal.');
      setLaeuft(false);
      return;
    }
    if (data !== true) {
      toast.error('Dieses Konto wird schon zum Lernen benutzt und bleibt ein Kinderkonto.');
      setZeigen(false);
      return;
    }
    merkeRolleKorrigiert(kontoId);
    trackFireAndForget('rolle_korrigiert');
    // Die Sitzung trägt die alte Rolle noch in den Metadaten
    await supabase.auth.refreshSession().catch(() => undefined);
    await onGewechselt();
  };

  const nein = () => {
    setZeigen(false);
    try { localStorage.setItem(neinSchluessel(kontoId), '1'); } catch { /* dann gilt das Metadatum */ }
    // Am Konto merken, damit die Frage auch auf einem anderen Gerät nicht wiederkommt
    void supabase.auth.updateUser({ data: { rolle_bestaetigt: 'child' } }).catch(() => undefined);
  };

  return (
    <section aria-labelledby="elternteil-frage" className="space-y-3 rounded-[24px] bg-card px-5 py-5 ring-1 ring-inset ring-karo">
      <h2 id="elternteil-frage" className="text-lg font-extrabold leading-tight">Bist du ein Elternteil?</h2>
      <p className="text-sm text-muted-foreground">Dann hast du aus Versehen ein Kinderkonto. Ein Tipp, und es wird ein Elternkonto.</p>
      <div className="space-y-2">
        <Button className="w-full" disabled={laeuft} onClick={() => void ja()}>Ja, Elternkonto daraus machen</Button>
        <Button variant="outline" className="w-full" disabled={laeuft} onClick={nein}>Nein, ich lerne hier</Button>
      </div>
    </section>
  );
}
