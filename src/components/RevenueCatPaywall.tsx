import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Crown, Check, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import {
  initRevenueCat,
  isRevenueCatSupported,
  getOfferings,
  purchasePackage as rcPurchasePackage,
  restorePurchases as rcRestorePurchases,
  verifyEntitlementActive,
  type NormalizedPackage,
} from '@/services/revenueCat';
import { useAuth } from '@/hooks/useAuth';
import { usePremium } from '@/hooks/usePremium';
import { edgeFehlertext } from '@/lib/edgeAntwort';
import { supabase } from '@/lib/supabase';
import { track, trackFireAndForget } from '@/lib/analytics';

/** Leitet aus der RevenueCat-Package-Kennung den Plan ab. */
function planFromPackage(identifier: string, productIdentifier?: string): 'monthly' | 'yearly' {
  const haystack = `${identifier} ${productIdentifier ?? ''}`.toLowerCase();
  return haystack.includes('annual') || haystack.includes('year') ? 'yearly' : 'monthly';
}
import { STRIPE_MONTHLY_PRICE_ID, STRIPE_YEARLY_PRICE_ID } from '@/config/pricing';
import { trackEvent } from '@/utils/analytics';
import { getActivePlatform } from '@/services/revenueCat';
import { Capacitor } from '@capacitor/core';
import { Link } from 'react-router-dom';
import { openStripeUrl, stripeUrlLeavesPage } from '@/utils/checkoutRedirect';

type BillingPlatform = 'ios' | 'android' | 'web';

/**
 * Wer die Zahlung abwickelt — und wo der Nutzer folglich kündigen kann.
 *
 * Bewusst nicht über getActivePlatform() aus dem RevenueCat-Service: Der Wert
 * steht dort erst nach der Initialisierung zur Verfügung und ist bis dahin
 * null. Die Abo-Bedingungen dürfen aber nie unbestimmt oder falsch erscheinen.
 */
function billingPlatform(): BillingPlatform {
  try {
    if (!Capacitor.isNativePlatform()) return 'web';
    return Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
  } catch {
    return 'web';
  }
}

/**
 * Der Text stand fest auf Apple formuliert im Paywall und erschien dadurch auch
 * im Web — und hätte auf Android ebenso gegolten, sobald dort gekauft werden
 * kann. Beides ist schlicht unzutreffend: Es wird kein Apple-ID-Konto belastet,
 * und eine Kündigung ist in den Apple-Einstellungen dort nicht auffindbar.
 *
 * Google prüft in der Play-Freigabe die Angaben zu Abrechnung und Kündigung.
 * Unabhängig davon führt eine falsche Kündigungsangabe Nutzer ins Leere, die
 * ihr Abo beenden wollen.
 */
const BILLING_TERMS: Record<BillingPlatform, { charge: string; renewal: string; manage: string }> = {
  ios: {
    charge: 'Die Zahlung wird bei Kaufbestätigung deinem Apple-ID-Konto belastet.',
    renewal:
      'Das Abo verlängert sich automatisch zum oben genannten Preis, sofern es nicht mindestens 24 Stunden vor Ende des aktuellen Zeitraums gekündigt wird.',
    manage:
      'Verwaltung und Kündigung des Abos sind jederzeit in den Einstellungen deines Apple-ID-Kontos möglich.',
  },
  android: {
    charge: 'Die Zahlung wird bei Kaufbestätigung über dein Google-Play-Konto abgerechnet.',
    renewal:
      'Das Abo verlängert sich automatisch zum oben genannten Preis, sofern es nicht mindestens 24 Stunden vor Ende des aktuellen Zeitraums gekündigt wird.',
    manage:
      'Verwaltung und Kündigung des Abos sind jederzeit im Google Play Store unter „Konto → Zahlungen und Abos → Abos“ möglich.',
  },
  web: {
    charge:
      'Die Zahlung wird bei Kaufbestätigung über das von dir gewählte Zahlungsmittel abgerechnet.',
    renewal:
      'Das Abo verlängert sich automatisch zum oben genannten Preis, sofern es nicht vor Ende des aktuellen Abrechnungszeitraums gekündigt wird. Ein verlängertes Jahresabo ist jederzeit mit einem Monat Frist kündbar; den Rest erstatten wir anteilig.',
    manage:
      'Kündigen kannst du jederzeit im Eltern-Bereich über „Abo kündigen“ oder unter „Verträge hier kündigen“ auf der Support-Seite.',
  },
};

function SubscriptionTerms({
  monthly,
  annual,
}: {
  monthly: NormalizedPackage | null;
  annual: NormalizedPackage | null;
}) {
  const terms = BILLING_TERMS[billingPlatform()];
  return (
    <div className="mt-3 rounded-lg border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground space-y-2">
      <p className="font-semibold text-foreground">Abo-Bedingungen</p>
      <ul className="space-y-1">
        {annual && (
          <li>
            <span className="font-medium text-foreground">LernZeit Premium – Jährlich</span>: {annual.priceString} pro Jahr (automatische Verlängerung).
          </li>
        )}
        {monthly && (
          <li>
            <span className="font-medium text-foreground">LernZeit Premium – Monatlich</span>: {monthly.priceString} pro Monat (automatische Verlängerung).
          </li>
        )}
      </ul>
      <p>
        {terms.charge} {terms.renewal} {terms.manage}
      </p>
      <p className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
        <Link to="/nutzungsbedingungen" target="_blank" rel="noopener noreferrer" className="underline text-foreground">
          Nutzungsbedingungen (EULA)
        </Link>
        <Link to="/datenschutz" target="_blank" rel="noopener noreferrer" className="underline text-foreground">
          Datenschutzerklärung
        </Link>
      </p>
    </div>
  );
}

// Poll the entitlement a few times after a web purchase – the RC webhook
// pipeline can take a moment to propagate before getCustomerInfo reflects it.
async function pollEntitlement(maxTries = 5, delayMs = 1500): Promise<boolean> {
  for (let i = 0; i < maxTries; i++) {
    const active = await verifyEntitlementActive();
    if (active) return true;
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPurchased?: () => void;
}

export function RevenueCatPaywall({ open, onOpenChange, onPurchased }: Props) {
  const { user } = useAuth();
  const { refresh } = usePremium();
  const [loading, setLoading] = useState(true);
  const [monthly, setMonthly] = useState<NormalizedPackage | null>(null);
  const [annual, setAnnual] = useState<NormalizedPackage | null>(null);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stripeFallbackLoading, setStripeFallbackLoading] = useState<string | null>(null);
  const rcSupported = isRevenueCatSupported();
  const isIOSNativeApp = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  const isNativeApp = Capacitor.isNativePlatform();

  // Fallback: start a Stripe Checkout in an external browser tab when RevenueCat is unreachable.
  const startStripeFallback = async (plan: 'monthly' | 'yearly') => {
    setStripeFallbackLoading(plan);
    setActionError(null);
    trackEvent('paywall_stripe_fallback_started', { plan });
    // Abgewartet: Gleich verlaesst der Browser die Seite Richtung Stripe.
    await track('checkout_started', { plan, channel: 'stripe_fallback' });
    try {
      const priceId = plan === 'yearly' ? STRIPE_YEARLY_PRICE_ID : STRIPE_MONTHLY_PRICE_ID;
      if (!priceId || !priceId.startsWith('price_')) {
        throw new Error('Preis ist derzeit nicht verfügbar.');
      }
      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: { price_id: priceId },
      });
      if (error) throw new Error(await edgeFehlertext(error, 'Checkout konnte nicht gestartet werden.'));
      const url: string | undefined = data?.url;
      if (!url) throw new Error('Checkout konnte nicht gestartet werden.');
      // Im Web Weiterleitung im selben Tab (Popup-Blocker), nativ im Systembrowser.
      if (!stripeUrlLeavesPage()) {
        toast({
          title: 'Checkout geöffnet',
          description: 'Schließ den Kauf im Browser ab – der Status wird beim nächsten App-Wechsel aktualisiert.',
        });
      }
      openStripeUrl(url);
    } catch (err: any) {
      trackEvent('paywall_stripe_fallback_failed', { plan, message: err?.message ?? 'unknown' });
      setActionError(
        err?.message
          ? `Alternative Zahlung fehlgeschlagen: ${err.message}`
          : 'Alternative Zahlung fehlgeschlagen. Bitte versuch es später erneut.'
      );
    } finally {
      setStripeFallbackLoading(null);
    }
  };

  const loadOfferings = async () => {
    if (!open) return;
    if (!rcSupported) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setActionError(null);
    trackEvent('paywall_offerings_load_started', { platform: getActivePlatform() ?? 'unknown' });
    try {
      await initRevenueCat(user?.id ?? null);
      const { monthly: m, annual: a } = await getOfferings();
      setMonthly(m);
      setAnnual(a);
      if (!m && !a) {
        trackEvent('paywall_offerings_empty', { platform: getActivePlatform() ?? 'unknown' });
        setLoadError('Derzeit sind keine Abo-Pakete verfügbar. Bitte versuch es später erneut.');
      } else {
        trackEvent('paywall_offerings_loaded', {
          has_monthly: !!m,
          has_annual: !!a,
          monthly_price: m?.priceString ?? null,
          annual_price: a?.priceString ?? null,
          platform: getActivePlatform() ?? 'unknown',
        });
      }
    } catch (err: any) {
      console.error('Load offerings failed:', err);
      trackEvent('paywall_offerings_failed', {
        message: err?.message ?? 'unknown',
        platform: getActivePlatform() ?? 'unknown',
      });
      setLoadError(
        err?.message
          ? `Angebote konnten nicht geladen werden: ${err.message}`
          : 'Angebote konnten nicht geladen werden. Bitte prüfe deine Internetverbindung.'
      );
      toast({
        title: 'Angebote nicht verfügbar',
        description: 'Wir konnten die Abos gerade nicht laden. Bitte erneut versuchen.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) trackEvent('paywall_opened', { platform: getActivePlatform() ?? 'unknown' });
    void loadOfferings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id]);

  const purchase = async (pkg: NormalizedPackage) => {
    setPurchasing(pkg.identifier);
    setActionError(null);
    const platform = getActivePlatform() ?? 'unknown';
    trackEvent('paywall_purchase_started', {
      package: pkg.identifier,
      product: pkg.productIdentifier,
      price: pkg.priceString,
      platform,
    });
    await track('checkout_started', {
      plan: planFromPackage(pkg.identifier, pkg.productIdentifier),
      channel: 'revenuecat',
    });
    try {
      const outcome = await rcPurchasePackage(pkg, { customerEmail: user?.email ?? undefined });
      if (outcome.userCancelled) {
        trackEvent('paywall_purchase_cancelled', { package: pkg.identifier, platform });
        toast({ title: 'Kauf abgebrochen', description: 'Du kannst jederzeit erneut starten.' });
        return;
      }
      // On web (RC Web Billing / Stripe) the entitlement webhook may lag a
      // moment. Poll a few times so the paywall refreshes without a manual reload.
      let active = outcome.active;
      if (!active) {
        active = platform === 'web' ? await pollEntitlement() : await verifyEntitlementActive();
      }
      await refresh();
      if (active) {
        trackEvent('paywall_purchase_completed', {
          package: pkg.identifier,
          product: pkg.productIdentifier,
          platform,
        });
        trackEvent('entitlement_activated', { source: platform === 'web' ? 'revenuecat_web' : 'revenuecat_native' });
        // Das wichtigste Ereignis im ganzen System. Es wird abgewartet,
        // bevor der Dialog schliesst.
        await track('subscription_purchased', {
          plan: planFromPackage(pkg.identifier, pkg.productIdentifier),
          channel: 'revenuecat',
        });
        toast({ title: 'Willkommen bei Premium!', description: 'Alle Funktionen sind jetzt freigeschaltet.' });
        onPurchased?.();
        onOpenChange(false);
      } else {
        trackEvent('paywall_purchase_pending', { package: pkg.identifier, platform });
        toast({
          title: 'Kauf verarbeitet',
          description: 'Der Kauf wurde übermittelt, ist aber noch nicht aktiv. Bitte in Kürze „Käufe wiederherstellen“ nutzen.',
        });
        setActionError('Kauf abgeschlossen, aber Premium konnte nicht aktiviert werden. Bitte tippe auf „Käufe wiederherstellen“.');
      }
    } catch (err: any) {
      console.error('Purchase failed:', err);
      trackEvent('paywall_purchase_failed', {
        package: pkg.identifier,
        platform,
        message: err?.message ?? 'unknown',
      });
      toast({
        title: 'Kauf fehlgeschlagen',
        description: err?.message ?? 'Bitte versuch es erneut.',
        variant: 'destructive',
      });
      setActionError(
        err?.message
          ? `Kauf fehlgeschlagen: ${err.message}`
          : 'Kauf fehlgeschlagen. Bitte versuch es erneut.'
      );
    } finally {
      setPurchasing(null);
    }
  };

  const restore = async () => {
    setRestoring(true);
    setActionError(null);
    const platform = getActivePlatform() ?? 'unknown';
    trackEvent('paywall_restore_started', { platform });
    try {
      let active = await rcRestorePurchases();
      if (!active) active = await verifyEntitlementActive();
      await refresh();
      if (active) {
        trackEvent('paywall_restore_completed', { platform });
        trackEvent('entitlement_activated', { source: 'restore' });
        toast({ title: 'Käufe wiederhergestellt', description: 'Premium ist wieder aktiv.' });
        onOpenChange(false);
      } else {
        trackEvent('paywall_restore_empty', { platform });
        toast({ title: 'Keine Käufe gefunden', description: 'Es sind aktuell keine aktiven Abos hinterlegt.' });
        setActionError('Keine aktiven Käufe gefunden.');
      }
    } catch (err: any) {
      console.error('Restore failed:', err);
      trackEvent('paywall_restore_failed', { platform, message: err?.message ?? 'unknown' });
      toast({
        title: 'Wiederherstellung fehlgeschlagen',
        description: err?.message ?? 'Bitte versuch es erneut.',
        variant: 'destructive',
      });
      setActionError(
        err?.message
          ? `Wiederherstellung fehlgeschlagen: ${err.message}`
          : 'Wiederherstellung fehlgeschlagen. Bitte versuch es erneut.'
      );
    } finally {
      setRestoring(false);
    }
  };

  // If RevenueCat is not supported (e.g. Web without a Web Billing key, or Android
  // before the RC Android key is set), show the direct Stripe checkout fallback UI.
  if (!rcSupported) {
    // On native (iOS/Android) we must not offer a Stripe web checkout –
    // App Store / Play Store policy requires in-app purchases only.
    if (isNativeApp) {
      return (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-2">
                <Crown className="h-6 w-6 text-warning" />
                <DialogTitle>LernZeit Premium</DialogTitle>
              </div>
              <DialogDescription>
                Der Kauf ist momentan nicht verfügbar. Bitte versuch es später erneut.
              </DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      );
    }
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Crown className="h-6 w-6 text-warning" />
              <DialogTitle>LernZeit Premium</DialogTitle>
            </div>
            <DialogDescription>
              Schalte alle Funktionen für deine Familie frei.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Button
              className="w-full"
              onClick={() => void startStripeFallback('yearly')}
              disabled={stripeFallbackLoading !== null}
            >
              {stripeFallbackLoading === 'yearly' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Jährlich – im Browser bezahlen
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => void startStripeFallback('monthly')}
              disabled={stripeFallbackLoading !== null}
            >
              {stripeFallbackLoading === 'monthly' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Monatlich – im Browser bezahlen
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // Platform is available via getActivePlatform() if UI needs to branch later.

  const features = [
    'Alle Fächer & Klassenstufen',
    'Individueller Lernplan',
    'Detaillierte Fortschrittsanalyse',
    'Bildschirmzeit-Belohnungen anpassen',
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Crown className="h-6 w-6 text-warning" />
            <DialogTitle>LernZeit Premium</DialogTitle>
          </div>
          <DialogDescription>
            Schalte alle Funktionen für deine Familie frei.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2 py-2">
          {features.map((f) => (
            <li key={f} className="flex items-center gap-2 text-sm">
              <Check className="h-4 w-4 text-primary" />
              {f}
            </li>
          ))}
        </ul>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="text-xs text-muted-foreground">Angebote werden geladen …</p>
          </div>
        ) : loadError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-3">
            <div className="flex items-start gap-2 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{loadError}</span>
            </div>
            <Button size="sm" variant="outline" className="w-full" onClick={() => void loadOfferings()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Erneut versuchen
            </Button>
            {!isNativeApp && (
              <div className="pt-2 border-t space-y-2">
                <p className="text-xs text-muted-foreground text-center">
                  Alternativ per Kreditkarte / SEPA bezahlen:
                </p>
                <Button
                  size="sm"
                  className="w-full"
                  onClick={() => void startStripeFallback('yearly')}
                  disabled={stripeFallbackLoading !== null}
                >
                  {stripeFallbackLoading === 'yearly' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Jährlich – im Browser bezahlen
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => void startStripeFallback('monthly')}
                  disabled={stripeFallbackLoading !== null}
                >
                  {stripeFallbackLoading === 'monthly' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Monatlich – im Browser bezahlen
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {actionError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 flex items-start gap-2 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{actionError}</span>
              </div>
            )}
            {annual && (
              <Card
                className="p-4 border-2 border-primary cursor-pointer hover:bg-accent transition"
                onClick={() => !purchasing && purchase(annual)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">Jährlich</span>
                      <span className="text-xs bg-primary text-primary-foreground rounded-full px-2 py-0.5">
                        Beliebt
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">Bester Preis pro Monat</p>
                  </div>
                  <div className="text-right">
                    {purchasing === annual.identifier ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <span className="font-bold text-lg">{annual.priceString}</span>
                    )}
                  </div>
                </div>
              </Card>
            )}
            {monthly && (
              <Card
                className="p-4 border cursor-pointer hover:bg-accent transition"
                onClick={() => !purchasing && purchase(monthly)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold">Monatlich</span>
                    <p className="text-xs text-muted-foreground">Flexibel monatlich kündbar</p>
                  </div>
                  <div className="text-right">
                    {purchasing === monthly.identifier ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <span className="font-bold text-lg">{monthly.priceString}</span>
                    )}
                  </div>
                </div>
              </Card>
            )}
            {!annual && !monthly && (
              <p className="text-sm text-center text-muted-foreground py-4">
                Keine Angebote verfügbar.
              </p>
            )}
          </div>
        )}

        <div className="pt-2 border-t">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={restore}
            disabled={restoring}
          >
            {restoring ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            Käufe wiederherstellen
          </Button>
          <SubscriptionTerms monthly={monthly} annual={annual} />
        </div>
      </DialogContent>
    </Dialog>
  );
}