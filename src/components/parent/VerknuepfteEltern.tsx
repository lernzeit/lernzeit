import { useCallback, useEffect, useState } from 'react';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

interface Elternteil { id: string; name: string; ich: boolean; seit: string; trennbar: boolean }

/**
 * Eltern eines Kindes (30.12.2026), sichtbar ab zweien. Trennen kann nur, wer länger verbunden ist: Sonst könnte ein
 * Kind mit einer zweiten E-Mail-Adresse sich selbst als Elternteil verbinden und das echte entfernen.
 */
export function VerknuepfteEltern({ childId, childName }: { childId: string; childName: string }) {
  const [eltern, setEltern] = useState<Elternteil[]>([]);
  const [wen, setWen] = useState<Elternteil | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState(false);

  const laden = useCallback(async () => {
    const { data } = await supabase.rpc('eltern_des_kindes', { p_kind: childId });
    setEltern(data ?? []);
  }, [childId]);
  useEffect(() => { void laden(); }, [laden]);

  if (eltern.length < 2) return null;

  const trennen = async () => {
    if (!wen) return;
    setLaeuft(true);
    setFehler(false);
    const { data, error } = await supabase.rpc('elternteil_trennen', { p_kind: childId, p_elternteil: wen.id });
    setLaeuft(false);
    if (error || !data) { setFehler(true); return; }
    setWen(null);
    void laden();
  };

  return (
    <section>
      <h3 className="mb-2 px-1 text-sm font-extrabold">Verbundene Eltern</h3>
      <ul className="divide-y divide-karo rounded-[20px] bg-card px-4 ring-1 ring-inset ring-karo">
        {eltern.map((e) => (
          <li key={e.id} className="flex min-h-[56px] items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-tinte">{e.name}{e.ich ? ' (du)' : ''}</span>
              <span className="block text-xs text-muted-foreground">
                seit {new Date(e.seit).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
            </span>
            {e.trennbar && (
              <Button variant="outline" size="sm" aria-label={`${e.name} trennen`} onClick={() => { setFehler(false); setWen(e); }}>
                Trennen
              </Button>
            )}
          </li>
        ))}
      </ul>

      <AlertDialog open={!!wen} onOpenChange={(offen) => { if (!offen && !laeuft) setWen(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{wen?.name} von {childName} trennen?</AlertDialogTitle>
            <AlertDialogDescription>
              {wen?.name} sieht {childName} dann nicht mehr und kann keine Handyzeit mehr genehmigen. Regeln und Lernpläne bleiben.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {fehler && <p role="alert" className="text-sm text-destructive">Das hat nicht geklappt. Bitte versuch es noch einmal.</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={laeuft}>Abbrechen</AlertDialogCancel>
            <Button variant="destructive" onClick={trennen} disabled={laeuft}>{laeuft ? 'Wird getrennt …' : 'Trennen'}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
