import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';

export interface SubscriptionState {
  isPremium: boolean;
  isTrialing: boolean;
  trialJustExpired: boolean;
  trialDaysLeft: number | null;
  plan: 'free' | 'premium';
  status: 'active' | 'canceled' | 'past_due' | 'trialing' | null;
  currentPeriodEnd: string | null;
  /**
   * Gesetzt, wenn das Abo gekuendigt ist, aber noch laeuft: der letzte Tag
   * mit Premium. Der Status bleibt bis dahin 'active' — nur hieran erkennt
   * man die Kuendigung.
   */
  cancelAt: string | null;
  trialEnd: string | null;
  /** 'APP_STORE' oder 'PLAY_STORE', wenn dort gekauft wurde: Verwalten und kündigen geht nur dort. */
  store: string | null;
  loading: boolean;
  error: Error | null;
}

const LEER: SubscriptionState = {
  isPremium: false,
  isTrialing: false,
  trialJustExpired: false,
  trialDaysLeft: null,
  plan: 'free',
  status: null,
  currentPeriodEnd: null,
  cancelAt: null,
  trialEnd: null,
  store: null,
  loading: true,
  error: null,
};

const ABGEMELDET: SubscriptionState = { ...LEER, loading: false };

/** Ergebnis gilt so lange; der 60-Sekunden-Takt liegt knapp darueber. */
const FRISCH_MS = 55_000;

/**
 * Ein Abgleich fuer die ganze App.
 *
 * Bis zum 25.09.2026 fragte jede Komponente, die den Hook benutzt, selbst:
 * beim Einhaengen und dann jede Minute. Das Eltern-Dashboard haengt ihn
 * vier- bis sechsmal gleichzeitig ein — jeder Aufruf der Edge Function
 * kostete bis zu drei Stripe-Anfragen. Jetzt teilen sich alle einen Stand,
 * eine laufende Anfrage und einen Takt.
 */
const speicher: {
  userId: string | null;
  state: SubscriptionState;
  stand: number;
  laufend: Promise<void> | null;
  hoerer: Set<(s: SubscriptionState) => void>;
  takt: ReturnType<typeof setInterval> | null;
  /** Fehlgeschlagene Abgleiche in Folge (nur gueltig:false-Ergebnisse). */
  versuche: number;
  /** Geplanter Wiederholungsversuch nach fehlgeschlagenem Abgleich. */
  wiederholung: ReturnType<typeof setTimeout> | null;
} = {
  userId: null,
  state: LEER,
  stand: 0,
  laufend: null,
  hoerer: new Set(),
  takt: null,
  versuche: 0,
  wiederholung: null,
};

/** So viele Versuche in Folge, bevor "abgemeldet" endgueltig gilt. */
const MAX_VERSUCHE = 3;
/** Abstand zwischen den Wiederholungsversuchen. */
const WIEDERHOLUNG_MS = 1_500;

function setze(state: SubscriptionState) {
  speicher.state = state;
  speicher.hoerer.forEach((h) => h(state));
}

function aktualisiere(userId: string): Promise<void> {
  if (speicher.userId !== userId) {
    // Anderes Konto: nichts vom vorigen weiterzeigen.
    speicher.userId = userId;
    speicher.stand = 0;
    speicher.laufend = null;
    speicher.versuche = 0;
    if (speicher.wiederholung) {
      clearTimeout(speicher.wiederholung);
      speicher.wiederholung = null;
    }
    setze(LEER);
  }
  if (speicher.laufend) return speicher.laufend;
  if (Date.now() - speicher.stand < FRISCH_MS) return Promise.resolve();

  const lauf: Promise<void> = lade(userId)
    .then(({ state, gueltig }) => {
      if (speicher.userId !== userId) return;
      if (!gueltig) {
        // Ergebnis ohne Befund (z. B. Sitzung fehlt kurz): nicht anzeigen und
        // nicht zwischenspeichern, sondern fuer dasselbe Konto wiederholen.
        speicher.stand = 0;
        speicher.versuche += 1;
        if (speicher.versuche >= MAX_VERSUCHE) {
          // Erst nach dem letzten Versuch gilt "abgemeldet" (wie bisher). Ohne Verbindung bleibt der letzte Stand.
          setze(state.error ? state : ABGEMELDET);
        } else if (!speicher.wiederholung) {
          speicher.wiederholung = setTimeout(() => {
            speicher.wiederholung = null;
            if (speicher.userId === userId) aktualisiere(userId);
          }, WIEDERHOLUNG_MS);
        }
        return;
      }
      speicher.versuche = 0;
      speicher.stand = Date.now();
      setze(state);
    })
    .finally(() => {
      if (speicher.laufend === lauf) speicher.laufend = null;
    });
  speicher.laufend = lauf;
  return lauf;
}

/**
 * Hook to check subscription status via Stripe (check-subscription edge function).
 * For child accounts, the edge function checks the parent's subscription.
 */
export function useSubscription(): SubscriptionState {
  const { user, loading: anmeldungLaedt } = useAuth();
  const userId = user?.id ?? null;

  const [state, setState] = useState<SubscriptionState>(() => startStand(userId, anmeldungLaedt));

  useEffect(() => {
    if (!userId) {
      // useAuth() beginnt in jeder Komponente mit user = null und prüft die
      // Sitzung erst danach. Bis zum 31.10.2026 galt das hier als „abgemeldet,
      // kein Premium“: Jede neu geöffnete Seite (Kind, Lernanalyse, Regeln)
      // zeigte zahlenden Eltern kurz die Premium-Sperre und meldete
      // trial_ended_paywall_seen (eine Kundin 68-mal). Solange die Anmeldung
      // noch prüft, gilt der letzte Stand bzw. „lädt“.
      setState(startStand(null, anmeldungLaedt));
      return;
    }
    speicher.hoerer.add(setState);
    if (speicher.userId === userId) setState(speicher.state);
    aktualisiere(userId);
    if (!speicher.takt) {
      speicher.takt = setInterval(() => {
        if (speicher.userId) aktualisiere(speicher.userId);
      }, 60_000);
    }
    return () => {
      speicher.hoerer.delete(setState);
      if (speicher.hoerer.size === 0) {
        if (speicher.takt) {
          clearInterval(speicher.takt);
          speicher.takt = null;
        }
        if (speicher.wiederholung) {
          clearTimeout(speicher.wiederholung);
          speicher.wiederholung = null;
        }
      }
    };
  }, [userId, anmeldungLaedt]);

  return state;
}

function startStand(userId: string | null, anmeldungLaedt: boolean): SubscriptionState {
  if (userId) return speicher.userId === userId ? speicher.state : LEER;
  if (!anmeldungLaedt) return ABGEMELDET;
  // Anmeldung wird noch geprüft: zuletzt bekannter Stand dieses Geräts, sonst „lädt“
  return speicher.userId && !speicher.state.loading ? speicher.state : LEER;
}

async function lade(userId: string): Promise<{ state: SubscriptionState; gueltig: boolean }> {
  // Ensure we have a valid session before calling the edge function
  const { data: { session } } = await supabase.auth.getSession();
  // Die Sperre blitzte bei fehlender Sitzung auf (Anmeldung/Token-Erneuerung):
  // Kein Befund zurueckgeben (LEER = loading), damit PremiumGate nicht kurz
  // "kein Abo" sieht. Der Aufrufer wiederholt den Abgleich. (03.10.2026)
  if (!session?.access_token) {
    return { state: LEER, gueltig: false };
  }

  try {
    const { data, error } = await supabase.functions.invoke('check-subscription');

    if (error) throw error;

    const subscribed = data?.subscribed === true;
    const status = data?.status || null;
    const subscriptionEnd = data?.subscription_end || null;
    const cancelAt = data?.cancel_at || null;
    const trialEnd = data?.trial_end || null;

    // Calculate trial days left
    let trialDaysLeft: number | null = null;
    let trialJustExpired = false;
    const now = new Date();

    if (trialEnd) {
      const trialEndDate = new Date(trialEnd);
      if (now < trialEndDate) {
        trialDaysLeft = Math.ceil((trialEndDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      } else {
        // Trial expired – check if within 7 days
        trialJustExpired = (now.getTime() - trialEndDate.getTime()) < 7 * 24 * 60 * 60 * 1000;
      }
    }

    return { gueltig: true, state: {
      isPremium: subscribed,
      isTrialing: status === 'trialing',
      trialJustExpired: !subscribed && trialJustExpired,
      trialDaysLeft,
      plan: subscribed ? 'premium' : 'free',
      status,
      currentPeriodEnd: subscriptionEnd,
      cancelAt,
      trialEnd,
      store: data?.store || null,
      loading: false,
      error: null,
    } };
  } catch (err) {
    console.error('❌ Error checking subscription:', err);
    // Fallback: check local subscriptions table
    try {
      let userIdToCheck = userId;
      const { data: relationships, error: elternFehler } = await supabase
        .from('parent_child_relationships')
        .select('parent_id')
        .eq('child_id', userId)
        .limit(1);
      if (elternFehler) throw elternFehler;
      const relationship = relationships?.[0] || null;
      if (relationship?.parent_id) userIdToCheck = relationship.parent_id;

      const { data: sub, error: aboFehler } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', userIdToCheck)
        .maybeSingle();
      if (aboFehler) throw aboFehler;

      if (sub) {
        const plan = (sub.plan as 'free' | 'premium') || 'free';
        // Wie ich_habe_premium() in der Datenbank: Eine abgelaufene Testphase ist kein Premium, auch wenn die
        // Funktion gerade nicht antwortet (bis 30.12.2026 zählte hier nur der Status).
        const testphaseLaeuft = sub.status === 'trialing' && new Date(sub.trial_end ?? 0) > new Date();
        const isPremium = plan === 'premium' && (sub.status === 'active' || testphaseLaeuft);

        // Calculate trial days from local DB
        let fallbackTrialDaysLeft: number | null = null;
        let fallbackTrialJustExpired = false;
        const now = new Date();
        if (sub.trial_end) {
          const trialEndDate = new Date(sub.trial_end);
          if (now < trialEndDate) {
            fallbackTrialDaysLeft = Math.ceil((trialEndDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          } else {
            fallbackTrialJustExpired = (now.getTime() - trialEndDate.getTime()) < 7 * 24 * 60 * 60 * 1000;
          }
        }
        
        return { gueltig: true, state: {
          isPremium,
          isTrialing: testphaseLaeuft,
          trialJustExpired: !isPremium && fallbackTrialJustExpired,
          trialDaysLeft: fallbackTrialDaysLeft,
          plan,
          status: sub.status as SubscriptionState['status'],
          currentPeriodEnd: sub.current_period_end,
          cancelAt: sub.cancel_at,
          trialEnd: sub.trial_end,
          store: sub.store,
          loading: false,
          error: null,
        } };
      }
      return { gueltig: true, state: { ...speicher.state, plan: 'free', loading: false } };
    } catch {
      return { gueltig: false, state: {
        ...speicher.state,
        loading: false,
        error: err instanceof Error ? err : new Error('Unknown error'),
      } };
    }
  }
}
