import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { NACHFRAGE_HINWEIS, NachfrageHinweis } from '@/components/auth/NachfrageHinweis';
import { supabase } from '@/lib/supabase';
import { rolleKorrigiert, vergissRolleKorrigiert } from '@/lib/rolleKorrigiert';

/**
 * Einmal nach dem Wechsel vom Kinder- zum Elternkonto (02.01.2027). Den Hinweis zur Nachfrage haben diese Eltern bei der
 * Registrierung nicht gesehen. Erst wenn er hier stand und bestätigt ist, bekommt das Konto das Metadatum; vorher keine Nachfrage.
 */
export function RolleKorrigiertHinweis({ userId }: { userId: string }) {
  const [offen, setOffen] = useState(() => rolleKorrigiert(userId));
  const [laeuft, setLaeuft] = useState(false);
  if (!offen) return null;

  const verstanden = async () => {
    setLaeuft(true);
    const { error } = await supabase.auth.updateUser({ data: { nachfrage_hinweis: NACHFRAGE_HINWEIS } });
    setLaeuft(false);
    if (error) { toast.error('Nicht gespeichert. Bitte versuch es noch einmal.'); return; }
    vergissRolleKorrigiert(userId);
    setOffen(false);
  };

  return (
    <section role="status" className="space-y-3 rounded-[20px] bg-card px-4 py-4 ring-1 ring-inset ring-karo">
      <p className="font-extrabold text-tinte">Das ist jetzt ein Elternkonto.</p>
      <NachfrageHinweis />
      <Button size="sm" disabled={laeuft} onClick={() => void verstanden()}>Verstanden</Button>
    </section>
  );
}
