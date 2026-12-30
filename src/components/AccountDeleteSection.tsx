import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Trash2, AlertTriangle, Loader2, Crown } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { edgeAntwort } from '@/lib/edgeAntwort';
import { useToast } from '@/hooks/use-toast';
import { GruendeAuswahl, umfrageSpeichern } from '@/components/parent/AbwanderungUmfrage';

interface AccountDeleteSectionProps {
  isPremium?: boolean;
  onDeleted: () => void;
  /** Nur bei Eltern: freiwillig nach dem Grund fragen (abwanderung_umfrage). */
  umfrageUserId?: string;
  /** Eigener Knopf zum Öffnen; ohne Angabe der kleine Text-Knopf am Seitenende. */
  knopf?: React.ReactNode;
}

export function AccountDeleteSection({ isPremium = false, onDeleted, umfrageUserId, knopf }: AccountDeleteSectionProps) {
  const [step, setStep] = useState<'initial' | 'confirm'>('initial');
  const [gruende, setGruende] = useState<string[]>([]);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  // Namen der verbundenen Kinder; leer bei Kindern und Eltern ohne Kind
  const [kinder, setKinder] = useState<string[]>([]);
  const [kinderLoeschen, setKinderLoeschen] = useState(true);
  const { toast } = useToast();

  const kinderLaden = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: links, error } = await supabase.from('parent_child_relationships').select('child_id').eq('parent_id', session.user.id);
    if (error) {
      // Ohne diese Auskunft würden die Konten der Kinder stillschweigend stehen bleiben
      setDialogOpen(false);
      toast({ title: 'Fehler', description: 'Das hat nicht geklappt. Prüfe die Internetverbindung und versuch es noch einmal.', variant: 'destructive' });
      return;
    }
    const ids = links.map((l) => l.child_id);
    if (!ids.length) return;
    const { data: profile } = await supabase.from('profiles').select('id, name').in('id', ids);
    setKinder(ids.map((id) => profile?.find((p) => p.id === id)?.name || 'Kind'));
  };

  const handleFirstConfirm = () => {
    setStep('confirm');
  };

  const handleDelete = async () => {
    if (confirmText !== 'LÖSCHEN') return;

    setDeleting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Keine Sitzung gefunden');

      // Grund vor dem Loeschen speichern; die Antwort bleibt danach ohne
      // Personenbezug (user_id wird beim Loeschen des Kontos NULL).
      if (umfrageUserId && gruende.length > 0) {
        await umfrageSpeichern(umfrageUserId, 'konto_loeschen', gruende, '').catch(() => { /* freiwillig */ });
      }

      const { data: rohDaten, error } = await supabase.functions.invoke('delete-account', {
        headers: { Authorization: `Bearer ${token}` },
        body: { kinder: kinder.length > 0 && kinderLoeschen },
      });
      // Bei Status 400 (z. B. laufendes Abo) steht der Grund in der Fehler-Antwort
      const data = await edgeAntwort<{ error?: string; message?: string; success?: boolean; kinder?: number }>(rohDaten, error);
      if (error && !data?.error) throw error;

      if (data?.error === 'active_subscription') {
        toast({
          title: 'Aktives Abo',
          description: data.message,
          variant: 'destructive',
        });
        setDeleting(false);
        return;
      }

      if (data?.error) {
        throw new Error(data.message || data.error);
      }

      toast({
        title: 'Account gelöscht',
        description: data?.kinder
          ? `Dein Account und ${data.kinder === 1 ? 'das Konto deines Kindes' : `${data.kinder} Kinder-Konten`} sind endgültig gelöscht.`
          : 'Dein Account wurde endgültig gelöscht.',
      });
      await supabase.auth.signOut();
      onDeleted();
    } catch (err: any) {
      console.error('Delete account error:', err);
      toast({
        title: 'Fehler',
        description: err?.message || 'Account konnte nicht gelöscht werden.',
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDialogChange = (open: boolean) => {
    setDialogOpen(open);
    if (open) {
      void kinderLaden();
    } else {
      setStep('initial');
      setConfirmText('');
      setGruende([]);
      setKinderLoeschen(true);
    }
  };

  return (
    <div className={knopf ? undefined : 'mt-8 pt-4 border-t border-border/40'}>
      <AlertDialog open={dialogOpen} onOpenChange={handleDialogChange}>
        <AlertDialogTrigger asChild>
          {knopf ?? (
            <button type="button" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-destructive transition-colors cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
              Account löschen
            </button>
          )}
        </AlertDialogTrigger>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              {step === 'initial' ? 'Account wirklich löschen?' : 'Letzte Bestätigung'}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-left">
                {step === 'initial' ? (
                  <>
                    <p>
                      Bist du sicher, dass du deinen Account <strong>endgültig löschen</strong> möchtest?
                      Folgende Daten werden unwiderruflich gelöscht:
                    </p>
                    <ul className="text-sm list-disc pl-5 space-y-1">
                      <li>Profil und Kontodaten</li>
                      <li>Alle Lernsitzungen und Fortschritte</li>
                      <li>Erfolge und verdiente Minuten</li>
                      <li>Eltern-Kind-Verknüpfungen</li>
                      <li>Bildschirmzeit-Einstellungen</li>
                    </ul>
                    {kinder.length > 0 && (
                      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 text-sm text-foreground">
                        <Checkbox className="mt-0.5" checked={kinderLoeschen} onCheckedChange={(an) => setKinderLoeschen(an === true)} />
                        <span>
                          <strong>Auch {kinder.length === 1 ? 'das Konto' : 'die Konten'} von {kinder.join(', ')} löschen</strong>
                          <span className="mt-1 block text-muted-foreground">
                            Mit Lernstand und Erfolgen. Ohne Haken {kinder.length === 1 ? 'bleibt das Konto' : 'bleiben die Konten'} ohne
                            Elternteil bestehen. Ein Kind, das mit einem weiteren Elternteil verbunden ist, behält sein Konto immer.
                          </span>
                        </span>
                      </label>
                    )}
                    {isPremium && (
                      <div className="flex items-start gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg mt-2">
                        <Crown className="h-5 w-5 text-yellow-600 mt-0.5 shrink-0" />
                        <p className="text-sm text-yellow-800">
                          <strong>Hinweis:</strong> Du hast ein aktives Premium-Abo. Bitte kündige dieses
                          zuerst über die Abo-Verwaltung, da es sonst weiterhin berechnet wird.
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {umfrageUserId && (
                      <div className="space-y-2">
                        <p className="text-sm">
                          Freiwillig: Warum gehst du? Die Antwort bleibt ohne Bezug zu dir gespeichert.
                        </p>
                        <GruendeAuswahl anlass="konto_loeschen" gewaehlt={gruende} onChange={setGruende} />
                      </div>
                    )}
                    <p>
                      Tippe <strong>LÖSCHEN</strong> ein, um die Löschung zu bestätigen.
                    </p>
                    <Input
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder="LÖSCHEN"
                      className="mt-2"
                      autoFocus
                    />
                  </>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Abbrechen</AlertDialogCancel>
            {step === 'initial' ? (
              <Button variant="destructive" onClick={handleFirstConfirm}>
                Ja, Account löschen
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={confirmText !== 'LÖSCHEN' || deleting}
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Wird gelöscht...
                  </>
                ) : (
                  'Endgültig löschen'
                )}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
