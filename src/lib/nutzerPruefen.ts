import { supabase } from '@/lib/supabase';
import { gemeinsamePruefung } from '@/lib/anmeldePruefung';

const pruefe = gemeinsamePruefung(() => supabase.auth.getUser());

/** Wie `supabase.auth.getUser()`, aber für alle gleichzeitigen Aufrufer nur einmal. */
export async function nutzerPruefen() {
  const { data } = await supabase.auth.getSession();
  return pruefe(data.session?.access_token ?? '');
}
