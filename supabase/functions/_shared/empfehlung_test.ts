import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { empfehlungWeiter, istAktiv } from "./empfehlung.ts";

const JETZT = Date.parse("2026-12-30T12:00:00Z");
const vor = (tage: number) => new Date(JETZT - tage * 86_400_000).toISOString();

Deno.test("aktiv: sieben Tage dabei und drei verschiedene Lerntage", () => {
  assertEquals(istAktiv(vor(8), [vor(1), vor(2), vor(3)], JETZT), true);
  assertEquals(istAktiv(vor(6), [vor(1), vor(2), vor(3)], JETZT), false);
  assertEquals(istAktiv(vor(8), [vor(1), vor(1), vor(1)], JETZT), false);
  assertEquals(istAktiv(vor(8), [], JETZT), false);
  // Zeitstempel, wie PostgREST sie liefert
  assertEquals(istAktiv(vor(8), ["2026-12-29T23:30:00+00:00", "2026-12-28 10:00:00+00", vor(5)], JETZT), true);
});

/** Kleiner Nachbau der Tabellen: genug für die Reihenfolge „belegen, gutschreiben, bei Fehler zurück“. */
function nachbau(status: string[], { grenze = 6, rpcFehler = "" } = {}) {
  const zeilen = status.map((s, i) => ({ id: `r${i}`, referrer_id: "w", status: s }));
  const stufen: number[] = [];
  const gutschriften: string[] = [];
  const db = {
    from: (tabelle: string) => {
      const filter: [string, unknown][] = [];
      let werte: Record<string, unknown> | null = null, loeschen = false;
      const passt = (z: Record<string, unknown>) =>
        filter.every(([k, v]) => (Array.isArray(v) ? v.includes(z[k]) : z[k] === v));
      const ausfuehren = () => {
        if (tabelle === "referral_milestones") {
          if (loeschen) stufen.splice(0, stufen.length, ...stufen.filter((m) => m !== filter.find(([k]) => k === "milestone")?.[1]));
          return { data: null, error: null };
        }
        const treffer = zeilen.filter(passt);
        if (werte) treffer.forEach((z) => Object.assign(z, werte));
        return { data: treffer.map((z) => ({ ...z })), count: treffer.length, error: null };
      };
      const kette = {
        update: (w: Record<string, unknown>) => { werte = w; return kette; },
        delete: () => { loeschen = true; return kette; },
        select: () => kette,
        eq: (k: string, v: unknown) => { filter.push([k, v]); return kette; },
        in: (k: string, v: unknown[]) => { filter.push([k, v]); return kette; },
        insert: ({ milestone }: { milestone: number }) => {
          if (stufen.includes(milestone)) return Promise.resolve({ error: { message: "doppelt" } });
          stufen.push(milestone);
          return Promise.resolve({ error: null });
        },
        then: (ok: (x: unknown) => unknown) => Promise.resolve(ausfuehren()).then(ok),
      };
      return kette;
    },
    rpc: (name: string, w: Record<string, unknown>) => {
      if (name === "cap_referral_grant") return Promise.resolve({ data: Math.min(1, grenze - gutschriften.length), error: null });
      if (rpcFehler && String(w.p_reason).startsWith(rpcFehler)) return Promise.resolve({ data: null, error: { message: "gestört" } });
      gutschriften.push(String(w.p_reason));
      return Promise.resolve({ data: null, error: null });
    },
  };
  return { db: db as never, zeilen, stufen, gutschriften };
}

Deno.test("eine Empfehlung bringt ihren Monat genau einmal, auch bei gleichzeitigen Aufrufen", async () => {
  const n = nachbau(["invited"]);
  const e = { ...n.zeilen[0] };
  const ergebnis = await Promise.all([empfehlungWeiter(n.db, e, "active"), empfehlungWeiter(n.db, e, "active")]);
  assertEquals(ergebnis.filter((x) => x !== null), [1]);
  assertEquals(n.gutschriften, ["referral_active"]);
  assertEquals(n.zeilen[0].status, "active");
});

Deno.test("dritte Familie: ein Monat dazu, und den nur einmal", async () => {
  const n = nachbau(["active", "paying", "invited", "active"]);
  assertEquals(await empfehlungWeiter(n.db, { ...n.zeilen[2] }, "paying"), 2);
  assertEquals(n.gutschriften, ["referral_paying", "milestone_3"]);
  assertEquals(await empfehlungWeiter(n.db, { ...n.zeilen[3] }, "paying"), 1);
  assertEquals(n.stufen, [3]);
});

Deno.test("Höchstgrenze: die Empfehlung zählt, bringt aber nichts mehr", async () => {
  const n = nachbau(["invited"], { grenze: 0 });
  assertEquals(await empfehlungWeiter(n.db, { ...n.zeilen[0] }, "active"), 0);
  assertEquals(n.zeilen[0].status, "active");
  assertEquals(n.gutschriften, []);
});

Deno.test("Gutschrift gestört: alles bleibt offen und wird nachgeholt", async () => {
  const n = nachbau(["invited"], { rpcFehler: "referral" });
  await assertRejects(() => empfehlungWeiter(n.db, { ...n.zeilen[0] }, "active"), Error, "gestört");
  assertEquals(n.zeilen[0].status, "invited");
  const m = nachbau(["active", "active", "invited"], { rpcFehler: "milestone" });
  await assertRejects(() => empfehlungWeiter(m.db, { ...m.zeilen[2] }, "active"), Error, "gestört");
  assertEquals([m.zeilen[2].status, m.gutschriften.length, m.stufen.length], ["active", 1, 0]);
});
