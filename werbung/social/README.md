# Beiträge für Facebook, Instagram und TikTok

Eine JSON-Datei wird zu fertigen Bildern oder einem Video im Stil der App (Rechenheft, Klecksi). Ton: eigenes Ticken und ein Dreiklang, keine fremde Musik.

```bash
npm run social:beitrag -- beitrag.json --pruefen   # nur Regeln prüfen
npm run social:beitrag -- beitrag.json             # prüfen und nach werbung/ausgabe/<schluessel>/ erzeugen
scripts/lege-medien-ab.sh <schluessel>             # auf dem Medien-Branch ablegen, gibt die öffentlichen Adressen aus
```

Gemeinsame Felder: `schluessel` (Kleinbuchstaben, Ziffern, Bindestrich), `vorlage`, `format`, `zielgruppe` (`eltern`, `jugendliche`, `familie`), `thema`, `anlass`,
`text` (Beschreibung unter dem Beitrag: erste Zeile höchstens 125 Zeichen, KI-Hinweis, höchstens 5 Hashtags, kein Link) und `inhalt`:

| `vorlage` | `format` | `inhalt` |
|---|---|---|
| `suchbild` | `reel` (10 s) | `motiv` (`huetchen`, `brille`, `schlaf`, `blick`, `muetze`), `welt` (`silvester`, `winter`, `sonne`, `wiese`), `frage` freiwillig (≤ 42) |
| `falten` | `reel` (12 bis 17 s) | `modell` (`hund`, `katze`, `papierschiff`, `hut`, `papierflieger`, `becher`), `frage` (≤ 42), `farbe`, `welt` |
| `haende` | `reel` (12 s) | 9er-Reihe mit den Fingern: `beispiele` (zwei Zahlen von 2 bis 9), `welt` |
| `streichholz` | `reel` (11 s) | `start` (falsche Gleichung, z. B. `5+7=2`), `ziel` (richtige nach einem Hölzchen, `9-7=2`). Das Skript prüft beides und meldet weitere Lösungen |
| `taeuschung` | `reel` (11 s) | `art`: `laenge`, `kreise`, `grau`, `parallel` |
| `zaehlen` | `reel` (11 s) | `farbe` (`blau`, `gruen`, `orange`, `pink`, `lila`, `tuerkis`), `anzahl` 4 bis 12 |
| `raetsel` | `reel` (11 s mit Countdown), `karussell` (Frage, Lösung) | `oben`, `fach`, `frage` (≤ 120), `optionen` (genau 3, ≤ 40), `richtig` (0 bis 2), `erklaerung` (≤ 160), `rechnung` (z. B. `2+3*4`) oder `geprueft` |
| `tipps` | `karussell` (Titel, je Punkt eine Seite, Liste zum Speichern) | `oben`, `titel` (≤ 70), `punkte` (3 bis 6 mit `titel` ≤ 50 und `text` ≤ 190), `schluss`, `quelle` |
| `satz` | `bild` | `oben`, `satz` (≤ 150), `notiz`, `quelle`, `stimmung` |
| `chat` | `reel`, `bild` | `oben`, `nachrichten` (3 bis 7, `von`: `kind` oder `eltern`, `text` ≤ 90), `notiz`, `stimmung` |

**Stimmen:** Aussagen von Eltern oder Kindern nur, wenn sie echt sind und die Person zugestimmt hat. Dann zusätzlich `"stimme": {"karte": "<id der freigegebenen Karte>", "erlaubnis": "JJJJ-MM-TT"}`,
im `satz` der Wortlaut, in `quelle` z. B. „Eine Mutter, per Nachricht, mit Erlaubnis“. Erfundene Stimmen, Sterne und Bewertungen lehnt die Prüfung ab, auch mit KI-Hinweis.
Erkennbar erfunden und erlaubt: `oben: "Klecksi erzählt"`, die Figur spricht in Ich-Form.

Bild-Formate enden mit einem Abspann von 2,6 s (Icon, ein Satz, „Im App Store und bei Google Play“). Der Satz ist mit `inhalt.abspann` (≤ 80) änderbar, `false` schaltet ihn ab.

`suchbild`, `falten`, `haende`, `streichholz`, `taeuschung` und `zaehlen` sind Bild-Formate und zuerst zu nehmen: Das Bild erklärt sich ohne Lesen, die Beschreibung hat höchstens 260 Zeichen.
`stimmung` ist Klecksis Gesicht: `froh`, `denkt`, `mut` oder `jubel`. Bei Rechenaufgaben rechnet das Skript nach und lehnt ab, wenn nicht genau die markierte Antwort stimmt.
Alle Regeln stehen in `scripts/lib/beitrag-regeln.mjs`, Tests: `npm run test:social`.
