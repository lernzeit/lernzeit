import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { CheckCircle, ChevronLeft, ChevronRight, Loader2, Share2, Smartphone, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QrCode } from '@/components/QrCode';
import { useToast } from '@/hooks/use-toast';
import { unregisterPushDevice } from '@/hooks/useOneSignal';
import { trackFireAndForget } from '@/lib/analytics';
import { buildInviteLink, shareInviteLink } from '@/lib/inviteLink';
import { kindangabenFehler } from '@/lib/kindangaben';
import { anKindUebergeben, einladungAnlegen, kinderkontoAnlegen, kindVerknuepfen, type Kinderkonto } from '@/lib/kindVerbinden';

interface KindVerbindenProps {
  parentId: string;
  /** Noch offener Einladungscode, z. B. nach der Erinnerung am nächsten Tag */
  offenerCode?: string;
  /** false = E-Mail noch nicht bestätigt, null = noch nicht geprüft */
  emailBestaetigt: boolean | null;
  onSpaeter: () => void;
  /** Einladung ist raus oder Kind verbunden: Übersicht zeigen */
  onFertig: () => Promise<void> | void;
}

type Schritt = 'wahl' | 'eigenes' | 'eingeladen' | 'dieses' | 'verbunden';

const FELD = 'h-12 text-base';

/** Erster Schritt eines Elternkontos ohne Kind: „Wo lernt dein Kind?“ (31.12.2026). */
export function KindVerbinden({ parentId, offenerCode, emailBestaetigt, onSpaeter, onFertig }: KindVerbindenProps) {
  const { toast } = useToast();
  const [schritt, setSchritt] = useState<Schritt>(offenerCode ? 'eingeladen' : 'wahl');
  const [code, setCode] = useState(offenerCode ?? '');
  const [einwilligung, setEinwilligung] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [klasse, setKlasse] = useState<number | null>(null);
  const [benutzername, setBenutzername] = useState('');
  const [passwort, setPasswort] = useState('');
  const [konto, setKonto] = useState<Kinderkonto | null>(null);
  const [sitzung, setSitzung] = useState<Session | null>(null);
  const titel = useRef<HTMLHeadingElement>(null);
  const ersterSchritt = useRef(true);

  // Beim Wechsel oben anfangen, auch für Vorleseprogramme
  useEffect(() => {
    if (ersterSchritt.current) { ersterSchritt.current = false; return; }
    window.scrollTo({ top: 0 });
    titel.current?.focus();
  }, [schritt]);

  const weiter = (ziel: Schritt) => { setFehler(null); setSchritt(ziel); };

  const teilen = async (c: string) => {
    const { method } = await shareInviteLink(c);
    if (method === 'clipboard') toast({ title: 'Link kopiert', description: 'Füge ihn in eine Nachricht an dein Kind ein.' });
    else if (method === 'failed') toast({ title: 'Teilen hat nicht geklappt', description: 'Nimm den QR-Code oder den Code zum Abtippen.' });
  };

  /** Neuer Code mit Einwilligung; schlägt es fehl, steht der Grund auf der Seite. */
  const neuerCode = async (): Promise<string> => {
    const c = await einladungAnlegen(parentId, new Date().toISOString());
    trackFireAndForget('invitation_code_created', {});
    setCode(c);
    return c;
  };

  const einladen = async () => {
    setLaeuft(true);
    setFehler(null);
    try {
      const c = code || await neuerCode();
      weiter('eingeladen');
      await teilen(c);
    } catch (e) {
      console.error('Einladung fehlgeschlagen:', e);
      setFehler('Die Einladung konnte nicht erstellt werden. Prüfe die Internetverbindung und versuche es noch einmal.');
    } finally {
      setLaeuft(false);
    }
  };

  const anlegen = async (e: React.FormEvent) => {
    e.preventDefault();
    const angaben = { name, klasse, benutzername, passwort };
    const hinweis = kindangabenFehler(angaben);
    if (hinweis) { setFehler(hinweis); return; }
    setLaeuft(true);
    setFehler(null);
    let k = konto;
    let c = code;
    try {
      if (!c) c = await neuerCode();
      if (!k) {
        k = await kinderkontoAnlegen(angaben, c);
        setKonto(k);
        // role: 'child' hält das Ereignis von Werbeplattformen fern
        trackFireAndForget('sign_up_completed', { role: 'child', method: 'eltern' });
      }
      setSitzung(await kindVerknuepfen(k, passwort, c));
      trackFireAndForget('invitation_code_redeemed', { role: 'child' });
      weiter('verbunden');
    } catch (err) {
      console.error('Kind anlegen fehlgeschlagen:', err);
      if (k) {
        setCode(''); // der nächste Versuch nimmt einen frischen Code
        setFehler('Das Konto ist angelegt, aber noch nicht verbunden. Tippe noch einmal auf „Verbinden“.');
      } else {
        setFehler(err instanceof Error && c ? err.message : 'Das hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.');
      }
    } finally {
      setLaeuft(false);
    }
  };

  const uebergeben = async () => {
    if (!sitzung) return;
    setLaeuft(true);
    setFehler(null);
    try {
      await unregisterPushDevice(parentId);
      await anKindUebergeben(sitzung);
      // Bis zum Neuladen kann die Seite des Kindes kurz erscheinen und seine Erklärseiten als gesehen merken
      try { localStorage.removeItem(`lernzeit_onboarding_${sitzung.user.id}`); } catch { /* egal */ }
      // Neu laden: Auf der Seite des Kindes darf nichts vom Elternkonto übrig bleiben (Werbemessung, Mitteilungen)
      window.location.replace('/');
    } catch (e) {
      console.error('Übergabe fehlgeschlagen:', e);
      setFehler('Die Anmeldung hat nicht geklappt. Versuche es noch einmal, oder melde dich ab und mit den Daten deines Kindes an.');
      setLaeuft(false);
    }
  };

  const ueberschrift = (text: string) => (
    <h1 ref={titel} tabIndex={-1} className="text-[1.75rem] font-extrabold leading-tight text-tinte outline-none">{text}</h1>
  );
  const zurueck = (ziel: Schritt) => (
    <button type="button" onClick={() => weiter(ziel)} disabled={laeuft} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-primary">
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      Zurück
    </button>
  );
  const meldung = fehler && <p role="alert" className="text-sm font-bold text-rotstift">{fehler}</p>;
  const einwilligungsfeld = (
    <div className="flex items-start gap-3 rounded-[20px] bg-card p-4 ring-1 ring-inset ring-karo">
      <Checkbox
        id="einwilligung-kind"
        className="mt-0.5 h-5 w-5"
        checked={einwilligung}
        onCheckedChange={(v) => setEinwilligung(v === true)}
        disabled={emailBestaetigt === false || !!konto}
      />
      <label htmlFor="einwilligung-kind" className="cursor-pointer text-sm leading-relaxed text-muted-foreground">
        Ich stimme den <Link to="/nutzungsbedingungen" className="text-primary underline">Nutzungsbedingungen</Link> zu und erteile als
        Erziehungsberechtigte/r die Einwilligung zur Datenverarbeitung für mein Kind gemäß Art. 8 DSGVO
        (<Link to="/datenschutz" className="text-primary underline">Datenschutzerklärung</Link>).
      </label>
    </div>
  );
  const mailHinweis = emailBestaetigt === false && (
    <p role="alert" className="text-sm font-bold text-rotstift">Bitte bestätige zuerst deine E-Mail-Adresse.</p>
  );
  const gesperrt = laeuft || !einwilligung || emailBestaetigt === false;

  return (
    <section className="mx-auto flex min-h-[calc(100dvh-9rem)] w-full max-w-xl min-w-0 flex-col pt-2" aria-live="polite">
      {schritt === 'wahl' && (
        <div className="flex flex-1 flex-col gap-6">
          <div className="space-y-2">
            {ueberschrift('Wo lernt dein Kind?')}
            <p className="text-muted-foreground">Danach löst es Aufgaben, sammelt Bildschirmzeit und fragt dich, wenn es sie nutzen möchte.</p>
          </div>
          <div className="space-y-3">
            {([
              ['eigenes', 'eigenes_geraet', Smartphone, 'Auf seinem eigenen Handy oder Tablet', 'Du schickst eine Einladung oder zeigst einen QR-Code.'],
              ['dieses', 'dieses_geraet', Users, 'Auf diesem Gerät', 'Du legst das Konto hier an und gibst das Gerät weiter.'],
            ] as const).map(([ziel, weg, Symbol, text, dazu]) => (
              <button
                key={ziel}
                type="button"
                onClick={() => { trackFireAndForget('verbinden_weg', { weg }); weiter(ziel); }}
                className="flex w-full items-center gap-4 rounded-[24px] bg-card p-5 text-left ring-1 ring-inset ring-karo transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Symbol className="h-6 w-6" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold leading-snug text-tinte">{text}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{dazu}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="mt-auto pb-4 text-center">
            <Button variant="link" className="text-muted-foreground" onClick={() => { trackFireAndForget('verbinden_weg', { weg: 'spaeter' }); onSpaeter(); }}>
              Später
            </Button>
          </div>
        </div>
      )}

      {schritt === 'eigenes' && (
        <div className="space-y-5">
          {zurueck('wahl')}
          <div className="space-y-2">
            {ueberschrift('Lade dein Kind ein')}
            <p className="text-muted-foreground">Dein Kind öffnet den Link auf seinem Gerät und legt dort sein Konto an. Es ist dann sofort mit dir verbunden.</p>
          </div>
          {mailHinweis}
          {einwilligungsfeld}
          {meldung}
          <Button size="lg" className="w-full text-base" onClick={() => void einladen()} disabled={gesperrt}>
            {laeuft ? <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" /> : <Share2 className="mr-2 h-5 w-5" aria-hidden="true" />}
            Einladung senden
          </Button>
        </div>
      )}

      {schritt === 'eingeladen' && (
        <div className="space-y-5">
          <div className="space-y-2">
            {ueberschrift('Jetzt ist dein Kind dran')}
            <p className="text-muted-foreground">Sitzt es neben dir? Dann scannt es den QR-Code mit der Kamera seines Handys.</p>
          </div>
          <div className="rounded-[24px] bg-card p-5 text-center ring-1 ring-inset ring-karo">
            <QrCode inhalt={buildInviteLink(code)} titel="QR-Code mit dem Einladungslink" className="mx-auto h-52 w-52" />
            <p className="mt-3 text-sm text-muted-foreground">Oder in LernZeit diesen Code eintippen:</p>
            <p className="tabular mt-1 text-3xl font-extrabold tracking-[0.2em] text-tinte">{code}</p>
            <p className="mt-1 text-sm text-muted-foreground">Link und Code gelten 7 Tage.</p>
          </div>
          <Button size="lg" variant="outline" className="w-full text-base" onClick={() => void teilen(code)}>
            <Share2 className="mr-2 h-5 w-5" aria-hidden="true" />
            Einladung noch einmal senden
          </Button>
          <Button size="lg" className="w-full text-base" onClick={() => void onFertig()}>Zur Übersicht</Button>
          <div className="pb-4 text-center">
            <Button variant="link" className="text-muted-foreground" onClick={() => weiter('wahl')}>Doch auf diesem Gerät</Button>
          </div>
        </div>
      )}

      {schritt === 'dieses' && (
        <form className="space-y-5 pb-6" onSubmit={(e) => void anlegen(e)} onChange={() => { if (!konto) setFehler(null); }} noValidate>
          {!konto && zurueck('wahl')}
          <div className="space-y-2">
            {ueberschrift('Konto für dein Kind')}
            <p className="text-muted-foreground">Mit Benutzername und Passwort meldet sich dein Kind später selbst an. Schreibt euch beides auf.</p>
          </div>
          {mailHinweis}
          <fieldset disabled={!!konto || laeuft} className="space-y-4">
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kind-name">Name</Label>
                <Input id="kind-name" className={FELD} autoComplete="off" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kind-klasse">Klasse</Label>
                <select
                  id="kind-klasse"
                  value={klasse ?? ''}
                  onChange={(e) => setKlasse(Number(e.target.value) || null)}
                  className="block h-12 w-24 rounded-xl border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">–</option>
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kind-benutzername">Benutzername</Label>
              <Input
                id="kind-benutzername" className={FELD} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                placeholder="z. B. max2015" value={benutzername}
                onChange={(e) => setBenutzername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20).toLowerCase())}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kind-passwort">Passwort</Label>
              <Input
                id="kind-passwort" className={FELD} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                placeholder="Mindestens 6 Zeichen" value={passwort} onChange={(e) => setPasswort(e.target.value)}
              />
            </div>
          </fieldset>
          {einwilligungsfeld}
          {meldung}
          <Button type="submit" size="lg" className="w-full text-base" disabled={gesperrt}>
            {laeuft && <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />}
            {konto ? 'Verbinden' : 'Konto anlegen'}
          </Button>
        </form>
      )}

      {schritt === 'verbunden' && (
        <div className="space-y-5">
          <CheckCircle className="h-12 w-12 text-gruen-text" aria-hidden="true" />
          <div className="space-y-2">
            {ueberschrift(`${name.trim()} ist mit dir verbunden`)}
            <p className="text-muted-foreground">
              Benutzername: <b className="text-tinte">{benutzername}</b>
            </p>
          </div>
          <p className="rounded-[20px] bg-card p-4 text-sm text-muted-foreground ring-1 ring-inset ring-karo">
            Beim Übergeben wirst du hier abgemeldet. Anfragen genehmigst du mit deinem eigenen Konto, am besten auf deinem Handy.
          </p>
          {meldung}
          <Button size="lg" className="w-full text-base" onClick={() => void uebergeben()} disabled={laeuft}>
            {laeuft && <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />}
            Jetzt an dein Kind übergeben
          </Button>
          <div className="text-center">
            <Button variant="link" className="text-muted-foreground" onClick={() => void onFertig()} disabled={laeuft}>Erst zur Übersicht</Button>
          </div>
        </div>
      )}
    </section>
  );
}
