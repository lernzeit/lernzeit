// E-Mails an Eltern, wenn eine wichtige Mitteilung kein Gerät erreicht hat (send-push).
import { htmlSicher } from './mail-text.ts';

export interface AnfrageMail {
  /** Schon bereinigt mit nameFuerMail() */
  kindName: string;
  minuten: number;
  /** Die Nachricht des Kindes steht nur in der App, nie in der Mail */
  mitNachricht: boolean;
  anfrageId: string;
  /** Name der Abmachung, die das Kind als erledigt gemeldet hat (Text der Eltern) */
  aufgabe?: string | null;
}

/** Kopf und Fuß aller Mails dieser Datei; `inhalt` ist fertiges HTML. */
const rahmen = (titel: string, inhalt: string) => `
<!DOCTYPE html>
<html lang="de" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #ffffff; margin: 0; padding: 0;">
  <div style="max-width: 480px; margin: 0 auto; padding: 0;">
    <div style="background-color: hsl(187, 85%, 53%); padding: 24px 25px; border-radius: 12px 12px 0 0;">
      <p style="color: #ffffff; font-size: 22px; font-weight: bold; margin: 0; letter-spacing: -0.5px;">📖 LernZeit</p>
    </div>
    <h1 style="font-size: 22px; font-weight: bold; color: hsl(240, 10%, 15%); margin: 24px 25px 12px; padding: 0;">${titel}</h1>${inhalt}
    <div style="font-size: 12px; color: hsl(240, 5%, 65%); margin: 0; padding: 16px 25px; border-top: 1px solid hsl(240, 20%, 92%); text-align: center;">
      <span style="font-weight: bold; color: hsl(187, 85%, 53%);">LernZeit</span> – Dein persönlicher Lern-Assistent
    </div>
  </div>
</body>
</html>`.trim();

export function anfrageMail(a: AnfrageMail): { betreff: string; html: string } {
  return {
    betreff: `📱 ${a.kindName} möchte Bildschirmzeit`,
    html: rahmen('Bildschirmzeit-Anfrage', `
    <p style="font-size: 15px; color: hsl(240, 5%, 45%); line-height: 1.6; margin: 0 25px 20px;">
      ${a.aufgabe
    ? `<strong>${htmlSicher(a.kindName)}</strong> hat „${htmlSicher(a.aufgabe)}“ als erledigt gemeldet und möchte dafür Bildschirmzeit:`
    : `<strong>${htmlSicher(a.kindName)}</strong> hat fleißig gelernt und möchte Bildschirmzeit einlösen:`}
    </p>
    <div style="background-color: #cffafe; border-radius: 12px; padding: 20px; text-align: center; margin: 0 25px 20px;">
      <div style="font-size: 48px; font-weight: bold; color: #0e7490;">${a.minuten}</div>
      <div style="color: #155e75; font-size: 14px;">Minuten angefragt</div>
    </div>
    ${a.mitNachricht ? `
    <p style="font-size: 14px; color: #374151; margin: 0 25px 20px;">Dazu gibt es eine Nachricht. Du liest sie in der App.</p>` : ''}
    <div style="text-align: center; margin: 8px 25px 24px;">
      <a href="https://lernzeit.app?action=approve_request&amp;request_id=${encodeURIComponent(a.anfrageId)}" style="background-color: hsl(187, 85%, 53%); color: #ffffff; font-size: 15px; font-weight: 600; border-radius: 10px; padding: 14px 28px; text-decoration: none; display: inline-block;">
        In der App antworten
      </a>
    </div>
    <p style="font-size: 13px; color: hsl(240, 5%, 65%); margin: 0 25px 24px; line-height: 1.5;">
      Öffne die LernZeit App, um die Anfrage zu genehmigen oder abzulehnen.
    </p>`),
  };
}

/** Ein weiteres Elternteil hat sich mit dem Kind verbunden: Hinweis an die bisherigen (30.12.2026). */
export function elternteilNeuMail(a: { kindName: string; neuName: string }): { betreff: string; html: string } {
  const kind = htmlSicher(a.kindName);
  const absatz = 'font-size: 15px; color: hsl(240, 5%, 45%); line-height: 1.6; margin: 0 25px 20px;';
  return {
    betreff: `👥 Neues Elternteil bei ${a.kindName}`,
    html: rahmen('Ein weiteres Elternteil ist verbunden', `
    <p style="${absatz}">
      ${a.neuName ? `Das Konto <strong>${htmlSicher(a.neuName)}</strong>` : 'Ein weiteres Konto'} ist jetzt mit <strong>${kind}</strong> verbunden. Es kann Bildschirmzeit genehmigen und Regeln ändern.
    </p>
    <p style="${absatz}">Kennst du das Konto? Dann musst du nichts tun.</p>
    <p style="${absatz}">
      Kennst du es nicht? Öffne in LernZeit „Kinder“ → ${kind} → „Konto“ und trenne es dort. Findest du es dort nicht, antworte einfach auf diese E-Mail.
    </p>`),
  };
}

/**
 * Hat die Mitteilung mindestens ein Gerät erreicht? Ist die App gelöscht oder sind Mitteilungen aus, antwortet OneSignal
 * mit Status 200, aber leerer Versand-Nummer. Bis 30.12.2026 zählte schon ein gespeichertes Gerät als erreichbar: Dann
 * kam weder Mitteilung noch Mail an.
 */
export function mitteilungAngekommen(antwort: unknown): boolean {
  return Boolean((antwort as { id?: unknown } | null)?.id);
}
