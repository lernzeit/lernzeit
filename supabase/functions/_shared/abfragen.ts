// PostgREST liefert höchstens 1000 Zeilen je Anfrage, und eine lange Liste in `.in()` sprengt die Adresse.
type Seite<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** Alle Zeilen, seitenweise. Die Abfrage braucht eine feste Reihenfolge (`.order(...)`). */
export async function alleZeilen<T>(abfrage: (von: number, bis: number) => Seite<T>, groesse = 1000): Promise<T[]> {
  const zeilen: T[] = [];
  for (let von = 0; ; von += groesse) {
    const { data, error } = await abfrage(von, von + groesse - 1);
    if (error) throw error;
    zeilen.push(...(data ?? []));
    if (!data || data.length < groesse) return zeilen;
  }
}

/** `.in()` mit vielen Kennungen, in Stücken. */
export async function jeStueck<T>(ids: string[], abfrage: (teil: string[]) => Seite<T>, groesse = 100): Promise<T[]> {
  const zeilen: T[] = [];
  for (let i = 0; i < ids.length; i += groesse) {
    const { data, error } = await abfrage(ids.slice(i, i + groesse));
    if (error) throw error;
    zeilen.push(...(data ?? []));
  }
  return zeilen;
}

/** Arbeit für viele Einträge, immer nur einige gleichzeitig. */
export async function inGruppen<T, E>(liste: T[], gleichzeitig: number, arbeit: (eintrag: T) => Promise<E>): Promise<E[]> {
  const ergebnisse: E[] = [];
  for (let i = 0; i < liste.length; i += gleichzeitig) {
    ergebnisse.push(...await Promise.all(liste.slice(i, i + gleichzeitig).map(arbeit)));
  }
  return ergebnisse;
}
