// Die eine Nachfrage an Eltern, bei denen LernZeit stecken geblieben ist (Funktion nachfrage-mails).
//
// Anders als die Service-Mails ist sie Werbung im Sinne des UWG (BGH VI ZR 225/17). Sie geht deshalb nur an Konten,
// die bei der Registrierung auf die Nachfrage und ihr Widerspruchsrecht hingewiesen wurden (nachfrage_auswahl()),
// und nennt das Widerspruchsrecht noch einmal. Bewusst schlicht: kein Knopf, kein Angebot, eine Frage.

export type Stufe = 'ohne_kind' | 'nicht_gelernt' | 'nicht_beantragt' | 'aufgehoert';
export const STUFEN: Stufe[] = ['ohne_kind', 'nicht_gelernt', 'nicht_beantragt', 'aufgehoert'];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const datum = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' }).format(new Date(iso));

/** Was wir sehen, und die eine Frage dazu. */
const FRAGE: Record<Stufe, (am: string) => [string, string]> = {
  ohne_kind: (am) => [
    `du hast dich am ${am} bei LernZeit angemeldet, aber noch kein Kind verbunden.`,
    'Was hat dir gefehlt, oder was hat dich gestört?',
  ],
  nicht_gelernt: () => [
    'dein Kind ist mit LernZeit verbunden, hat aber noch keine Aufgabe gelöst.',
    'Woran lag es?',
  ],
  nicht_beantragt: () => [
    'dein Kind hat mit LernZeit gelernt, aber noch nie Bildschirmzeit beantragt.',
    'Hat etwas nicht funktioniert, oder braucht ihr das gar nicht?',
  ],
  aufgehoert: () => [
    'ihr habt LernZeit eine Weile genutzt und dann aufgehört.',
    'Was war der Grund?',
  ],
};

export function nachfrage(stufe: Stufe, d: { name: string | null; registriertAm: string }): { betreff: string; vorschau: string; html: string; text: string } {
  const [stand, frage] = FRAGE[stufe](datum(d.registriertAm));
  const name = (d.name ?? '').trim();
  const absaetze = [
    name ? `Hallo ${name},` : 'Hallo,',
    `${stand} Wir möchten verstehen, warum.`,
    frage,
    'Ein Satz reicht. Antworte einfach auf diese Mail, auch wenn die Antwort unbequem ist. Zum Beispiel: zu kompliziert, das Kind hatte keine Lust, die Aufgaben passten nicht oder etwas hat nicht funktioniert.',
    'Viele Grüße\nLernZeit',
  ];
  const p = (t: string, fett = false) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1f2937;${fett ? 'font-weight:600;' : ''}">${esc(t).replace(/\n/g, '<br>')}</p>`;
  const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Eine Frage zu LernZeit</title></head>
<body style="margin:0;padding:24px;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
<div style="max-width:560px;">
${absaetze.map((a, i) => p(a, i === 2)).join('\n')}
<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.6;color:#6b7280;">
Du bekommst diese einmalige Nachfrage, weil du ein Elternkonto bei LernZeit angelegt hast und wir dich dabei darauf hingewiesen haben.
Du kannst der Nutzung deiner E-Mail-Adresse dafür jederzeit widersprechen: mit einer kurzen Antwort oder hier:
<a href="[unsubscribe_url]" style="color:#6b7280;">E-Mails von LernZeit abbestellen</a>.<br><br>
LernZeit UG (haftungsbeschränkt) · Drachengasse 10 · 99084 Erfurt · Sitz der Gesellschaft: Erfurt · Amtsgericht Jena, HRB 524759 ·
<a href="mailto:info@lernzeit.app" style="color:#6b7280;">info@lernzeit.app</a> ·
<a href="https://lernzeit.app/datenschutz" style="color:#6b7280;">Datenschutz</a> · <a href="https://lernzeit.app/impressum" style="color:#6b7280;">Impressum</a></p>
</div></body></html>`;
  return { betreff: 'Eine Frage zu LernZeit', vorschau: frage, html, text: absaetze.join('\n\n') };
}
