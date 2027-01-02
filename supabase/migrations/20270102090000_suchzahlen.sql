-- Zahlen aus der Google Search Console fuer den Agenten "Produkt und Vertrieb". Die Funktion suchzahlen legt sie woechentlich ab.
create table public.suchzahlen (
  id uuid primary key default gen_random_uuid(),
  erstellt_am timestamptz not null default now(),
  quelle text not null check (quelle in ('hand', 'auto')),
  von date not null,
  bis date not null check (bis >= von),
  daten jsonb not null check (jsonb_typeof(daten) = 'object' and pg_column_size(daten) < 400000)
);
alter table public.suchzahlen enable row level security;
revoke all on public.suchzahlen from public, anon, authenticated;
grant select, insert, delete on public.suchzahlen to service_role;

/** Die neuesten Staende, der juengste zuerst. Nur fuer Agenten (Datenbankzugang, Service-Rolle). */
create function public.agent_suche(p_anzahl int default 1) returns jsonb
language sql stable security definer set search_path = ''
as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('abgerufen', x.erstellt_am, 'quelle', x.quelle, 'von', x.von, 'bis', x.bis, 'daten', x.daten) order by x.erstellt_am desc), '[]'::jsonb)
    from (select * from public.suchzahlen order by erstellt_am desc limit greatest(1, least(coalesce(p_anzahl, 1), 8))) x
$fn$;
revoke execute on function public.agent_suche(int) from public, anon, authenticated;
grant execute on function public.agent_suche(int) to service_role;
