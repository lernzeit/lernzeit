/**
 * Gutschriften im Empfehlungsprogramm (30.12.2026), für `check-referral-activation`, `check-subscription` und
 * `revenuecat-webhook`.
 *
 * Eine geworbene Familie bringt der werbenden einen Monat Premium, sobald sie aktiv ist, und einen, sobald sie zahlt.
 * Dazu kommt je einer bei drei und fünf Familien. Zusammen höchstens sechs (`cap_referral_grant`).
 */
export interface Empfehlung {
  id: string;
  referrer_id: string;
  status: string;
}

// deno-lint-ignore no-explicit-any
type Antwort = PromiseLike<{ data?: any; error: { message: string } | null; count?: number | null }>;
interface Db {
  // deno-lint-ignore no-explicit-any
  from(tabelle: string): any;
  rpc(name: string, werte: Record<string, unknown>): Antwort;
}

/** Wirft bei einem Fehler: supabase-js meldet ihn nur, und eine übergangene Gutschrift wäre für immer weg. */
async function oder<T>(anfrage: Antwort): Promise<T> {
  const { data, error } = await anfrage;
  if (error) throw new Error(error.message);
  return data as T;
}

/** Aktiv: seit 7 Tagen dabei und an mindestens 3 verschiedenen Tagen gelernt. */
export function istAktiv(geworbenAm: string, runden: string[], jetzt = Date.now()): boolean {
  const lerntage = new Set(runden.map((r) => new Date(r).toISOString().slice(0, 10))).size;
  return jetzt - Date.parse(geworbenAm) >= 7 * 86_400_000 && lerntage >= 3;
}

async function gutschreiben(db: Db, werber: string, grund: string, empfehlung: string): Promise<number> {
  const monate = Number(await oder(db.rpc('cap_referral_grant', { p_user_id: werber, p_requested: 1 }))) || 0;
  if (monate > 0) {
    await oder(db.rpc('apply_premium_grant', {
      p_user_id: werber, p_months: monate, p_reason: grund, p_source_ref: empfehlung,
    }));
  }
  return monate;
}

/**
 * Hebt eine Empfehlung auf die nächste Stufe und schreibt gut. Liefert die Monate, null = war schon so weit.
 *
 * Zuerst belegen, dann gutschreiben: App, Website und der nächtliche Lauf fragen gleichzeitig, sonst gäbe es den Monat
 * doppelt. Scheitert die Gutschrift, geht die Empfehlung zurück, der nächste Lauf holt sie nach.
 */
export async function empfehlungWeiter(db: Db, e: Empfehlung, stufe: 'active' | 'paying'): Promise<number | null> {
  const zeitpunkt = stufe === 'active' ? 'activated_at' : 'paid_at';
  const belegt = await oder<unknown[] | null>(db.from('referrals')
    .update({ status: stufe, [zeitpunkt]: new Date().toISOString() })
    .eq('id', e.id).eq('status', e.status).select('id'));
  if (!belegt?.length) return null;

  let monate: number;
  try {
    monate = await gutschreiben(db, e.referrer_id, `referral_${stufe}`, e.id);
  } catch (fehler) {
    await db.from('referrals').update({ status: e.status, [zeitpunkt]: null }).eq('id', e.id);
    throw fehler;
  }

  const { count, error } = await db.from('referrals').select('id', { count: 'exact', head: true })
    .eq('referrer_id', e.referrer_id).in('status', ['active', 'paying']);
  if (error) throw new Error(error.message);
  for (const anzahl of [3, 5]) {
    if ((count ?? 0) < anzahl) continue;
    // Schlüssel (user_id, milestone): Jeder zählt nur einmal
    const { error: schonDa } = await db.from('referral_milestones').insert({ user_id: e.referrer_id, milestone: anzahl });
    if (schonDa) continue;
    try {
      monate += await gutschreiben(db, e.referrer_id, `milestone_${anzahl}`, e.id);
    } catch (fehler) {
      await db.from('referral_milestones').delete().eq('user_id', e.referrer_id).eq('milestone', anzahl);
      throw fehler;
    }
  }
  return monate;
}

/** Ein Elternkonto zahlt: War es geworben, bekommt die werbende Familie ihren Monat. Hält den Aufrufer nie auf. */
export async function geworbeneFamilieZahlt(db: Db, elternId: string): Promise<void> {
  try {
    const e = await oder<Empfehlung | null>(db.from('referrals').select('id, referrer_id, status')
      .eq('referee_id', elternId).in('status', ['invited', 'active']).maybeSingle());
    if (!e) return;
    const monate = await empfehlungWeiter(db, e, 'paying');
    if (monate !== null) console.log(`[EMPFEHLUNG] ${e.id} zahlt, ${monate} Monate für ${e.referrer_id}`);
  } catch (fehler) {
    console.error('[EMPFEHLUNG] nicht gutgeschrieben:', String(fehler));
  }
}
