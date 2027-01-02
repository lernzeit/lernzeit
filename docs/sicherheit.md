# Sicherheit von LernZeit: Aufbau und Regeln

Stand: 30.12.2026 (Sicherheits-Check). Dieses Repo ist öffentlich: Hier stehen Regeln, keine offenen Punkte und keine Zugangsdaten.

## Datenbank

Jeder mit einem Konto kann die Tabellen direkt ansprechen, auch ohne die App. Was die App „nie tut“, ist deshalb kein Schutz.

- **Zugriff:** RLS auf jeder Tabelle in `public`. Hilfsfunktionen: `ist_mein_kind(uuid)`, `bin_elternteil()`, `ich_habe_premium()`.
- **Werte:** RLS prüft nur, *wer* schreibt. *Was* geschrieben wird, prüfen Trigger `*_absichern` (vor INSERT/UPDATE). Sie laufen mit den
  Rechten des Aufrufers und greifen nur bei `current_user in ('anon', 'authenticated')`; Server und eigene Funktionen sind ausgenommen.

| Trigger | Tabelle | Schützt |
|---|---|---|
| `runde_absichern` | `game_sessions` | höchstens 5 Aufgaben, Zeit ≤ richtige × Sekunden je Fach, Abstand der Runden (1,5 s je Aufgabe), Datum vom Server |
| `kind_einstellungen_absichern` | `child_settings` | Premium-Werte nur mit Premium, Kind und Elternteil nicht änderbar |
| `lerntage_absichern`, `tagesaufgabe_absichern` | `user_streak_states`, `daily_challenges` | Lerntage und Tagesaufgabe nicht frei setzbar |
| `einladungscode_absichern` | `invitation_codes` | nur Eltern, sechs Ziffern, höchstens 8 Tage, 20 offene |
| `meldung_absichern` | `question_feedback` | Länge und Zahl der Meldungen (sie steuern Aufräumen und Regel-Analyse) |
| `idee_absichern`, `kommentar_absichern`, `feedback_absichern` | Forum, Feedback | Verstecken nur durch Admins, Zeitstempel vom Server |
| `messereignis_absichern`, `werbezuordnung_absichern` | `analytics_events`, `ad_attribution` | Größe; Zeitstempel und Löschfrist vom Server |

- `screen_time_requests` schreibt nur noch der Server (`screen-time-request`, `anfrage_anlegen`, `abmachung_erledigt`), `user_earned_minutes` legt die App an, ändert
  sie aber nicht.
- **Neue Tabelle:** RLS einschalten. Supabase gibt `anon` und `authenticated` in diesem Projekt weiterhin alle Rechte, also in der Migration
  `revoke all … from anon, authenticated` und nur Nötiges mit `grant` geben. Bezug zu einer Person immer als Fremdschlüssel mit
  `on delete cascade` und mit einem Spaltennamen, den `nutzerdaten_export()` kennt (`user_id`, `child_id`, `parent_id` …), sonst fehlt sie
  beim Löschen oder im Export.
- **Neue Funktion** mit SECURITY DEFINER: selbst `auth.uid()` prüfen oder `revoke execute … from public, anon, authenticated`. Ohne Anmeldung
  ist seit 29.12.2026 keine neue Funktion mehr aufrufbar, angemeldet schon.

## Familie

- Je Kind gibt es genau eine Zeile Regeln (`child_settings`, eindeutig je `child_id`) und eine Anfrage, für alle Elternteile dieselbe.
  Vorher galten mit zwei Zeilen überall die Vorgaben. Ältere Apps schicken weiter je Elternteil eine Anfrage; `zusammenfassen()` in
  `anfragen.ts` (wortgleich in `src/lib/` und `_shared/`) macht daraus eine.
- Kommt ein Elternteil dazu, erfahren es die bisherigen (Mitteilung, sonst E-Mail). Unter Kind → Konto „Verbundene Eltern“ kann das länger
  verbundene das neuere trennen, nie umgekehrt (`eltern_des_kindes`, `elternteil_trennen`).
- Die Rolle „Kind“/„Elternteil“ steht fest, sobald eine Verknüpfung besteht. Einzige Ausnahme: Ein unbenutztes Kinderkonto (nie gelernt, nie
  verbunden, echte E-Mail-Adresse) kann sich einmal selbst zum Elternkonto machen (`rolle_zu_eltern()`, Regel `rolle_wechsel_erlaubt()`; der
  Trigger `enforce_profile_role` prüft sie noch einmal). Von Eltern zu Kind nie.
- Konto löschen: Alles hängt am Konto und geht mit. `{ kinder: true }` löscht auch Kinder, die sonst kein Elternteil mehr hätten; die App fragt.
  Läuft bei Stripe etwas schief, bricht das Löschen ab. Bleibt ein Elternteil, bekommt es Regeln, Fächer und Lernpläne.

## KI und Fragenvorrat

- Tagesgrenzen je Konto in `_shared/ki-grenze.ts` (Fragen 600, Erklärungen 300, Tutor 200, Antwortprüfung 500, Lernpläne 20), Zähler
  `ki_nutzung_tag`. Höchster echter Wert bis dahin: 215 Fragen. Neue KI-Funktion = `kiGrenzeErreicht()` aufrufen.
- Den Vorrat `ai_question_cache` füllt nur der Server, geliefert wird nur `quality_status = 'ok'`. Fragen aus eigenen Themen, Lernplänen oder
  Fotos kommen nie hinein. `hatKontaktdaten()` verwirft Links, Adressen, Telefonnummern und Messenger in Fragen und Prompt-Regeln.
- `cache-cleanup` löscht nur echte Dubletten (Aufgabe, Auswahl und Lösung gleich) und Fragen, deren Lösung beim Nachprüfen einer Meldung
  widerlegt wurde. Eine bloße Meldung löst nur eine neue Prüfung aus.

## Anmeldung

- Kinderkonten ohne E-Mail: höchstens 10 je Herkunft und Stunde (`_shared/signup-limit.ts`, Adresse aus `cf-connecting-ip`, nie aus dem
  fälschbaren `x-forwarded-for`; IPv6 je /64). Angaben prüft `_shared/kinderkonto.ts`.
- Apps, Anmeldung über den Browser (Apple auf Android, Ersatzweg für Google): eigener Client `lernzeit-oauth` mit PKCE. In der Rückkehr-Adresse
  `de.lernzeit.app://` steht nur ein Code, den allein diese App einlösen kann; Zugangsdaten aus so einer Adresse nimmt die App nicht an.
  Passwort-Links gelten nur von `https://lernzeit.app` und `www`.

## Abo

- Ob Premium gilt, entscheidet `_shared/premium-stand.ts` und gleich dazu `ich_habe_premium()`. Store-Abos haben nach dem Ende 3 Tage Frist, weil
  RevenueCat Verlängerungen erst Stunden später meldet; nach einer Kündigung gilt das Ende genau.
- Stripe-Kunden immer über `kundeMitAbo()` suchen (gemerkter Kunde, dann alle mit der E-Mail). Das Kundenportal lässt die E-Mail nicht ändern.
- Endet Premium, setzt der Server die Werte aus `REGELN_OHNE_PREMIUM`; dieselbe Liste steht im Trigger (ein Test vergleicht sie). Hat das
  andere Elternteil Premium, bleiben die Regeln.
- Empfehlungen (`_shared/empfehlung.ts`): ein Monat, wenn die geworbene Familie aktiv ist (7 Tage dabei, Kinder an 3 Tagen gelernt), einer,
  wenn sie zahlt (Website oder Store), je einer bei drei und fünf Familien, höchstens sechs. Erst belegen, dann gutschreiben. Bis 30.12.2026
  zählten nur Runden des Elternkontos, deshalb wurde nie eine Empfehlung aktiv.

## Fremde Eingaben

- Support-Mails kommen von Unbekannten. `mailparser` und `nodemailer` in `support-postfach` und `_shared/postfach-senden.ts` aktuell halten: Mit
  3.7.1 genügte eine präparierte Mail, um das Postfach für die Bearbeitung zu sperren. Vor dem ersten SMTP-Befehl wird die Adresse geprüft.
- Text von Nutzern in Mails immer über `htmlSicher()` und `nameFuerMail()` (`_shared/mail-text.ts`).
- Kein `eval`, keine Formel-Bibliothek: Rechnungen prüft `berechne()` in `_shared/math-validator.ts` (nur + − × ÷ und Klammern).

## App: Ein Netzfehler ist nicht „leer“

Supabase-Anfragen werfen nicht, sie liefern `{ error }`. Wer den Fehler übergeht, hält „nicht geladen“ für „nichts da“. So überschrieb die
Regeln-Seite alle Regeln mit Vorgaben, Kinder sahen „nicht verbunden“ und zahlende Eltern die Sperre.

- Nach einem Ladefehler nichts bearbeiten lassen, sondern neu laden anbieten. Nur geänderte Werte schreiben.
- `.update()` ohne Treffer meldet keinen Fehler: `.select('id')` anhängen und nachsehen.
- `.maybeSingle()` scheitert bei zwei Zeilen: `.limit(1)`, wo Dubletten möglich sind.
- Eine Lernrunde trägt eine eigene Kennung und wird bei Netzfehlern erneut geschickt, nie doppelt.

## Prüfen

| Befehl | Prüft |
|---|---|
| `npm run test:edge` | Regeln der Server-Funktionen, Vergleich mit den SQL-Listen |
| `npm run test:speichern` | Regeln und Lernrunde bei Netzfehlern (nach `npm run build`) |
| `npm run test:analytics`, `test:werbemessung` | nichts ohne Einwilligung, nichts von Kindern, Notaus |
| `npm run test:passwort-link`, `test:premium-sperre`, `test:antwort-sperre` | Anmeldung, Sperre, Antwort nach Abgabe |
| `npm run test:hosting -- <adresse>` | Kopfzeilen, gesperrte Dateien, 404 |
| `scripts/test-rolle-zu-eltern.sh` | Wechsel vom Kinder- zum Elternkonto: wer darf, wer nicht (lokales PostgreSQL 16) |
| `scripts/test-abgemacht.sh` | Abmachungen: Rechte, je Tag einmal, Tagesobergrenze, Premium (lokales PostgreSQL 16) |
| `scripts/test-agenten.sh` | Rechte der Agenten-Funktionen (lokales PostgreSQL 16) |

Browser-Tests brauchen den Build und `CHROMIUM=/opt/pw-browsers/chromium`. Die Datenbank lässt sich lokal aus allen Migrationen aufbauen
(PGlite); so wurden Rechte und Funktionen geprüft, ohne echte Daten anzufassen.

Nicht mehr gebrauchte Server-Funktionen stehen in `supabase/alte-funktionen.txt`. Der Workflow „Supabase Deployment“ löscht sie auf Wunsch
(von Hand starten, Haken „alte Funktionen löschen“). Wer eine Funktion aus dem Repo entfernt, trägt ihren Namen dort ein.
