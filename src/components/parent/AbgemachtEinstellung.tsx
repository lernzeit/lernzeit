import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/lib/supabase';
import {
  ABMACHUNG_MINUTEN, TITEL_MAX, VORSCHLAEGE, WOCHENTAGE, anlegenFehler, ladeAbmachungen, wannText, type Abmachung,
} from '@/lib/abgemacht';

const STAND: Record<Abmachung['stand'], string> = {
  offen: '', wartet: 'wartet auf deine Antwort', genehmigt: 'heute genehmigt', abgelehnt: 'heute abgelehnt',
};

const wahl = (an: boolean) =>
  `h-10 rounded-full px-3 text-sm font-bold ring-1 ring-inset transition-colors ${an ? 'bg-primary text-primary-foreground ring-primary' : 'bg-card text-tinte ring-karo'}`;

/** Eltern → Kinder → Kind → „Abgemacht“ (02.01.2027): eigene Aufgaben rund ums Lernen gegen Bildschirmzeit. */
export function AbgemachtEinstellung({ childId, childName, onUpgrade }: { childId: string; childName: string; onUpgrade: () => void }) {
  const [stand, setStand] = useState<{ premium: boolean; abmachungen: Abmachung[] } | null>(null);
  const [ladefehler, setLadefehler] = useState(false);
  const [titel, setTitel] = useState('');
  const [minuten, setMinuten] = useState<number>(15);
  const [einmal, setEinmal] = useState(true);
  const [tage, setTage] = useState<number[]>([1, 2, 3, 4, 5]);
  const [speichert, setSpeichert] = useState(false);

  const laden = useCallback(async () => {
    const d = await ladeAbmachungen(childId);
    setLadefehler(!d);
    if (d) setStand(d);
  }, [childId]);
  useEffect(() => { void laden(); }, [laden]);

  const anlegen = async () => {
    setSpeichert(true);
    const { data, error } = await supabase.rpc('abmachung_anlegen', {
      p_kind: childId, p_titel: titel, p_minuten: minuten, p_wochentage: einmal ? null : tage,
    });
    const d = error ? null : (data as { ok?: boolean; grund?: string } | null);
    if (d?.ok) setTitel('');
    else toast.error(anlegenFehler(d?.grund));
    await laden();
    setSpeichert(false);
  };

  const beenden = async (a: Abmachung) => {
    setSpeichert(true);
    const { data, error } = await supabase.rpc('abmachung_beenden', { p_id: a.id });
    if (error || !data) toast.error('Nicht beendet. Bitte versuch es noch einmal.');
    await laden();
    setSpeichert(false);
  };

  if (!stand) {
    return ladefehler ? (
      <div className="space-y-3 rounded-[20px] bg-card px-4 py-5 text-center ring-1 ring-inset ring-karo">
        <p className="text-sm text-muted-foreground">Die Abmachungen konnten nicht geladen werden.</p>
        <Button variant="outline" onClick={() => void laden()}>Noch einmal laden</Button>
      </div>
    ) : <p className="px-1 text-sm text-muted-foreground">Wird geladen …</p>;
  }

  const laufend = stand.abmachungen.filter((a) => a.wochentage || a.stand !== 'genehmigt');
  const voll = !stand.premium && laufend.length >= 1;

  return (
    <div className="space-y-5">
      <p className="px-1 text-sm text-muted-foreground">
        {childName} tippt auf „Erledigt“, du bekommst eine Anfrage und entscheidest. Das Tageslimit gilt weiter.
      </p>

      {stand.abmachungen.length > 0 && (
        <ul className="divide-y divide-karo rounded-[20px] bg-card px-4 ring-1 ring-inset ring-karo">
          {stand.abmachungen.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className={`break-words font-extrabold leading-snug ${a.ruht ? 'text-muted-foreground' : 'text-tinte'}`}>{a.titel}</p>
                <p className="text-sm text-muted-foreground">
                  {a.minuten} Min., {wannText(a.wochentage)}
                  {a.ruht ? ', ruht ohne Premium' : STAND[a.stand] && `, ${STAND[a.stand]}`}
                </p>
              </div>
              <Button variant="ghost" size="icon" className="shrink-0" disabled={speichert} aria-label={`„${a.titel}“ beenden`} onClick={() => void beenden(a)}>
                <X className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {voll ? (
        <div className="space-y-3 rounded-[20px] bg-card px-4 py-4 ring-1 ring-inset ring-karo">
          <p className="text-sm text-tinte">Ohne Premium geht eine Abmachung zur gleichen Zeit. Für eine andere beende zuerst diese. Mit Premium sind es beliebig viele.</p>
          <Button variant="outline" onClick={onUpgrade}>Premium ansehen</Button>
        </div>
      ) : (
        <form
          className="space-y-4 rounded-[20px] bg-card px-4 py-4 ring-1 ring-inset ring-karo"
          onSubmit={(e) => { e.preventDefault(); void anlegen(); }}
        >
          <div className="space-y-2">
            <Label htmlFor="abgemacht-titel-eingabe" className="font-extrabold text-tinte">Was ist abgemacht?</Label>
            <Input id="abgemacht-titel-eingabe" value={titel} maxLength={TITEL_MAX} placeholder="Zum Beispiel: 20 Minuten lesen" autoComplete="off" onChange={(e) => setTitel(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {VORSCHLAEGE.map((v) => (
                <button key={v} type="button" aria-pressed={titel === v} onClick={() => setTitel(v)} className={wahl(titel === v)}>{v}</button>
              ))}
            </div>
          </div>
          <div role="group" aria-labelledby="abgemacht-minuten" className="space-y-2">
            <p id="abgemacht-minuten" className="text-sm font-extrabold text-tinte">Minuten Bildschirmzeit dafür</p>
            <div className="grid grid-cols-5 gap-2">
              {ABMACHUNG_MINUTEN.map((m) => (
                <button key={m} type="button" aria-pressed={minuten === m} onClick={() => setMinuten(m)} className={`tabular ${wahl(minuten === m)}`}>{m}</button>
              ))}
            </div>
          </div>
          <div role="group" aria-labelledby="abgemacht-wann" className="space-y-2">
            <p id="abgemacht-wann" className="text-sm font-extrabold text-tinte">Wann?</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={einmal} onClick={() => setEinmal(true)} className={wahl(einmal)}>Einmal</button>
              <button type="button" aria-pressed={!einmal} onClick={() => setEinmal(false)} className={wahl(!einmal)}>An Wochentagen</button>
            </div>
            {!einmal && (
              <div className="grid grid-cols-7 gap-1">
                {WOCHENTAGE.map((name, i) => {
                  const an = tage.includes(i + 1);
                  return (
                    <button key={name} type="button" aria-pressed={an} className={`${wahl(an)} !px-0`}
                      onClick={() => setTage(an ? tage.filter((t) => t !== i + 1) : [...tage, i + 1])}>{name}</button>
                  );
                })}
              </div>
            )}
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={speichert || !titel.trim() || (!einmal && tage.length === 0)}>
            Abmachen
          </Button>
        </form>
      )}
    </div>
  );
}
