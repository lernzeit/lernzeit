/**
 * Kind verbinden, direkt nach der Registrierung (31.12.2026, Oberfläche: components/parent/KindVerbinden.tsx).
 *
 * Zwei Wege, ein Schlüssel: Beide legen erst einen Einladungscode mit Einwilligung an, und beide verknüpfen nur über
 * claim_invitation_code. Auf „diesem Gerät“ löst das neue Kinderkonto den Code selbst ein, in einem zweiten,
 * kurzlebigen Client. Die Sitzung des Elternteils bleibt dabei unberührt, bis es „übergeben“ tippt.
 */
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { edgeFehlertext } from '@/lib/edgeAntwort';
import { neueKinderAdresse, type Kindangaben } from '@/lib/kindangaben';

/** Einladungscodes sind 7 Tage gültig: Eltern registrieren sich oft, wenn das Kindergerät nicht in Reichweite ist. */
const GUELTIG_TAGE = 7;

/** Neuer Einladungscode. `einwilligungAm` ist der Zeitpunkt, zu dem das Elternteil eingewilligt hat. */
export async function einladungAnlegen(parentId: string, einwilligungAm?: string): Promise<string> {
  const { data: code, error } = await supabase.rpc('generate_invitation_code');
  if (error) throw error;
  const { error: fehler } = await supabase.from('invitation_codes').insert({
    code,
    parent_id: parentId,
    expires_at: new Date(Date.now() + GUELTIG_TAGE * 86_400_000).toISOString(),
    ...(einwilligungAm ? { consent_given_at: einwilligungAm } : {}),
  });
  if (fehler) throw fehler;
  return code;
}

export interface Kinderkonto {
  id: string;
  email: string;
}

/** Legt das Kinderkonto über die Server-Funktion an. Wirft mit einem Text, den Eltern lesen können. */
export async function kinderkontoAnlegen(k: Kindangaben, code: string): Promise<Kinderkonto> {
  const email = neueKinderAdresse(k.benutzername);
  const { data, error } = await supabase.functions.invoke('confirm-child-account', {
    body: {
      email,
      password: k.passwort,
      name: k.name.trim(),
      role: 'child',
      grade: k.klasse,
      username: k.benutzername.toLowerCase(),
      invitationCode: code,
    },
  });
  if (error || !data?.user_id) {
    throw new Error(data?.error ?? await edgeFehlertext(error, 'Das Konto konnte nicht angelegt werden. Bitte versuche es noch einmal.'));
  }
  return { id: data.user_id, email };
}

/** Meldet das Kind im Hintergrund an und löst den Code ein. Gibt die Sitzung des Kindes für die Übergabe zurück. */
export async function kindVerknuepfen(konto: Kinderkonto, passwort: string, code: string): Promise<Session> {
  const [{ createClient }, { SUPABASE_PROJECT_URL, SUPABASE_ANON_KEY }] = await Promise.all([
    import('@supabase/supabase-js'),
    import('@/integrations/supabase/client'),
  ]);
  const kind = createClient(SUPABASE_PROJECT_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'lernzeit-kind-anlegen' },
  });
  const { data, error } = await kind.auth.signInWithPassword({ email: konto.email, password: passwort });
  if (error || !data.session) throw error ?? new Error('Anmeldung ohne Sitzung');

  const { data: antwort, error: fehler } = await kind.rpc('claim_invitation_code', {
    code_to_claim: code,
    claiming_child_id: konto.id,
  });
  if (fehler || !(antwort as { success?: boolean } | null)?.success) {
    // Ging nur die Antwort verloren, ist das Kind längst verbunden
    const { data: schon } = await supabase.from('parent_child_relationships').select('id').eq('child_id', konto.id).limit(1);
    if (!schon?.length) throw fehler ?? new Error('Code nicht eingelöst');
  }
  return data.session;
}

/** Meldet auf diesem Gerät das Kind statt des Elternteils an. */
export async function anKindUebergeben(sitzung: Session): Promise<void> {
  const { data: vorher } = await supabase.auth.getSession();
  const { error } = await supabase.auth.setSession({
    access_token: sitzung.access_token,
    refresh_token: sitzung.refresh_token,
  });
  if (error) throw error;
  // Sitzung des Elternteils auf diesem Gerät auch auf dem Server beenden; klappt es nicht, läuft sie dort ab
  const alt = vorher.session?.access_token;
  if (alt) await supabase.auth.admin.signOut(alt, 'local').catch(() => undefined);
}
