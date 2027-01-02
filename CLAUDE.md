# LernZeit — Hinweise für Claude

## Wie gebaut und ausgeliefert wird

| Plattform | Weg |
|---|---|
| Web | Push auf `main` → Lovable übernimmt → Veröffentlichen per Lovable (`deploy_project`) |
| iOS | Codemagic, Workflow `ios-release`, **von Hand gestartet** → TestFlight |
| Android | **Android Studio beim Betreiber**, aus dem Ordner `android/` dieses Repos |
| Edge Functions | GitHub-Workflow `deploy-supabase.yml` spielt bei jedem Push auf `main`, der `supabase/functions/` ändert, alle Funktionen ein (seit 03.10.2026 mit gültigem `SUPABASE_ACCESS_TOKEN`; erster Lauf erfolgreich). Danach den Lauf prüfen (`actions_list` → Ergebnis `success`). Änderungen nur an `supabase/config.toml` lösen ihn nicht aus – dann von Hand starten (`workflow_dispatch`). Lovable spielt daneben manchmal selbst ein |

Versionsnummer (Wunsch des Betreibers, 24.10.2026): Sobald es heißt „wir arbeiten an einem neuen Build“,
setzt Claude die Version selbst hoch – iOS `IOS_MARKETING_VERSION` in `codemagic.yaml` (Apple nimmt keine
Builds für eine schon freigegebene Version an). Schema: Fehlerbehebung/kleine Änderungen = dritte Stelle
(2.1.0 → 2.1.1), neue Funktionen = zweite Stelle (2.1.x → 2.2.0), großer Umbau = erste Stelle. Stand:
iOS 2.3.0 (Ausgabe Januar 2027, Texte `docs/store-texte-2.3.0.md`; davor 2.2.0 vom 29.10.2026). Android (`versionCode`/`versionName` in `android/app/build.gradle`, zuletzt 19 / 2.1.1, gebaut 24.10.2026 beim Betreiber, im Repo noch 18 / 2.0.1)
nur nach Rücksprache ändern – `android/` fasst Claude sonst nicht an.

Folgen daraus:

- Vor jedem Android-Studio-Build: `git pull`, `npm install`, `npm run build`,
  `npx cap sync android`. Der Web-Teil der App
  (`android/app/src/main/assets/public`) steht nicht im Repo — ohne Build und
  Sync läuft die Android-App mit altem Code, auch wenn `main` neu ist.
- Für Android gilt, was in `android/` im Repo steht — auch
  `android/app/src/main/AndroidManifest.xml` (App-Links für lernzeit.app,
  Schema `de.lernzeit.app`). Der Codemagic-Workflow `android-release` wird
  nicht benutzt; er würde `android/` löschen und neu erzeugen.
- iOS dagegen entsteht bei jedem Build neu (`npx cap add ios`). Änderungen an
  `Info.plist`, Entitlements oder Projektdatei gehören deshalb in die Patch-
  Schritte von `codemagic.yaml`, nicht in den Ordner `ios/`.
- Der iOS-Build nutzt seit 26.12.2026 `npm ci` (Versionen aus `package-lock.json`), nie `@latest`: Capacitor 9 brach den Build ab.
  Native Pakete im Lockfile = Stand vom 24.10.2026 (iOS 2.1.1); OneSignal nie unter 5.6.1 (vorher ohne `Package.swift`, iOS-Build bricht ab).
  Neue Capacitor-Hauptversion = eigene Aufgabe (core, cli, ios, android und alle Plugins zusammen, danach Gerätetest);
  ebenso Vite, React Router und Zod. Am 30.12.2026 kamen nur Fehlerbehebungen der Build-Werkzeuge dazu, native Pakete unverändert.
- Web-Änderungen erreichen die Apps erst mit einem neuen App-Build — die Apps
  enthalten den Web-Teil fest eingebaut.
- Eine Edge Function, die nur per MCP eingespielt wurde und nicht in `main`
  steht, überschreibt Lovable beim nächsten Commit auf `supabase/functions/`.
  Was live laufen soll, gehört deshalb immer auch nach `main`.
- Jede Edge Function braucht einen Eintrag `[functions.<name>]` mit `verify_jwt` in
  `supabase/config.toml`. Fehlt er, spielt die CLI sie mit `verify_jwt = true` ein (bis
  03.10.2026 fehlten 9, u. a. `send-push`). Aus dem Repo entfernte Funktionen laufen in Supabase weiter:
  Namen in `supabase/alte-funktionen.txt` eintragen; gelöscht werden sie, wenn der Betreiber den Workflow von Hand
  mit dem Haken „alte Funktionen löschen“ startet.

## Lovable ablösen (Stand 03.10.2026)

Ziel und Ablauf (26.12.2026): `docs/lovable-umzug.md` – IONOS Deploy Now, vorbereitet, noch nicht umgestellt. Serverregeln in
`public/.htaccess`: Neue Route in `App.tsx` ohne Vorrendern = dort eintragen, sonst später 404. Prüfen:
`npm run test:hosting -- https://<adresse>`.

Geprüft im Code, in Supabase und per Rückfrage an Lovable: Datenbank (eigene
Supabase-Organisation „LernZeit“), Auth, Login-Mails (IONOS-SMTP), KI (Gemini/
OpenRouter, 0 Aufrufe ans Lovable-Gateway in 30 Tagen), Cron und Push hängen nicht an
Lovable. An Lovable hängen nur noch:
- Hosting von lernzeit.app und www (A-Records auf 185.158.133.1, TXT `_lovable`),
  einschließlich `public/.well-known/` (App-Links für iOS und Android) und SPA-Fallback.
- Bei IONOS ein verknüpfter „Third Party Service“: A-Einträge `@` und `www` der Website
  plus alte OneSignal-DKIM-Einträge unter `mail`. Ändern deaktiviert die ganze Gruppe samt
  Website – beim Hosting-Umzug erst den Service lösen, dann neu eintragen.
  E-Mail-Versand (OneSignal) deshalb über `post.lernzeit.app`, nicht `mail`.
  Die alten OneSignal-Einträge unter `mail` (SPF, os1/os2, `_osauth`, `email.mail`) beim
  Umzug mit aufräumen. Erledigt am 03.10.2026: NS-Delegation von `mail` an Lovable,
  Resend- und SES-Einträge gelöscht; DMARC berichtet an `info@lernzeit.app`.
- OneSignal-Standardabsender ist noch `mail@lernzeit.app` (nicht eingerichtet): jede
  Versand-Funktion gibt `email_from_address: hallo@post.lernzeit.app` selbst an.
Die Fassungen von `analyze-feedback`, `ai-question-generator` und `generate-learning-plan`
ohne Lovable-Schlüssel sind seit 03.10.2026 eingespielt; `LOVABLE_API_KEY` kann aus den
Supabase-Secrets gelöscht werden.

## E-Mails an Eltern und Support (Stand 04.10.2026)

- Service-Mails (`service-mails`, Cron `service-mails-taeglich` 07:13 UTC): Hilfe beim
  Einrichten, Erinnerung nach einer Woche, Testphase endet (mit/ohne Kind). Nur Service,
  keine Feedback-Bitten per Mail (BGH VI ZR 225/17) — Gründe fragt die App ab. Einzige Ausnahme: `nachfrage-mails`,
  siehe „Agenten und Cockpit“.
  Auswahl `service_mail_auswahl()`, Protokoll `service_mail_versand`.
- Support-Postfach info@lernzeit.app: Funktion `support-postfach` (IMAP/SMTP bei IONOS,
  Secret `IONOS_POSTFACH_PASSWORT`; `mailparser`/`nodemailer` aktuell halten, Mails kommen von Fremden), Regeln in
  `docs/support/leitfaden.md`, Protokoll
  `support_postfach_protokoll`. Aus der Claude-Umgebung selbst geht kein IMAP (nur HTTPS).

## Agenten und Cockpit (Stand 30.12.2026)

- Geplante Claude-Aufgaben (Produkt, Entwicklung, Social Media, Kommentare, Abwanderung) tauschen sich über Supabase mit dem Cockpit aus; dort
  entscheidet der Betreiber. Aufträge, Zahlen und Pläne stehen im Repo des Cockpits, nie hier (öffentlich). Karten `agenten_vorschlaege`, Berichte
  `agenten_laeufe`, Schalter `agenten_schalter`, Beiträge `social_beitraege`, Beobachtungen `social_trends`.
- `agent_*` = nur Service-Rolle bzw. Datenbankzugang (Agenten), `agenten_*` und `social_*` = Admins, prüfen die Rolle selbst. Geschrieben wird nur über
  diese Funktionen. Test mit lokalem PostgreSQL 16: `scripts/test-agenten.sh` (Rechte, Abläufe, Grenzen).
- Freigegebenes sammelt der Branch `claude/naechste-version` (ein Pull Request „Nächste Version“, Entwurf). Nach `main` kommt er nur mit der im Cockpit
  freigegebenen Monatsausgabe; erst dann werden seine Migrationen angewendet.
- Beiträge für Facebook, Instagram und TikTok (Reels und Karussells): `npm run social:beitrag -- <datei>` (Anleitung `werbung/social/README.md`, Regeln `scripts/lib/beitrag-regeln.mjs`,
  `npm run test:social`). Kundenstimmen nur echt und mit Erlaubnis (`stimme` im JSON), nie erfunden (UWG, Anhang Nr. 23c). Dateien liegen auf `claude/social-medien-<Jahr>-q<n>` (`scripts/lege-medien-ab.sh`, nie nach `main`), veröffentlicht wird über Buffer.
- Bild vor Text (31.12.2026): zuerst die Bild-Formate `suchbild`, `falten`, `haende` (`scripts/lib/beitrag-bildformate.mjs`); `falten` nutzt den Falt-Simulator der App.
- Sofortstart (02.01.2027): `agenten_wecken()` (Cron `agenten-wecken`, alle 2 Min.) startet die Claude-Code-Aufgabe „LernZeit-Agenten: Sofortstart“ über ihren API-Auslöser, wenn eine
  freigegebene Aufgabe wartet; der Agent steht im Text des Aufrufs. Ein Token im Vault (`agent_start`), Grenzen in `agenten_start`. Kommentare (PC) nur nach Zeitplan.
- Search Console: Funktion `suchzahlen` (Cron `suchzahlen-woechentlich`, Sa 03:41 UTC, Secret `SEARCH_CONSOLE_SCHLUESSEL` = JSON eines Google-Dienstkontos mit Leserecht) legt Zahlen in `suchzahlen` ab, gelesen mit
  `agent_suche()` (nur Agenten). `scope: generativeAi` = Anzeigen in KI-Antworten, ohne Position. Zahlen nie ins Repo.
- `nachfrage-mails` (Cron `nachfrage-taeglich` 16:41 UTC) fragt Eltern, die stecken geblieben sind, einmal, was gefehlt hat. Das ist Werbung im Sinne des UWG
  und nur nach § 7 Abs. 3 zulässig: Es bekommen sie nur Konten, die bei der Registrierung `NachfrageHinweis` gesehen haben (Metadatum `nachfrage_hinweis`),
  nie Kinder, höchstens zehn am Tag, Schalter „Abwanderung“. Wird der Hinweistext geändert, Datum in `NACHFRAGE_HINWEIS` und Datenschutz mitziehen.
  Auswahl `nachfrage_auswahl()`, Stufen `eltern_stufen()`, Protokoll `nachfrage_versand`.

## Kind verbinden (Stand 31.12.2026)

- Elternkonto ohne Kind sieht zuerst „Wo lernt dein Kind?“ (`parent/KindVerbinden.tsx`, `lib/kindVerbinden.ts`), nicht mehr die vier Erklärseiten
  (die stehen unter Konto → Hilfe). Einwilligung (`consent_given_at`) vor jedem Code, verknüpft wird nur über `claim_invitation_code`.
  „Auf diesem Gerät“: Das neue Kinderkonto löst den Code in einem zweiten Client selbst ein; „übergeben“ tauscht die Sitzung und lädt neu.
- „Später“ blendet den Schritt 24 Stunden aus, die Karte auf „Heute“ öffnet ihn wieder. Ereignis `verbinden_weg` (eigenes_geraet, dieses_geraet, spaeter).
- Einladung geteilt (`invitation_codes.geteilt_am`, RPC `einladung_geteilt`), nach 24 Stunden nicht eingelöst: ein Push, einmal je Elternteil,
  8–20 Uhr, statt der Erinnerungen nach 24/72 Stunden. Regeln `_shared/einladung-erinnerung.ts`, gemerkt als Stufe 3 in `parent_link_reminders`.
- Test: `npm run build && npm run test:kind-verbinden`. SQL: `scripts/test-einladung.sh`.

## Proberunde vor der Registrierung (Stand 02.01.2027)

- App-Start ohne Konto: „Erste Runde ausprobieren“ und „Ich habe schon ein Konto“; auf der Website steht die Proberunde vor „Kostenlos registrieren“.
  Klasse antippen startet fünf Aufgaben (`GradeSelector`, Mathe oder Deutsch), Ende in `GameCompletionScreen`, danach `AuthForm` mit `vorgabe`
  (Rolle, Klasse). Nichts wird gutgeschrieben („Das wären …“, `lib/proberunde.ts`).
- Ohne KI und ohne Netz: Vorrat fest in `data/demoMathe.ts` und `demoDeutsch.ts`, je Klasse und Fach mindestens 12. Im `demoMode` kein Serveraufruf außer den
  Ereignissen `demo_started` (position app_start/hero), `demo_question_answered`, `demo_beendet`, `demo_konto`. Die RPC `get_demo_questions` nutzen nur noch alte Stände.
- Niemand prüft nach: Getippt wird nur, was genau eine richtige Schreibweise hat. Neue Mathe-Formulierung = Rechenweg im Test ergänzen.
  Test: `npm run build && npm run test:proberunde` (`NUR_VORRAT=1` nur die Aufgaben).

## Messung der Website (Stand 04.10.2026)

- Events gehen nur in `analytics_events` (keine Cookies, kein Drittanbieter). Gemessen wird
  nur auf `lernzeit.app`/`www` und in den Apps, nie mit `navigator.webdriver` (Vorrendern,
  Playwright, Lovable-Vorschau). Wer lokal mit Playwright testet, muss `navigator.webdriver`
  per `addInitScript` auf `false` setzen und den Host prüfen.
- Daten vor dem 04.10.2026 enthalten Builds, Vorschau-Aufrufe und Meta-Prüf-Crawler; die
  Besucherzahl ist dort um ein Vielfaches zu hoch (Lovable zählte 223 statt ~1.000 in 4 Wochen).
- Abschnitte der Startseite tragen `data-abschnitt` (hero, so_funktionierts, klecksi, ansichten, preise,
  faq, fusszeile; `klecksi` fehlt noch im Trichter-Bericht); Store-Links werden zentral im
  `AnalyticsTracker` gezählt. CTA-Positionen u. a. hero, klecksi, leiste (feste Leiste auf dem Handy), footer.
- Klecksi auf der Startseite (11.10.2026): Hero, Abschnitt `landing/KlecksiReise.tsx` (Reise malt sich
  beim Scrollen aus, Papierflieger faltet sich, gleiche Bausteine wie die App), Seitenende,
  Tintenstrich unter der Leiste, `landing/CtaLeiste.tsx`.
- Bilder der Startseite sind echte App-Bildschirme: `npm run werbung:landing` (Demo, Video) und
  `npm run werbung:app-bilder` (eingeloggt, Beispieldaten aus `scripts/lib/supabase-attrappe.mjs`;
  jeder Supabase-Aufruf wird lokal beantwortet, kein Zugriff auf die Datenbank).
- Bericht: `admin_registrierungs_trichter` / Karte im Marketing-Panel.
- Ratgeber-Artikel (`src/content/ratgeber/`) erscheinen erst mit `veroeffentlicht: true`
  und `geprueftAm` an jeder Quelle; Prüfliste `docs/ratgeber/quellenpruefung.md`.

## App-Gestaltung „Heft“ (Stand 04.10.2026)

- Logo überall `components/AppLogo.tsx` (echtes App-Icon `public/pwa-192x192.png` bzw. `app-icon-1024.png`), nie
  ein nachgebautes Buch-Symbol (bis 01.11.2026 lucide `BookOpen` auf Blau). Werbekarten nutzen dasselbe Icon.
- Gleiche Bildwelt wie die Website: Plus Jakarta Sans, Tokens `tinte`, `primary` (Blau),
  `gruen-hell`/`gruen-text`, `rotstift`, `karo` (tailwind), `.heft-karo`, `font-hand`.
  Keine Verläufe, Emoji nur bei Avatar und Stickern.
- Kind: Zeit-Uhr, Lerntage in Folge als Klecksi (seit 13.10.2026, vorher Lernpflanze; Stufen in
  `lib/klecksiLernstand.ts`, Kachel `child/LerntageKachel.tsx`; Push-Texte je App-Stand, siehe
  „Klecksi und die Heftrand-Reise“), Fächer als Hefte mit eigener Farbe und Stickern
  (Tabellen `kind_hefte`, `kind_sticker`). Sticker bei 5/5: Kind wählt selbst aus 56 (`sticker_darf_waehlen()`, `sticker_waehlen()`, Katalog = `STICKER` in `lib/hefte.ts`, nur Emoji bis Version 5), `sticker_vergeben()` (zufällig, nur die ersten 24) für alte App-Versionen. Konfetti bei 5/5 genau einmal (`triggerAllesRichtig`).
  Kind-Start (seit 05.10.2026): Uhr mit „Lernen starten“, Lernpläne, Tagesaufgabe,
  „Deine Erfolge“ (`child/LerntageKachel.tsx`). Hefte nur auf der Fächer-Seite,
  dort auch „Gestalten“.
- Spiel: Kästchen-Fortschritt, eigenes Ziffernfeld für Zahlenaufgaben, Haken/Rotstift.
- Eltern: Navigation unten (Heute, Kinder, Abo, Konto), Anfragen mit einem Tipp genehmigen (28.10.2026; Dialog nur bei unbekanntem Gerät oder Family-Link-Absprung), Regeln speichern sofort mit
  leisem Hinweis „Wird gespeichert …“ (kein Speichern-Knopf, keine Toasts).
- Website-Bilder nach App-Änderungen neu aufnehmen: `npm run build`, dann
  `npm run werbung:app-bilder` (auch Video `kind-start`) und `npm run werbung:landing`
  (FFMPEG/CHROMIUM setzen; ffmpeg mit x264/VP9/WebP z. B. aus dem PyPI-Paket `imageio-ffmpeg`,
  Chromium unter `/opt/pw-browsers/chromium`).

## Seiten für Crawler und KI-Suchen (Stand 26.10.2026)

- Vorgerendert (Puppeteer beim Build, `vite.config.ts`): `/start`, die Inhaltsseiten aus `src/content/seiten/index.ts`
  (`/bildschirmzeit-kind`, `/kindersicherung-ergaenzen`, `/lern-app-klasse-1-10`, `/vergleich`, `/preise`,
  `/hilfe/einrichtung`), Ratgeber, FAQ und Rechtsseiten. Neue Inhaltsseite = ein Eintrag dort; Route, Vorrendern,
  Sitemap und Prüfung ergeben sich daraus. Der Stamm `/` liefert in `index.html` echten Text samt Links.
- Titel, Beschreibung und JSON-LD setzt der Build selbst aus `src/content/meta.ts` und `jsonld-routen.ts`
  (`postProcess`), weil react-helmet-async beim Vorrendern nicht zuverlässig schreibt (26.10.2026: falscher Titel auf
  /faq, /widerruf, /support, kein JSON-LD auf Artikeln). Eine neue Seite mit eigenem `Seo` braucht dort einen Eintrag,
  sonst meldet `npm run build` (verify-prerender) „Standardtitel“.
- JSON-LD: Organization, SoftwareApplication (Preise), FAQPage, VideoObject, Article, BreadcrumbList; `public/llms.txt`.
- Texte folgen `docs/funktionsstand.md` und `docs/projektanweisungen-aenderungen-2026-10-24.md`: iPhone Sperre und
  Entsperren automatisch, Eltern genehmigen immer von Hand, Android nur Family Link; nie „unumgehbar“ oder „Sperre
  immer aktiv“.

## Werbemessung (Stand 31.10.2026)

- Google-Tag (`AW-18531716505`) und Meta-Pixel (`1463780805688443`) nur im Browser auf lernzeit.app, nur nach Einwilligung
  (`WerbeEinwilligung.tsx`, „Werbe-Einstellungen“ im Seitenfuß), nur auf Seiten für Erwachsene, nie in den Apps, nie für Kinder.
  Meta bekommt PageView auf diesen Seiten (seit 31.10.2026). „Registrierung abgeschlossen“ eines Elternkontos erst nach
  bestätigter E-Mail, einmal je Konto: RPC `werbe_conversion_beanspruchen()` (Tabelle `werbe_conversions`, liefert die
  `transaction_id` nur beim ersten Mal, nie für Test-/Kinder-/Altkonten), Aufruf nach Anmeldung/Zustimmung; dafür lädt
  das Tag auch auf `/` beim angemeldeten, bestätigten Elternkonto. `/` → `/start` behält die Adresszeile (fbclid/gclid).
  Prüfbericht `docs/tracking-pruefbericht-2026-10-31.md`. Notaus `ad_settings.tags_enabled` (seit 28.10.2026 `true`, vom Betreiber eingeschaltet;
  Entscheidung und Ausschalten: `docs/conversion-tracking-2026-10-26.md`). Test: `npm run test:werbemessung`.
- Neue Seiten mit Werbemessung nur in `MARKETING_PFADE` (`lib/werbemessung.ts`) eintragen; nie auf `/` (außer der Conversion
  oben), nie auf Kinderseiten. Einwilligung Fassung 2 (`EINWILLIGUNG_VERSION`); bei neuen Zwecken erhöhen.

## Rechtstexte (Stand 04.10.2026)

- Impressum, Datenschutz, Nutzungsbedingungen, `/widerruf` (Belehrung, Muster-Formular,
  „Vertrag widerrufen“ nach § 356a BGB) und `/kuendigen` („Verträge hier kündigen“ nach
  § 312k BGB) im Rahmen `RechtsSeite`. Beide Formulare → Funktion `vertragserklaerung` →
  Tabelle `vertragserklaerungen` + Eingangsbestätigung per IONOS-SMTP; ausgeführt wird von
  Hand in Stripe (`docs/support/leitfaden.md`). Offene Punkte für Betreiber und Kanzlei:
  `docs/rechtstexte-pruefung.md`. Texte tragen einen festen Stand – bei Änderungen anpassen.

## Lernplan aus Fotos (Stand 04.10.2026)

- Premium: Eltern laden bis zu 10 Fotos (Heft/Buch/Arbeitsblatt) im Lernplan-Formular hoch
  (`parent/FotoAuswahl.tsx`, verkleinert auf 1600 px, ohne Bildangaben). `generate-learning-plan`
  liest den Stoff mit `_shared/lernstoff-fotos.ts` aus (use_case `lernstoff_fotos`, Gemini 3.8 Flash,
  ~0,5 Cent je Foto) und speichert nur den Text in `learning_plans.lernstoff`; die Fotos nie.
- `ai-question-generator` holt den Stoff über `learningPlanId` (nur Kind/Elternteil des Plans);
  solche Fragen gehen nicht in `ai_question_cache`.
- Prüfen mit den künstlichen Seiten in `docs/testdaten/` (Prüfzugang nur mit Service-Rolle).
- Länge: so viele Tage wie bis zum Test, höchstens 5 (ohne Datum 5). Fach ist freiwillig
  („Automatisch erkennen“): gewählt → Fotos → Stichworte → Flash Lite (`lernplan_fach`) →
  sonst fragt die App. Regeln mit Tests in `_shared/lernplan-regeln.ts`.
- Tag 1 ist der Tag, an dem das Kind den Plan zum ersten Mal öffnet (`learning_plans.gestartet_am`,
  RPC `lernplan_starten`), nicht der Erstellungstag. Ist der Test näher als das Planende, springt
  der Plan vor, sodass der letzte Tag vor dem Test liegt (`src/lib/lernplan.ts`,
  `npm run test:lernplan`). Kind-Start und Fächer-Seite zeigen alle laufenden Pläne.

## Fragen-Erzeugung (Stand 05.10.2026)

- `ai-question-generator` nutzt ein Werkzeug-Schema mit getypten Feldern (`options` string[],
  `correct_option` = Wortlaut der richtigen Option, `pairs` {left,right}[], `correct_answer` string); `uebertrageGetypteFelder()`
  bringt sie ins alte Format. Ohne Typen lieferte Gemini Listen als `"["` (bis 88 % verworfen).
- Formatfehler stehen mit Rohantwort im Funktionsprotokoll (`🧾 Roh …`). Kontrolle:
  `query_logs` nach `Unrenderable` bzw. `Cache fallback: serving` zählen.
- Auswahlfragen (26.12.2026): Das Live-Modell nennt die richtige Option im Wortlaut, die Position bestimmt der Server
  (`indexDerRichtigenOption`). Vorher nannte es eine Nummer und zählte oft ab 1 → die Option NACH der richtigen galt als Lösung.
- Auszeichnungen (24.10.2026): HTML, `**fett**`, `_kursiv_` und Verweise wie „das unterstrichene Wort“ kann die App
  nicht darstellen → `hatAuszeichnung()` verwirft sie; Optionen ganz in Anführungszeichen verlieren diese
  (`ohneRahmenZitat`, beides in `_shared/choice-options.ts`).
- Lernplan-Fragen: nur Inhalte des Plans (Thema, Tages-Schwerpunkte, Foto-Stoff), bis zu drei
  Versuche, nie eine Ersatzfrage aus dem Cache.

## Antwortprüfung und Meldungen (Stand 28.12.2026)

- Nach „Prüfen“ steht die Antwort fest (`abgegebeneAntwortRef`, Eingaben gesperrt, solange `isValidatingAnswer`). Vorher ließ sie sich
  während „Wird geprüft …“ ändern; „Erklärung“ bewertete die geänderte, schrieb Zeit gut und meldete `wrong_answer` mit gleicher Antwort
  und Lösung (451 Meldungen seit 19.10.2026). Ältere Apps: `ai-explain` schreibt sie nicht mehr gut (`decided_by = 'nach_abgabe_geaendert'`).
  Test: `npm run build && npm run test:antwort-sperre`.
- Meldung mit gleicher Antwort und Lösung oder `verdict=both_correct` ist keine falsche Aufgabe: Regel `meldungen.ts` (wortgleich in
  `src/lib/` und `_shared/`), genutzt in `cache-cleanup` und `analyze-feedback`. Alte Zeilen bleiben in der Tabelle; SQL-Zählungen von
  `wrong_answer` (Cockpit) enthalten sie weiter.
- `validate_answer` steht auf 128 Tokens; über OpenRouter zählt das Nachdenken mit, seit 06.11.2026 war jedes Urteil abgeschnitten
  (`decided_by = 'unparsed'`) und Synonyme galten als falsch. `ausgabeGrenze()` gibt dort mindestens 512. Kontrolle: `unparsed` zählen.
- antiproportional = indirekt/umgekehrt proportional entscheidet eine feste Regel (`fachbegriffAnswerCheck`), „−“ (U+2212) gilt als „-“.

## KI-Notweg Privatemode (Stand 26.12.2026)

- Antworten weder Gemini noch OpenRouter, ruft `callAI` die Funktion `ki-notweg` auf (Privatemode, `deepseek-flash-latest`, Ersatz
  `glm-5.3-flash`, Env `PRIVATEMODE_MODELL`; `gpt-oss-120b` sortierte im Vergleich 3 von 6 Aufgaben falsch).
  Nur mit Secret `PRIVATEMODE_API_KEY`, nur wo jemand wartet (`WARTENDE` in `_shared/ki-notweg.ts`), nie für Hintergrundjobs, Fotos,
  Vorlesen. Spätestens nach 18 s (die App bricht eine Frage nach 30 s ab). Messwerte: `ai_model_metrics`, `provider = 'privatemode'`.
- Eigene Funktion, weil das SDK 29 MB WASM lädt (Supabase: 20 MB je Funktion, 256 MB Speicher, 2 s Rechenzeit): SDK-Dateien in
  `ki-notweg/vendor/` (LIESMICH dort), WASM zur Laufzeit aus dem Bucket `ki-notweg`, sonst npm, mit Prüfsumme.
- Probe: Service-Rolle mit `{"probe":true}` (Ladezeiten, Prüfung des Servers, Modelle des Schlüssels).

## KI-Anbieter: Status und Guthaben (Stand 26.12.2026)

- Google lehnt Gemini direkt seit 06.11.2026 mit 402 ab; Fragen, Erklärungen, Prüfung übernimmt OpenRouter, die KI-Stimme
  (`vorlesen`, nur Gemini) hat keinen Ersatz → Gerätestimme.
- `ApiStatusPanel` zeigt je Anbieter die letzten 10 echten Aufrufe aus `ai_model_metrics` (`lib/kiStatus.ts`, Test in `npm run test:reise`),
  nicht mehr „Schlüssel vorhanden“.
- Funktion `ki-guthaben` (nur Admins, nur lesend, auch für das LernZeit-Cockpit): Betrag nur, wenn der Anbieter ihn liefert, sonst
  null + Hinweis, nie schätzen. OpenRouter `GET /api/v1/credits` mit `OPENROUTER_MANAGEMENT_KEY`, sonst `OPENROUTER_API_KEY`;
  für Gemini und Privatemode ist keine Abfrage bekannt.

## Französisch (Stand 22.12.2026)

- Fach `french`, Klasse 5–10 wie Latein, standardmäßig sichtbar (Eltern blenden es in den Regeln aus). Erscheint in den Apps erst mit dem
  nächsten Build. Neues Fach = alle Stellen mit `latin` suchen (App, Funktionen, `game_sessions`/`kind_hefte`-Checks, `*_seconds_per_task`, Enum).
- Getippte Antworten: `franzoesisch.ts` (wortgleich in `src/lib/` und `_shared/`, `npm run test:edge` prüft das). ’=', œ=oe; nur Akzent
  fehlt → richtig mit „Richtige Schreibweise“; ändert der Akzent Wort oder Form (a/à, parle/parlé) → falsch, „Hier kommt es auf den Akzent an“.
  Dieselbe Regel in `validate-answer` vor der KI. Zeichentasten: `components/game/SonderzeichenLeiste.tsx`.
- Stoff nach Lernjahren und Schreibregeln: `_shared/franzoesisch-prompt.ts` (Live und Vorproduktion). Aufgaben mit kaputten Zeichen (alle
  Fächer) oder weggelassenen Akzenten (Französisch) werden verworfen. Handschrift `playpen-sans-notiz.woff2` enthält die Zeichen.

## Fragenvorrat vorproduzieren (Stand 26.12.2026)

- `cache-prefill` (Cron 0/8/16 Uhr UTC, 12 Fragen je Lauf, höchstens 90 Aufrufe am Tag, ~0,5 Cent je Frage über OpenRouter).
  Ziele in `_shared/prefill-ziele.ts`: sonst 20 je Klasse/Fach, Französisch Klasse 7 = 200 (zuerst), Klasse 5–10 sonst 100;
  jeder dritte Platz bleibt für Fächer unter 20. Dubletten nach Anweisung + Satz (`fragenText`), auch in `cache-cleanup`.

## Prompt-Regeln aus Feedback (Stand 01.11.2026)

- `analyze-feedback` antwortet sofort und arbeitet im Hintergrund; Stand in `feedback_analyse_laeufe` (Admin-Panel „Regeln“
  fragt ihn ab, auch nach Neuladen). EIN KI-Aufruf je Lauf gibt das ganze bereinigte Regelwerk zurück (`_shared/regel-analyse.ts`,
  höchstens 12 aktiv, je Fach 2, fachübergreifend 4, je Regel 180 Zeichen; keine Verbote von Themen/Fragetypen). Feedback gilt erst
  nach dem Speichern als ausgewertet. Vorher: ein Aufruf je Gruppe, Zeitgrenze vor dem Markieren → jede Analyse erzeugte dieselben Regeln neu.
- Von Hand bearbeitete Regeln (`prompt_rules.manuell`) fasst die Analyse nicht an. Cron `feedback-analyse-woechentlich` (Mo 04:17 UTC),
  läuft nur ab 10 neuen auswertbaren Meldungen (wrong_answer, confusing_question, other …; nicht too_hard/too_easy/good_question).
- In Prompts höchstens 3 passende Regeln je Frage, Fach vor allgemein (`_shared/prompt-regeln.ts`, Live, Vorproduktion, Modellvergleich).

## Sicherheit (Stand 30.12.2026)

Aufbau, Trigger, Grenzen und Tests: `docs/sicherheit.md`. Das Repo ist öffentlich, samt Verlauf: keine Zugangsdaten, keine offenen Lücken.

- Jedes Konto kann Tabellen und RPCs direkt ansprechen. RLS regelt, wer schreibt; Trigger `*_absichern`, welche Werte (nur bei
  `current_user` anon/authenticated). Neue schreibbare Spalte = dort mitdenken.
- Neue Tabelle: RLS, `revoke all … from anon, authenticated`, dann nur Nötiges mit `grant` (Supabase gibt hier weiter alle Rechte, anders
  als angekündigt). Bezug zu einer Person als Fremdschlüssel `on delete cascade` und mit einem Spaltennamen aus `nutzerdaten_export()`.
- Neue SECURITY-DEFINER-Funktion: `auth.uid()` prüfen oder `revoke execute … from public, anon, authenticated`. Danach `get_advisors`.
- Neue KI-Funktion: `kiGrenzeErreicht()` (Tagesgrenze je Konto). Texte aus der App nie in den gemeinsamen Fragenvorrat; Ausgabe nur `quality_status = 'ok'`.
- Regeln (`child_settings`) und Anfragen gibt es je Kind einmal, für alle Eltern. Eltern-Kind-Verknüpfung nur über `claim_invitation_code`
  oder Service-Rolle; bisherige Eltern werden benachrichtigt und können das neue Elternteil trennen.
- Premium: `_shared/premium-stand.ts` = SQL `ich_habe_premium()` (3 Tage Frist bei Store-Abos), Regeln danach `REGELN_OHNE_PREMIUM`;
  Stripe-Kunden über `kundeMitAbo()`.
- Netzfehler ist nicht „leer“: `{ error }` immer auswerten, nach Ladefehlern nichts bearbeiten lassen, `.update()` mit `.select('id')` prüfen
  (`npm run test:speichern`).
- `DROP` und `DELETE` über das Supabase-MCP hängen (Rückfrage, Timeout); Policies mit `ALTER POLICY` ändern, Cron-Jobs nur im Dashboard.
- e2e liest `E2E_*` aus der Umgebung.

## Anmeldung mit Google (Stand 06.10.2026)

- Über Supabase zeigte Google „Weiter zu fsmgynpdfxkaiiuguqyr.supabase.co“; aus den Apps kam seit
  29.09. keine Google-Anmeldung durch. Neu: direkt bei Google, Supabase bekommt nur das ID-Token
  (`services/googleAnmeldung.ts`). Website: Weiterleitung + `public/google-rueckkehr.html`; Apps:
  `@capgo/capacitor-social-login` (nur Google, `facebook: false` in `capacitor.config.ts` und
  codemagic – kein Facebook-SDK in der Kinder-App, Build bricht sonst ab).
- Anmeldung der Apps über den Browser (Apple auf Android, Ersatzweg Google): Code mit PKCE, eigener Client `lernzeit-oauth`
  (`nativeOAuth.ts`, 30.12.2026); Zugangsdaten in `de.lernzeit.app://`-Adressen nimmt die App nicht an.
- Schalter in `config/google.ts` (Web, iOS-Client-ID, Android); aus = bisheriger Weg. Einrichtung
  in Google Cloud/Supabase: `docs/google-anmeldung.md`. Kein eigenes Budget für eine Supabase-Domain.
- Rolle nach Google/Apple (02.01.2027): `AuthForm` merkt sie eine Stunde (`lib/gewaehlteRolle.ts`), `GoogleRoleSelection` wählt sie vor; ohne
  gemerkte Rolle und ohne Klasse (gemerkt nur, wenn selbst gewählt) ist „Weiter“ gesperrt, nie ein Standardwert. Test: `npm run build && npm run test:rollenwahl`.
- Im Facebook-/Instagram-Browser sperrt Google jede Anmeldung, Apple verlangt Passwort und Zwei-Faktor-Code.
  Registrieren dort (23.10.2026, `InDerAppRegistrieren` in `AuthForm`): ganz oben „In der App registrieren“ (iPhone
  App Store, Android Google Play mit `utm_source=meta_iab`, Stelle `anmeldung_iab`), darunter E-Mail, Apple zuletzt;
  kein Google-Knopf. Beim Anmelden weiter der Hinweis statt Google.
- „Passwort vergessen?“ (26.12.2026): In den Apps nie `window.location.origin` an Supabase geben (`capacitor://localhost`, Android
  `https://localhost` → Link landet auf der Startseite). `lib/passwortLink.ts` merkt den Link vor dem Supabase-Client (main.tsx,
  deepLinkHandler) und führt immer nach `/reset-password`. Test: `npm run build && npm run test:passwort-link`.

## LernZeit-Handysperre (Stand 22.10.2026)

- Für alle ab App-Fassung `HANDYSPERRE_FUER_ALLE_AB` = 20261022 (`lib/appStand.ts`, `APP_STAND` gleich): Kind-Seite
  immer an. Ältere Fassungen nur für Kinder in `handysperre_freigaben` (heben sie bei anderen auf). Eltern-Seite
  (`hooks/useHandysperre.ts`): Kind in der Tabelle ODER `profiles.app_stand` ≥ 20261022; sonst bei iPhone-Kindern
  „Erst LernZeit aktualisieren“. Auf Klaras Handy erfolgreich getestet (21.10.2026).
- Erklärungen verweisen auf die LernZeit-Sperre; Apples Bildschirmzeit nur noch zurückhaltend als letzter
  aufklappbarer Schritt (`lib/geraeteAnleitung.ts`), kein Absprung in Apples Einstellungen mehr (Kind-Karte,
  Genehmigen). Genehmigen bei laufender Sperre (`useHandysperreLaeuft`): „LernZeit gibt die Zeit … frei“.
  Android unverändert Family Link.
- Änderungen an der Sperre auf dem Kinder-Handy erlaubt ein Elternteil auf dem eigenen Handy
  (`geraet_freigaben`, Push `geraet_freigabe_neu`, Karte auf „Heute“); Notweg ist der Elterncode.
- Freie Zeit zählt nur nach Nutzung (Swift: `ScreenTimeShared.swift`, seit 17.10.2026 Tagesbudget,
  siehe unten; `freigeben`/`starteNutzung` nur noch für alte Wege). Ruhezeit:
  `child_settings.ruhezeit_von/_bis` (Minuten), Kinder-Handy übernimmt sie (`useRuhezeitAbgleich`).
- Hinweise zu Sperre und Freigabe (13.10.2026): Ein Elternteil richtet sie auf dem Gerät des Kindes
  ein. Die Meldungen nennen die Lösung statt des Fehlers und hängen vom Endgerät ab (iPhone/iPad,
  Android, Browser, Computer): `lib/geraeteAnleitung.ts` (Tests in `npm run test:reise`), genutzt
  in `ScreenTimeWidget` (Kinder-Gerät), `ScreenTimeSetup` (Handy sperren, Apple-Gründe) und bei der
  Genehmigung auf dem Eltern-Gerät (`parentalControlsService`, Absprung-Meldungen). Seit 14.10.2026:
  vorne nur Knöpfe und ein Satz, die Schritte zum Aufklappen („So geht's“, `components/SoGehtEs.tsx`).
- Tagesbudget wie Apple (17.10.2026): offen bis die Minuten des Tages GENUTZT sind (Freiminuten
  Werktag/`freiminuten_wochenende` + heute genehmigt + `handyzeit_extra`), kein „Freiminuten starten“,
  nie nach Uhr. Swift `lernzeit.tag` (täglich, `includesPastActivity`), App übergibt bei jedem Öffnen
  absolute Werte (`setTagesbudget`, `gleicheTagesbudgetAb` in `services/screenTime/release.ts`), meldet
  `handyzeit_stand`. „Was zählt als Handyzeit?“ ist Pflicht bei der Einrichtung. Eltern: Kinder → Regeln →
  Handysperre (`parent/HandysperreHeute.tsx`: Stand, +15/+30, „Heute ohne Limit“, Elterncode).
- Elterncode statt Passwort: 6 Ziffern, Schritt 30 Min., HOTP/SHA-256 in SQL
  (`notfallcode_berechnen`) und TS (`lib/notfallcode.ts`, Test mit festen SQL-Werten in `npm run test:reise`),
  Prüfung ohne Internet, Nutzung → `notfall_entsperrungen` + Push `notfall_genutzt`.
- Eltern sehen Freiminuten und den Bereich „Handysperre“ erst, wenn das Kinder-Handy die Sperre meldet
  (`child_settings.screen_time_managed`, gesetzt bei jedem Abgleich); vorher nur bei einem iPhone-Kind
  (`get_children_platforms`: `last_platform`/Push-Token/Auswahl der Eltern) eine Zeile „Auf dem iPhone von …
  einrichten“, bei Android oder unbekanntem Gerät nichts.
- „Handysperre ist aus“ (24.10.2026, Klaras Sperre war unbemerkt aus, Freigaben wirkten nicht): iPhone-Kind mit
  sperrfähiger App, aber `screen_time_managed` = false → rote Zeile auf „Heute“ und Karte in der Übersicht beim Kind
  (`SperreAusHinweis`, `sperreFehlt` in `ParentDashboard`); Wechsel an → aus schickt Push `handysperre_aus` (Trigger
  `child_settings_handysperre_aus`, nicht nach erlaubtem Aufheben). „Letzte 7 Tage“ beschriftet „genutzt“ bzw. „verdient“;
  „genutzt“ zählt nur die gesperrten Apps (nicht LernZeit/Telefon), weniger als Apples Gesamt-Bildschirmzeit.
  Jeder Wechsel an/aus steht in `handysperre_wechsel` (nur Service-Rolle; Trigger `child_settings_handysperre_wechsel`);
  ab dem Build nach dem 24.10.2026 meldet `ScreenTimeSetup` über `handysperre_stand_melden` den technischen Stand
  dazu (`grund`: Apple-Erlaubnis, Probelauf, Tagesbudget). Regelmäßig ansehen: Geht die Sperre wieder aus?
- „Eltern fragen“ auf dem Sperrbildschirm (App öffnen kann Apple dort nicht): Ab dem Build nach dem 20.10.2026
  schickt die ShieldAction-Erweiterung die Bitte selbst an die Funktion `eltern-fragen` (Schlüssel je Kind
  `sperre_anfrage_schluessel`, legt LernZeit beim Start in der App Group ab) und antwortet mit `.defer`; der
  Sperrbildschirm zeigt dann „Anfrage ist raus“ bzw. „Gemerkt“ (ohne Netz). Zusätzlich merkt sie den Druck,
  LernZeit reicht ihn beim Start nach `shield_attempts` nach (eindeutiger Index, keine Dublette). Der Trigger
  `shield_attempts_eltern_fragen` schickt Push `eltern_fragen` (je Kind höchstens alle 10 Min., nur Drücke < 12 h).
  Keine Kachel „Gesperrte Apps wurden angetippt“ mehr auf „Heute“ (21.10.2026, kein Mehrwert).
  Ob Apple der Erweiterung Netzzugriff erlaubt, zeigt erst das Gerät.
- Eltern-Übersicht beim Kind (21.10.2026, `parent/HandyzeitUebersicht.tsx`): „Handyzeit heute“ (nur mit
  `screen_time_managed`: genutzt/Budget, Freiminuten, freigegeben, Extra, Elterncode, „Eltern fragen“) und „Letzte 7
  Tage“ (genutzt bzw. verdient, freigegeben). Verlauf in `handyzeit_tage` (31 Plätze je Kind, `platz` = Tag mod 31,
  überschreibt statt zu löschen), gefüllt von `handyzeit_stand_melden`. Welche Apps: gibt Apple nicht heraus, Hinweis
  auf Bildschirmzeit am Eltern-iPhone. Keine Plakette („zu/offen“) mehr in „Handy sperren“. Ohne erklärende
  Sätze (Wunsch des Betreibers): kein „Stand … Uhr“, keine Legende, kein Apps-Hinweis, kein „Eltern fragen“-Zähler.
- `useAuth()` hält den Nutzer je Komponente und beginnt mit `null`: Hooks dürfen „kein Nutzer“ erst nach
  `loading === false` als abgemeldet werten (31.10.2026: zahlende Eltern sahen beim Öffnen jeder Kinderseite kurz die
  Premium-Sperre, `useSubscription`; Test `npm run test:premium-sperre`). Onboarding-Karte Schritt 3 endet mit der ersten
  Anfrage ODER der ersten Runde des Kindes. Lernrunden stehen in `game_sessions`; `learning_sessions` ist seit 08/2025 leer.
- Anmeldung prüfen immer über `nutzerPruefen()` (`lib/nutzerPruefen.ts`), nicht `supabase.auth.getUser()`: Unter HTTPS laufen diese
  Anfragen nacheinander und halten alle Abfragen auf; rund 15 je Eltern-Seite führten bei langsamem Netz zu „Profil nicht verfügbar“ (26.12.2026).
- Premium-Vorschau (`PremiumFeature`): verschwommen und gekappt; die Lernanalyse zeigt ohne Premium nur
  Beispielwerte (`BEISPIEL_*` in `ChildLearningAnalysis.tsx`), nie die echten Ergebnisse.
- Freiminuten (22.10.2026): eigene Gruppe in den Regeln, gelten für alle (Standard 30); nur die Höhe ändern ist Premium.
- Restminuten (23.10.2026): lokale Mitteilung an das Kind bei 15/10/5/3/1 Minuten Rest (Swift `restMinuten`,
  Ereignisse `lernzeit.tag.rest.<rest>.<schwelle>`, `meldeRestzeit` in der Monitor-Erweiterung; nicht in Ruhezeit
  oder mit Elterncode). Zwischenstände nur für die Anzeige „genutzt“ (ohne Mitteilung): höchstens 40, bis
  40 Min. Budget jede Minute, darüber gleichmäßig. Ab dem Build nach dem 23.10.2026.
- Hooks, deren Funktionen in Effekt-Abhängigkeiten stehen, müssen stabile Funktionen liefern
  (`useEarnedMinutesTracker` = feste Funktionen): Am 21.10.2026 schickte Klaras Handy ~1.900 Abfragen je Minute.
- Knöpfe an Mitteilungen (29.10.2026, ab iOS 2.2.0, auch auf der Apple Watch): Anfrage mit „Genehmigen“/„Ablehnen“
  (`LZ_ANFRAGE`), „Eltern fragen“ mit „15/30 Min. geben“ (`LZ_ELTERN_FRAGEN`, je Elternteil eine Mitteilung).
  send-push legt je Mitteilung einen Schlüssel an (`mitteilung_schluessel`, nur Hash, einmalig, 24 h bzw. 12 h) und
  setzt `ios_category`; der Tipp weckt LernZeit im Hintergrund, `MitteilungsKnoepfe.swift` (vor Capacitors
  NotificationRouter, Start in `ScreenTimePlugin.load()`) schickt ihn an `mitteilung-antwort` und zeigt das Ergebnis
  als kurze Mitteilung. Genehmigen/Ablehnen gemeinsam mit der App über `_shared/anfrage-beantworten.ts`.
  Ältere Apps zeigen die Mitteilung ohne Knöpfe. Ob iOS die App im Hintergrund weckt, zeigt erst das Gerät.
- Offene Punkte der eigenen Sperre: `docs/handysperre-pruefung.md`.

## Klecksi und die Heftrand-Reise (Stand 11.10.2026)

- Maskottchen Klecksi (`components/klecksi/`, Umrisse in `formen.ts`): Arme nur für Gesten
  (grüßen einmal am Tag, jubeln, Mut machen). Eigene Sprüche: feste Sätze in `lib/klecksi.ts`.
  Er erklärt Fehler (`ai-explain`) und ist der KI-Tutor (`ai-tutor`, `persona: 'klecksi'`); KI-Texte
  tragen immer den Hinweis „KI“ bzw. „KI-Tutor“ (Transparenzpflicht).
- Klecksi an/aus: `profiles.klecksi` ('an'/'aus', null = automatisch: bis Klasse 6 an, ab 7 aus),
  Schalter in den Kinder-Einstellungen, `hooks/useKlecksi.ts`, Regel `lib/klecksiModus.ts`. Ohne
  Klecksi: kein Gruß, „Deine Lernreise“ mit Tropfen, sachliche Sätze (`rundenSatz(o, false)`).
- Eine Reise für alle Fächer auf dem Kind-Start (`child/HeftrandReise.tsx`): 12 Felder je Seite in
  Heftfarbe, Lernplan/Schwerpunkt doppelt, bunte Seite (3 Fächer) +20 Tinte, Faltung fürs Regal.
- Vergabe nur serverseitig: `runde_belohnen(p_sitzung)` nach `saveSession` (Tinte, Felder, Seite,
  Eltern-Bonus `child_settings.reise_bonus_minuten` – seit 21.10.2026 überall 0 und ohne Einstellung
  in der App: keine Extra-Minuten für fertige Seiten). Figuren: `mit_tinte_freischalten`, Trigger `avatar_pruefen`; Preise in
  `avatar_preis()` (neueste Fassung `20261023120000_figuren_preise_ab_montag.sql`: alte Preise bis 25.10., neue ab 26.10.2026, neue Figuren sofort) und `lib/federmaeppchen.ts` gleich halten
  (`npm run test:reise` prüft das). Seit 22.10.2026 81 Figuren (`data/avatars.ts`, neu: Fantasie, Sport & Spiel),
  Preise 150–1500 (vorher 40–150; Klara sammelte ~60 Tinte am Tag), Federmäppchen nach Preis sortiert.
- Lerntage als Klecksi (13.10.2026, ersetzt die Lernpflanze): Größe und Glanz nach 3/7/14/30 Tagen
  (`KLECKS_STUFEN`), Rechnung unverändert aus `useStreak`. 1 Tag Pause = blass, 2 = trocknet (Kette
  noch zu retten, Rettungsrunde ohne Minuten), ab 3 = trocken und klein (Kette 0). Er leidet nie:
  trocken heißt matt, Risse, Augen zu, kleines Lächeln. Trocknet/trocken ist er oben passiv (steht
  still, grüßt nicht). Eine Runde, und er ist wieder farbig (Stufe 0, wächst neu). `Klecksi`-Prop
  `stand`, Kachel mit Tropfen-Variante für Kinder ohne Klecksi. Regeln mit Tests in
  `npm run test:reise`. Push-Texte (`send-push`) richten sich nach `profiles.app_stand` (meldet die
  App, `lib/appStand.ts`): vor 20261013 Lernpflanze, danach Klecksi, ohne Klecksi sachlich (Tropfen).
  Meilensteine (3/7/14/30 … Tage) löst seit 17.10.2026 der Server aus: Trigger `game_session_streak_pruefen`
  (erste Runde des Tages) → send-push `streak_pruefen`, gemerkt in `streak_meilensteine`. Vorher rief die App
  send-push selbst auf und wurde abgewiesen (nur Service-Rolle).
- Ausmalen am Rundenende (21.10.2026): Ausschnitt der Seite (`ReiseAusmalen` in `child/HeftrandReise.tsx`,
  `ReisePfad` mit `neuAb`), Klecksi steht neben jedem neuen Feld und malt es aus (SVG-Maske,
  SMIL per `beginElement`), startet erst sichtbar, bei „Bewegung reduzieren“ sofort fertig. Ersetzt die Kästchen.
  Den Pinsel hält er in der Hand: `Klecksi`-Prop `pinsel` (Arm in Körperfarbe ohne Rand, schwingt per CSS
  `klecksi-malen`). Website-Bild `rundenende` zeigt ihn beim zweiten Feld (Attrappe trägt die Felder ein).
- Lerntage in Folge zählt nur die Datenbank: `lerntage_in_folge()` (02.01.2027), genutzt von Kind, Eltern (`ladeLerntage`), Erfolgen und `send-push`.
  Nie Runden laden und darin Tage zählen: 400 Runden reichen bei 20 am Tag nur 20 Tage zurück (74 Lerntage, Anzeige 19). `lerntage_absichern` trägt den
  gerechneten Wert in `user_streak_states` ein, damit stimmen auch ältere Apps. Tests: `scripts/test-lerntage.sh`, `npm run build && npm run test:streak`.
- Berichtigung: Runde aus `review_queue` (`useBerichtigung`, LearningGame `mode='berichtigung'`),
  richtig = `is_retired`. Supabase-Anfragen ohne `await`/`.then()` werden nie abgeschickt.
- DELETE über das Supabase-MCP wartet auf Bestätigung und läuft in eine Zeitüberschreitung.
- Faltfiguren (8, `FALTUNGEN` = `v_faltungen` in `runde_belohnen`) mit Anleitung zum Nachfalten:
  Falt-Simulator `lib/falten.ts`, Dialog `child/FaltAnleitung.tsx` (Regal und Rundenende).

## Weihnachtszeit und Adventskalender (Stand 11.10.2026)

- Jährlich 1.–26.12. (Berliner Zeit; ab 27.12. alles aus, Besitz bleibt, `lib/weihnachten.ts` = SQL `ist_weihnachtszeit`): Klecksi mit
  Mütze, Schnee auf der Begrüßung, Weihnachtssätze, 12 Weihnachts-Sticker (`sticker_waehlen` nur dann)
  und 5 Figuren (`mit_tinte_freischalten` nur dann; Besitz bleibt).
- Adventskalender: Türchen bis heute, nachholen bis 26.12.; 5 Aufgaben aus zufälligen Fächern
  (`faecher` im Vorlader), ab 4 richtigen `advent_runde` → `advent_tueren`. Seit 01.11.2026 gemischte Überraschungen,
  fester Plan `ADVENT_PLAN` (`lib/weihnachten.ts`) = SQL `advent_ueberraschung()`: 10 Sticker, 5 Figuren (6./24.), 6 × Tinte
  (300, Grund `advent`), 3 × 5 Frei-Minuten (zählen am Tag des Öffnens zur verdienten Zeit, Anfrage wie immer). Figur schon
  da → 50 Tinte. Öffnen mit Animation (`child/AdventGeschenk.tsx`, CSS `advent-*`). Die Runde selbst: keine `game_sessions`,
  also keine Zeit, keine Reise, kein Streak, keine Berichtigung.
- Testen: Playwright-Uhr auf Dezember (`clock.setFixedTime`, Sitzung `expires_at` passend);
  SQL über `advent_runde_werten(kind, tag, richtig, gesamt, p_heute)` (nur Service-Rolle).

## Verdiente Zeit je Runde (Stand 20.10.2026)

- Richtige Aufgaben × Sekunden je Fach (`child_settings.*_seconds_per_task`); die Lösezeit wird nicht mehr
  abgezogen (vorher nur in der Anzeige am Rundenende, gutgeschrieben wurde immer die volle Zeit).
- Gegen Nachschlagen: Wer LernZeit während einer offenen Aufgabe ≥ 5 s verlässt (`visibilitychange`),
  bekommt für diese Aufgabe keine Zeit, auch wenn sie richtig ist; kein Sticker/kein „alles richtig“-Bonus
  in der Runde (`lib/appVerlassen.ts`, `LearningGame`, `GameCompletionScreen`, Test in `npm run test:reise`).

## Kinderkonto aus Versehen (Stand 02.01.2027)

- Karte „Bist du ein Elternteil?“ oben auf dem Kind-Start (`child/ElternteilFrage.tsx`), nur wenn `rolle_frage_zeigen()` es sagt: nie gelernt, nie
  verbunden, echte E-Mail-Adresse. „Ja“ → `rolle_zu_eltern()` (Testphase neu, 28 Tage), „Nein“ → Metadatum `rolle_bestaetigt`, Karte kommt nie wieder.
- Danach zeigt das Eltern-Dashboard einmal `NachfrageHinweis` (`parent/RolleKorrigiertHinweis.tsx`); erst „Verstanden“ setzt `nachfrage_hinweis`.
  Ereignis `rolle_korrigiert`. Tests: `scripts/test-rolle-zu-eltern.sh`, `npm run build && npm run test:elternteil-frage`.

## Abgemacht: eigene Aufgaben der Eltern (Stand 02.01.2027)

- Eltern → Kinder → Kind → „Abgemacht“ (`parent/AbgemachtEinstellung.tsx`), beim Kind unter den Lernplänen (`child/AbgemachtListe.tsx`, höchstens drei
  offene). „Erledigt“ legt eine normale Anfrage an (`screen_time_requests.abmachung_id`, `aufgabe`), Eltern genehmigen von Hand. Nur Lernen, keine
  Hausarbeit, keine Fotos, Punkte oder Strafen. Kostenlos eine laufende je Kind, mit Premium eines Elternteils beliebig viele.
- Tabelle `kind_abmachungen` ohne Rechte für die App, alles über `abmachung_*`/`abmachungen_des_kindes` (Migration `20270102150000`). Die Minuten belegen
  das Tageslimit, nehmen aber nichts von der erlernten Zeit weg (`abgemachteMinuten()` in `anfragen.ts`, App und Server). Lernrunden, Lerntage, Tinte
  und Reise bleiben unberührt. Tests: `scripts/test-abgemacht.sh`, `npm run build && npm run test:abgemacht`.

## Vorlesen mit KI-Stimme (Stand 20.10.2026)

- Bis Klasse 4: Knopf „Vorlesen“ an der Aufgabe (mit Antworten) und an der Erklärung (`LearningGame`,
  `hooks/useVorlesen.ts`, `services/vorlesen.ts`). Ab Klasse 5 und im KI-Tutor weiter die Gerätestimme.
- Funktion `vorlesen`: Gemini TTS (`gemini-3.8-flash-tts`, Stimme „Sulafat“, Env `VORLESEN_MODELLE`/`VORLESEN_STIMME`)
  → MP3 (lamejs) → privater Bucket `vorlesen` (`JJJJ-MM/<sha256>.mp3`, aktueller und voriger Monat, ältere
  räumt die Funktion selbst auf). Text ≤ 400 Zeichen, die App teilt an Satzgrenzen (`lib/vorlesenText.ts`:
  „7 · 8“ → „7 mal 8“, Lücken). Tagesgrenze 300 neue Stücke je Nutzer (`vorlesen_tag`), Kosten in
  `ai_model_metrics` (use_case `vorlesen`, ~0,2 Cent je 9 s). Probe: Service-Rolle mit `{probe:true}`.
- Ton als `data:`-Adresse (blob: spielt WKWebView nicht sicher ab); CSP in `index.html` braucht `media-src data: blob:`.
  Ohne Server/Anmeldung (z. B. Demo) liest die Gerätestimme.

## Mathe-Grundlagen ohne KI (Stand 11.10.2026)

- `ai-question-generator` liefert bei Mathe ohne Thema einen Anteil kurzer Aufgaben aus
  `_shared/grundlagen-mathe.ts` (Klasse ≤4: 50 %, ≤6: 25 %, 7: 15 %; Stand 21.11.2026): Runden, Vorgänger, Stellenwerte,
  Einmaleins, negative Zahlen, Brüche … Auswahlfragen tragen den Index der richtigen Option (wie der
  Cache); ein Text wie „3“ würde in älteren Apps als Option Nr. 3 gelesen.
- Gegen Wiederholung (21.11.2026, Klara Klasse 7, 100+ Mathe-Aufgaben am Tag): Grundlagen nach der Klasse des Kindes,
  nicht nach der Stoff-Klasse (sonst Klasse-6-Grundlagen zusätzlich zur Vorklassen-Hälfte aus `school-year.ts`);
  Muster, die das Kind zuletzt hatte (Signatur ohne Zahlen), werden übersprungen. Der Prompt nennt die jüngsten 8 statt
  der ältesten 8 gestellten Fragen. Die App merkt sich 300 statt 100 Fragen je Klasse/Fach und schickt die letzten 150
  (wirkt erst mit dem nächsten App-Build).

## Stoff nach Lernstand (Stand 02.01.2027)

- `ai-question-generator` nimmt die Quote der letzten 30 Aufgaben je Kind und Fach aus `game_sessions` (ab 15 Aufgaben, `lernquote.ts`, wortgleich in
  `src/lib/` und `_shared/`): Anteil Vorklasse unter 40 % mindestens 85 %, unter 60 % mindestens 60 %, bis 74 % mindestens 40 %, ab 75 % nur der
  Monatswert (`vorklassenAnteil` in `school-year.ts`). Klasse 1 und erstes Jahr eines Fachs: unter 60 % leichte Aufgaben. Nie bei Lernplänen.
  Grundlagen-Aufgaben folgen dann auch der Stoff-Klasse. Das Kind erfährt nichts, Eltern lesen „Übt gerade auch Stoff aus Klasse X.“ (Lernanalyse).
- App: Die Runde wartet höchstens 3 s auf die gespeicherte Stufe (vorher startete sie immer mit 0,5). Allererste Runde im Fach: leicht, leicht, mittel,
  mittel, leicht. Test: `npm run build && npm run test:schwierigkeit`.

## Erinnerung an offene Anfragen (Stand 02.01.2027)

- Cron `anfragen-erinnern` (alle 15 Min.) → send-push `anfragen_erinnern` → SQL `anfragen_erinnern()` wählt aus und vermerkt `screen_time_requests.erinnert_am`
  im selben Schritt: offen, 45–120 Min. alt, 8–20:30 Uhr Berlin, einmal je Anfrage, höchstens einmal am Tag je Kind. Gleiche Knöpfe wie die erste
  Mitteilung, keine E-Mail. `erinnert_am` = 1970 heißt: Anfrage von vor der Einführung. Abschalten: `profiles.anfrage_erinnerung` (`NotificationSettings`).
- Kind: nach 45 Min. „Noch keine Antwort …“ (`lib/anfrageWartet.ts`, gleiche Grenze halten). Test: `scripts/test-anfrage-erinnern.sh`,
  `npm run build && npm run test:anfrage-erinnerung`.

## Meldungen und App Review (Stand 17.10.2026)

- „Melden“ unter jeder KI-Tutor-Antwort und an fremden Ideen/Kommentaren im Forum (Apple 1.2):
  RPC `inhalt_melden()` → Tabelle `inhalt_meldungen` (nur Service-Rolle). Gemeldete Forum-Beiträge
  sind für den Meldenden ausgeblendet. Bearbeitung binnen 24 h: `docs/support/leitfaden.md`.
- Review-Konten: Eltern `apple.review.parent@lernzeit.app`, Kinder `applereviewkind`/`applereviewkind2`
  (beide in `handysperre_freigaben`, Apple 2.5.19). Prüfung der Richtlinien:
  `docs/apple-richtlinien-pruefung-2026-10-17.md`.

## Hinweis auf die App im Browser (Stand 13.10.2026)

- Im Browser (nie in den Apps, nicht im installierten PWA) steht „LernZeit ist für die App
  optimiert“: bei der Anmeldung als Karte mit Klecksi (`AuthForm`, Links zählt der
  `AnalyticsTracker` mit `data-stelle="anmeldung"`), im Spiel als schmale Leiste unter dem Kopf
  (schließbar bis der Tab zu ist) und am Rundenende als Karte. Nicht in der Demo auf der Website.
- Im Spiel sind es Knöpfe statt Links, damit keine Klicks von Kindern gemessen werden
  (`components/AppEmpfehlung.tsx`, `lib/appEmpfehlung.ts`, Test in `npm run test:reise`).
- Ohne Klecksi (ältere Kinder) steht ein Handy-Symbol statt der Figur. Sobald der Hinweis in der
  Seite steht, bleibt das Banner oben (`useAndroidAppBanner`) weg: es stand doppelt da und deckte
  im Spiel den Kopf mit dem Beenden-Knopf ab.
