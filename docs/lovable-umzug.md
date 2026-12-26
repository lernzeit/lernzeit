# Umzug der Website: Lovable → IONOS Deploy Now

Stand: 26.12.2026. IONOS Deploy Now vom Betreiber bestätigt, vorbereitet, noch nicht umgestellt. An Lovable hängt nur noch die Auslieferung
von `lernzeit.app` und `www` (Datenbank, Anmeldung, KI, E-Mail und Push laufen ohne Lovable).

## Warum IONOS Deploy Now

- Domain und E-Mail liegen schon bei IONOS: keine neuen Nameserver, MX und SPF bleiben, wo sie sind.
- Baut bei jedem Push auf `main` über GitHub Actions. Das Veröffentlichen von Hand entfällt.
- Apache mit eigener `.htaccess`, HTTPS-Zertifikat inklusive, Vorschau-Adresse vor der Umstellung.
- Preis laut ionos.de am 26.12.2026: Mitgliedschaft 4 € im Monat, erster Monat 0 €. Enthält 3 Starter-Projekte
  mit je 50 MB; die Website hat 8 MB. Das „statische Projekt“ (6 €) ist nicht nötig.

Verworfen: GitHub Pages (nicht für Geschäftsseiten gedacht), Cloudflare Pages (Nameserver müssten umziehen,
Risiko für E-Mail), Netlify (US-Anbieter, Gratis-Tarif pausiert die Seite am Limit).

## Schon erledigt

- `public/.htaccess`: vorgerenderte Seiten ohne Weiterleitung, App-Routen, echter Status 404 (Lovable: 200),
  App-Links als JSON, Zwischenspeicher, Sicherheits-Kopfzeilen wie bisher. Bei Lovable ohne Wirkung.
- `npm run test:hosting -- https://<adresse>` prüft einen Server mit nur lesenden Aufrufen. Lokal gegen Apache 2.4: alles bestanden.
  Gegen Lovable fallen genau die 404-Prüfungen durch.
- `.github/workflows/website-pruefen.yml` baut bei jeder Website-Änderung auf GitHub und bricht bei fehlenden Seiten ab.

## Ablauf

| # | Schritt | Wer |
|---|---|---|
| 1 | Aktuellen Stand noch einmal über Lovable veröffentlichen | Claude, sobald Lovable richtig verbunden ist |
| 2 | Deploy Now bestellen (Tarif „Mitgliedschaft“) | Betreiber (kostenpflichtig) |
| 3 | IONOS-App bei GitHub für `lernzeit/lernzeit` erlauben (GitHub-Konto `lernzeit`, nur dieses Repo) | Betreiber |
| 4 | Projekt anlegen: Static, Branch `main`, Node 22, `npm ci`, `npm run build`, Ausgabeordner `dist` | Betreiber oder Claude im Browser |
| 5 | Vorschau-Adresse prüfen: `npm run test:hosting`, Seiten im Browser | Claude |
| 6 | DNS umstellen (unten) | gemeinsam, nur nach ausdrücklichem Ja |
| 7 | Nachprüfen: Hosting-Prüfung, DNS-Vergleich, Anmeldung (E-Mail, Google, Apple), Kasse, App-Links, Mail an und von info@ | Claude, Mail-Test Betreiber |
| 8 | Aufräumen (unten), nach 1–2 Wochen Lovable kündigen | Claude, Kündigung Betreiber |

Rechte der IONOS-App bei GitHub (laut docs.ionos.space): Schreiben auf Code, Workflows, Secrets und Verwaltung des Repos.
Deshalb nur für `lernzeit/lernzeit` erlauben, nicht für alle Repos. Nach dem Anlegen prüfen, was IONOS eingecheckt hat
(`.github/workflows/*-build.yaml`, `*-orchestration.yaml`, `deploy-to-ionos.yaml`, `.deploy-now/`): Eine dort erzeugte
`.htaccess.template` darf unsere `.htaccess` nicht ersetzen. Neue Branches bekommen automatisch eine Staging-Adresse (1 enthalten).

Auf der Vorschau-Adresse laufen Google-Anmeldung und Messung nicht: Beide sind auf `lernzeit.app` beschränkt. Das ist kein Fehler.

## DNS umstellen (Schritt 6)

Bei IONOS sind die A-Einträge von `@` und `www` Teil eines „Third Party Service“. Wer einen Eintrag der Gruppe ändert,
schaltet die ganze Gruppe ab. Deshalb:

1. Vorher alle Einträge im IONOS-DNS abfotografieren oder exportieren.
2. Den Service lösen, sofort danach `lernzeit.app` und `www.lernzeit.app` im Deploy-Now-Projekt verbinden.
   Kann das Projekt nur eine der beiden Adressen aufnehmen, vor dem Umstellen klären: Beide müssen weiter funktionieren
   (Android-App-Links und Google-Anmeldung nutzen auch `www`).
3. Zertifikat abwarten. `.app`-Adressen öffnen sich nur mit gültigem HTTPS, bis dahin ist die Website nicht erreichbar.
   Die Apps laufen weiter (Web-Teil ist eingebaut). Ruhige Zeit wählen, nicht während laufender Anzeigen.
4. Diese Einträge müssen danach unverändert da sein:

| Name | Typ | Wert (26.12.2026) |
|---|---|---|
| `@` | MX | `mx00.ionos.de`, `mx01.ionos.de` (10) |
| `@` | TXT | `v=spf1 include:_spf-eu.ionos.com ~all` |
| `@` | TXT | `google-site-verification=jUNaDNLswKA6r_BquPgtagT2Wxk-TWBx3vBw1kno0l8` |
| `_dmarc` | TXT | `v=DMARC1; p=none; pct=100; rua=mailto:info@lernzeit.app` |
| `post` | MX | `mxa.onesignal.email`, `mxb.onesignal.email` (10) |
| `post` | TXT | `v=spf1 include:spf.onesignal.email ~all` |

Dazu die DKIM-Einträge von IONOS und OneSignal (`post`), aus dem Export von Punkt 1.

**Zurück:** A-Einträge `@` und `www` auf `185.158.133.1`, TXT `_lovable.www` wie im Export. Deshalb Lovable erst kündigen,
wenn die neue Seite 1–2 Wochen stabil läuft.

## Aufräumen nach der Umstellung (Schritt 8)

- [ ] Datenschutz: Hoster Lovable durch IONOS ersetzen, Stand anpassen; AV-Vertrag mit IONOS prüfen (gilt er auch für Deploy Now?)
- [ ] `lovable-tagger` aus `vite.config.ts`, `package.json` und Lock-Dateien, `~oauth` aus `vite.config.ts`, `bun.lock`/`bun.lockb` löschen.
      Erst jetzt, weil Lovable bis dahin aus diesem Stand baut.
- [ ] `https://lernzeit.lovable.app` aus `create-checkout` und `customer-portal`, dazu aus den erlaubten Adressen in Supabase und Google Cloud
- [ ] DNS: `_lovable.www` und alte OneSignal-Einträge unter `mail` löschen
- [ ] `CLAUDE.md`, `docs/google-anmeldung.md`, `docs/rechtstexte-pruefung.md` anpassen
- [ ] In Lovable: GitHub-Verbindung trennen, Projekt zurückziehen, Abo kündigen (Abbuchung am 17. des Monats);
      Secret `LOVABLE_API_KEY` in Supabase löschen
