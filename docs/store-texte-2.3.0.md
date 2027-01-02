# Store-Texte für Version 2.3.0 („Abgemacht“)

Stand 02.01.2027. Nur Aussagen, die in der App umgesetzt sind. Grenzen: App Store „Werbetext“
170 Zeichen, „Neu in dieser Version“ 4.000 Zeichen, Google Play „Neuerungen“ 500 Zeichen.

## Versionen

| Plattform | Wert | Wo |
|---|---|---|
| iOS | `IOS_MARKETING_VERSION: "2.3.0"` | `codemagic.yaml` (gesetzt) |
| Android | `versionName "2.3.0"`, `versionCode` um mindestens 1 höher als der zuletzt eingereichte | `android/app/build.gradle` in Android Studio (Betreiber) |

## App Store – Werbetext (Deutsch, unter 170 Zeichen)

```
Neu: Abmachungen wie „20 Minuten lesen“ gegen Bildschirmzeit. Dein Kind tippt auf „Erledigt“, du genehmigst. Dazu eine erste Runde zum Ausprobieren ohne Konto.
```

## „Neuigkeiten“ für beide Stores (Deutsch, unter 500 Zeichen)

```
Neu: Abgemacht! Lege Aufgaben wie „20 Minuten lesen“ an. Dein Kind tippt auf „Erledigt“, du genehmigst die Zeit.

• Erste Runde ausprobieren, ganz ohne Konto
• Kind in wenigen Schritten verbinden
• Eine Erinnerung, wenn eine Anfrage liegen bleibt
• Leichtere Aufgaben, wenn dein Kind oft falsch liegt
• Lerntage in Folge werden richtig gezählt
• Neues Fach Französisch ab Klasse 5

Dazu viele kleine Verbesserungen.
```

## Hinweise für die Einreichung

- Der Text nennt keine Handysperre, er gilt deshalb für iPhone und Android.
- Review-Notizen: wie 2.1.0 (`docs/store-texte-2.1.0.md`), Kinder-Passwörter von Hand eintragen. Neu ergänzen, weil die App
  ohne Konto jetzt mit der Proberunde beginnt:

```
On first launch tap "Ich habe schon ein Konto" (I already have an account) to sign in. "Erste Runde ausprobieren" starts a short
trial round without an account; it works offline and grants no screen time.
```
