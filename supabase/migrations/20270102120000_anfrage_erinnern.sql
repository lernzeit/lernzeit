-- Bleibt eine Bildschirmzeit-Anfrage liegen, werden die Eltern einmal erinnert (02.01.2027).
-- Bisher kam nur beim Eingang eine Mitteilung. Wurde sie übersehen, blieb die Anfrage für immer offen.
-- Wer wann erinnert wird, entscheidet diese Funktion; gesendet wird in send-push (Ereignis anfragen_erinnern, alle 15 Minuten).

-- Nur der Server schreibt: Apps haben auf screen_time_requests seit 29.12.2026 nur Leserechte.
-- Alle vorhandenen Anfragen bekommen 1970 als „schon erledigt“, damit nach der Einführung keine alte erinnert wird.
alter table public.screen_time_requests add column if not exists erinnert_am timestamptz default '1970-01-01 00:00:00+00';
alter table public.screen_time_requests alter column erinnert_am set default null;

-- Schalter in den Mitteilungseinstellungen der Eltern
alter table public.profiles add column if not exists anfrage_erinnerung boolean not null default true;

-- Wählt fällige Anfragen aus und vermerkt sie im selben Schritt: Auch zwei Läufe gleichzeitig erinnern nur einmal.
-- Fällig: offen, 45 bis 120 Minuten alt, zwischen 8:00 und 20:30 Uhr in Berlin, das Kind heute noch nicht erinnert.
-- Bei mehreren Anfragen eines Kindes zählt die älteste. Will kein Elternteil erinnert werden, bleibt die Anfrage unberührt.
create or replace function public.anfragen_erinnern(p_jetzt timestamptz default now())
returns table (request_id uuid, child_id uuid, minuten integer, eltern uuid[])
language plpgsql security definer set search_path to '' as $$
#variable_conflict use_column
declare
  v_ort timestamp := p_jetzt at time zone 'Europe/Berlin';
begin
  if v_ort::time < '08:00' or v_ort::time > '20:30' then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtext('anfragen_erinnern'));
  return query
  with empfaenger as (
    select b.child_id as kind, array_agg(distinct b.parent_id) as eltern
    from public.parent_child_relationships b
    join public.profiles p on p.id = b.parent_id
    where p.anfrage_erinnerung
    group by b.child_id
  ), faellig as (
    select distinct on (a.child_id) a.id, e.eltern
    from public.screen_time_requests a
    join empfaenger e on e.kind = a.child_id
    where a.status = 'pending' and a.erinnert_am is null
      and a.created_at <= p_jetzt - interval '45 minutes'
      and a.created_at > p_jetzt - interval '120 minutes'
      and not exists (
        select 1 from public.screen_time_requests h
        where h.child_id = a.child_id and (h.erinnert_am at time zone 'Europe/Berlin')::date = v_ort::date)
    order by a.child_id, a.created_at, a.id
  )
  update public.screen_time_requests r
     set erinnert_am = p_jetzt
    from faellig f
   where r.id = f.id and r.status = 'pending'
  returning r.id, r.child_id, r.requested_minutes, f.eltern;
end;
$$;
revoke execute on function public.anfragen_erinnern(timestamptz) from public, anon, authenticated;
grant execute on function public.anfragen_erinnern(timestamptz) to service_role;
