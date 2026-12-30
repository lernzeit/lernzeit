/**
 * Prueft die Angaben fuer ein Kinderkonto (`confirm-child-account`), 30.12.2026.
 *
 * Die Funktion legt Konten ohne Anmeldung ueber die Admin-API an. Bis dahin pruefte nur die App das Format: Eine Klasse
 * ausserhalb von 1–10 liess das Profil scheitern (Konto ohne Profil), und ein Name durfte beliebig lang sein.
 */
export interface Kinderkonto {
  email: string;
  password: string;
  name: string;
  grade: number;
  username: string;
  code: string;
}

export function pruefeKinderkonto(roh: unknown): Kinderkonto | { fehler: string } {
  const b = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  const username = text(b.username).toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return { fehler: 'Der Benutzername muss 3–20 Zeichen lang sein und darf nur Buchstaben, Zahlen und _ enthalten.' };
  }
  // Diese Adresse bildet die App selbst: benutzername_zufall@lernzeit.internal
  const email = text(b.email).toLowerCase();
  if (!/^[a-z0-9_]{3,40}@lernzeit\.internal$/.test(email)) return { fehler: 'Konto konnte nicht erstellt werden.' };

  const password = typeof b.password === 'string' ? b.password : '';
  if (password.length < 6 || new TextEncoder().encode(password).length > 72) {
    return { fehler: 'Das Passwort muss 6 bis 72 Zeichen lang sein.' };
  }
  const code = text(b.invitationCode);
  if (code && !/^\d{6}$/.test(code)) return { fehler: 'Der Einladungscode besteht aus 6 Ziffern.' };

  const klasse = Number(b.grade);
  return {
    email,
    password,
    // deno-lint-ignore no-control-regex
    name: text(b.name).replace(/[\u0000-\u001f\u007f\s]+/g, ' ').slice(0, 50) || username,
    grade: Number.isInteger(klasse) && klasse >= 1 && klasse <= 10 ? klasse : 1,
    username,
    code,
  };
}
