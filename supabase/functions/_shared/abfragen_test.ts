import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { alleZeilen, inGruppen, jeStueck } from './abfragen.ts';

const zahlen = Array.from({ length: 2300 }, (_, i) => i);

Deno.test('alleZeilen holt auch, was hinter den ersten 1000 Zeilen liegt', async () => {
  const seiten: number[][] = [];
  const alle = await alleZeilen((von, bis) => {
    seiten.push([von, bis]);
    return Promise.resolve({ data: zahlen.slice(von, bis + 1), error: null });
  });
  assertEquals(alle.length, 2300);
  assertEquals(seiten, [[0, 999], [1000, 1999], [2000, 2999]]);
  assertEquals(await alleZeilen(() => Promise.resolve({ data: null, error: null })), []);
  await assertRejects(() => alleZeilen(() => Promise.resolve({ data: null, error: new Error('weg') })));
});

Deno.test('jeStueck teilt lange Listen, leere Listen fragen nichts ab', async () => {
  const groessen: number[] = [];
  const ids = zahlen.slice(0, 250).map(String);
  const gefunden = await jeStueck(ids, (teil) => {
    groessen.push(teil.length);
    return Promise.resolve({ data: teil, error: null });
  });
  assertEquals(gefunden, ids);
  assertEquals(groessen, [100, 100, 50]);
  assertEquals(await jeStueck([], () => Promise.reject(new Error('darf nicht laufen'))), []);
});

Deno.test('inGruppen hält die Reihenfolge und die Obergrenze ein', async () => {
  let laufend = 0, hoechstens = 0;
  const doppelt = await inGruppen(zahlen.slice(0, 12), 5, async (z) => {
    hoechstens = Math.max(hoechstens, ++laufend);
    await Promise.resolve();
    laufend--;
    return z * 2;
  });
  assertEquals(doppelt, zahlen.slice(0, 12).map((z) => z * 2));
  assertEquals(hoechstens, 5);
});
