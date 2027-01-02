-- „Abgemacht“ (02.01.2027): Eltern legen Aufgaben rund ums Lernen an (20 Minuten lesen, 15 Minuten Zeit), das Kind meldet sie
-- als erledigt, daraus wird eine normale Bildschirmzeit-Anfrage. Genehmigt wird immer von Hand, die Tagesobergrenze gilt weiter.
-- Apps schreiben und lesen nur über die vier Funktionen unten; die Minuten kommen immer aus der Tabelle, nie aus der App.

create table if not exists public.kind_abmachungen (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references auth.users(id) on delete cascade,
  -- Wer sie angelegt hat. Löscht dieses Elternteil sein Konto, bleibt die Abmachung für das andere.
  parent_id uuid references auth.users(id) on delete set null,
  titel text not null check (char_length(titel) between 1 and 60),
  minuten integer not null check (minuten in (5, 10, 15, 20, 30)),
  -- 1 = Montag … 7 = Sonntag; null = einmal
  wochentage smallint[] check (wochentage <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(wochentage) between 1 and 7),
  created_at timestamptz not null default now(),
  beendet_am timestamptz
);
create index if not exists kind_abmachungen_kind on public.kind_abmachungen (child_id) where beendet_am is null;
create index if not exists kind_abmachungen_eltern on public.kind_abmachungen (parent_id);
alter table public.kind_abmachungen enable row level security;
revoke all on public.kind_abmachungen from public, anon, authenticated;

-- Die Anfrage merkt sich Abmachung, Tag und Namen; der Name bleibt lesbar, auch wenn die Abmachung beendet wird.
alter table public.screen_time_requests add column if not exists abmachung_id uuid references public.kind_abmachungen(id) on delete set null;
alter table public.screen_time_requests add column if not exists abmachung_tag date;
alter table public.screen_time_requests add column if not exists aufgabe text;
-- Je Aufgabe und Tag höchstens einmal
create unique index if not exists screen_time_requests_abmachung_tag on public.screen_time_requests (abmachung_id, abmachung_tag);

-- Hat ein verbundenes Elternteil Premium? Gleiche Regel wie ich_habe_premium().
create or replace function public.kind_hat_premium(p_kind uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.subscriptions s
      join public.parent_child_relationships r on r.parent_id = s.user_id and r.child_id = p_kind
     where s.plan = 'premium' and s.status <> 'canceled'
       and ((s.status = 'active' and s.quelle is distinct from 'revenuecat')
            or greatest(s.trial_end, s.current_period_end)
               + case when s.quelle = 'revenuecat' and s.cancel_at is null then interval '3 days' else interval '0' end
               > now()));
$$;
revoke execute on function public.kind_hat_premium(uuid) from public, anon, authenticated;

-- Laufende Abmachungen: nicht beendet, und eine einmalige ist noch nicht genehmigt. Ohne Premium gilt nur die älteste,
-- die übrigen ruhen, bis es wieder Premium gibt.
create or replace function public.abmachungen_laufend(p_kind uuid)
returns table (id uuid, titel text, minuten integer, wochentage smallint[], parent_id uuid, created_at timestamptz, ruht boolean)
language sql stable security definer set search_path to '' as $$
  select a.id, a.titel, a.minuten, a.wochentage, a.parent_id, a.created_at,
         row_number() over (order by a.created_at, a.id) > 1 and not public.kind_hat_premium(p_kind)
    from public.kind_abmachungen a
   where a.child_id = p_kind and a.beendet_am is null
     and (a.wochentage is not null or not exists (
       select 1 from public.screen_time_requests s where s.abmachung_id = a.id and s.status = 'approved'));
$$;
revoke execute on function public.abmachungen_laufend(uuid) from public, anon, authenticated;

-- Liste für das Kind selbst und seine Eltern. stand: offen, wartet, genehmigt, abgelehnt (heute).
-- Eine einmalige, die heute genehmigt wurde, steht für den Rest des Tages noch da.
create or replace function public.abmachungen_des_kindes(p_kind uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  v_heute date := (now() at time zone 'Europe/Berlin')::date;
begin
  if auth.uid() is null or not (auth.uid() = p_kind or public.ist_mein_kind(p_kind)) then
    raise exception 'Nicht erlaubt' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'premium', public.kind_hat_premium(p_kind),
    'abmachungen', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', z.id, 'titel', z.titel, 'minuten', z.minuten, 'wochentage', to_jsonb(z.wochentage), 'ruht', z.ruht,
               'heute', z.wochentage is null or extract(isodow from v_heute)::smallint = any (z.wochentage),
               'stand', coalesce(z.stand, 'offen')) order by z.created_at, z.id)
        from (
          select l.id, l.titel, l.minuten, l.wochentage, l.created_at, l.ruht,
                 (select case s.status when 'pending' then 'wartet' when 'denied' then 'abgelehnt' else 'genehmigt' end
                    from public.screen_time_requests s
                   where s.abmachung_id = l.id
                     and (s.abmachung_tag = v_heute or (l.wochentage is null and s.status = 'pending'))
                   order by s.created_at desc limit 1) as stand
            from public.abmachungen_laufend(p_kind) l
          union all
          select a.id, a.titel, a.minuten, a.wochentage, a.created_at, false, 'genehmigt'
            from public.kind_abmachungen a
           where a.child_id = p_kind and a.beendet_am is null and a.wochentage is null
             and exists (select 1 from public.screen_time_requests s
                          where s.abmachung_id = a.id and s.status = 'approved'
                            and (s.responded_at at time zone 'Europe/Berlin')::date = v_heute)
        ) z), '[]'::jsonb));
end;
$$;
revoke execute on function public.abmachungen_des_kindes(uuid) from public, anon;
grant execute on function public.abmachungen_des_kindes(uuid) to authenticated;

-- Anlegen: nur verbundene Eltern. Kostenlos eine laufende, mit Premium beliebig viele (Bremse bei 30 gegen Missbrauch).
create or replace function public.abmachung_anlegen(p_kind uuid, p_titel text, p_minuten integer, p_wochentage smallint[] default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_titel text := btrim(regexp_replace(coalesce(p_titel, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
  v_tage smallint[];
  v_zahl integer;
  v_id uuid;
begin
  if auth.uid() is null or not public.ist_mein_kind(p_kind) then
    raise exception 'Nicht erlaubt' using errcode = '42501';
  end if;
  if p_wochentage is not null then
    select array_agg(distinct t order by t) into v_tage from unnest(p_wochentage) t;
  end if;
  if char_length(v_titel) not between 1 and 60 or p_minuten is null or p_minuten not in (5, 10, 15, 20, 30)
     or (p_wochentage is not null and (v_tage is null or array_position(v_tage, null) is not null
         or not v_tage <@ array[1,2,3,4,5,6,7]::smallint[])) then
    return jsonb_build_object('ok', false, 'grund', 'angaben');
  end if;
  perform pg_advisory_xact_lock(hashtext('abmachung:' || p_kind::text));
  select count(*) into v_zahl from public.abmachungen_laufend(p_kind);
  if v_zahl >= 1 and not public.kind_hat_premium(p_kind) then
    return jsonb_build_object('ok', false, 'grund', 'premium');
  end if;
  if v_zahl >= 30 then
    return jsonb_build_object('ok', false, 'grund', 'zu_viele');
  end if;
  insert into public.kind_abmachungen (child_id, parent_id, titel, minuten, wochentage)
  values (p_kind, auth.uid(), v_titel, p_minuten, v_tage) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke execute on function public.abmachung_anlegen(uuid, text, integer, smallint[]) from public, anon;
grant execute on function public.abmachung_anlegen(uuid, text, integer, smallint[]) to authenticated;

-- Beenden: jedes verbundene Elternteil. Eine schon gestellte Anfrage bleibt stehen und wird normal beantwortet.
create or replace function public.abmachung_beenden(p_id uuid)
returns boolean language plpgsql security definer set search_path to '' as $$
begin
  update public.kind_abmachungen a set beendet_am = now()
   where a.id = p_id and a.beendet_am is null and auth.uid() is not null and public.ist_mein_kind(a.child_id);
  return found;
end;
$$;
revoke execute on function public.abmachung_beenden(uuid) from public, anon;
grant execute on function public.abmachung_beenden(uuid) to authenticated;

-- „Erledigt“: nur das Kind selbst, je Aufgabe und Tag einmal. Legt eine offene Anfrage an, höchstens bis zur Tagesobergrenze
-- (Tag in UTC und Vorgaben 30/60 wie in der Funktion screen-time-request).
create or replace function public.abmachung_erledigt(p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_kind uuid := auth.uid();
  v_heute date := (now() at time zone 'Europe/Berlin')::date;
  v_tag_ab timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v_wochenende boolean := extract(isodow from now() at time zone 'UTC') in (6, 7);
  v record;
  v_eltern uuid;
  v_grenze integer;
  v_belegt integer;
  v_minuten integer;
  v_anfrage uuid;
begin
  if v_kind is null then
    raise exception 'Nicht erlaubt' using errcode = '42501';
  end if;
  -- Dieselbe Sperre wie anfrage_anlegen(): nacheinander je Kind, sonst überschreiten zwei Anfragen die Obergrenze.
  perform pg_advisory_xact_lock(hashtext('anfrage:' || v_kind::text));
  select * into v from public.abmachungen_laufend(v_kind) l where l.id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'grund', 'weg');
  end if;
  if v.ruht then
    return jsonb_build_object('ok', false, 'grund', 'ruht');
  end if;
  if v.wochentage is not null and not extract(isodow from v_heute)::smallint = any (v.wochentage) then
    return jsonb_build_object('ok', false, 'grund', 'nicht_heute');
  end if;
  if exists (select 1 from public.screen_time_requests s where s.abmachung_id = p_id
              and (s.abmachung_tag = v_heute or (v.wochentage is null and s.status = 'pending'))) then
    return jsonb_build_object('ok', false, 'grund', 'schon_gemeldet');
  end if;
  -- Gefragt werden alle Eltern; in der Anfrage steht, wer die Abmachung angelegt hat, sonst das am längsten verbundene.
  select r.parent_id into v_eltern from public.parent_child_relationships r
   where r.child_id = v_kind order by r.parent_id is not distinct from v.parent_id desc, r.created_at, r.id limit 1;
  if v_eltern is null then
    return jsonb_build_object('ok', false, 'grund', 'nicht_verbunden');
  end if;
  select case when v_wochenende then c.weekend_max_minutes else c.weekday_max_minutes end into v_grenze
    from public.child_settings c where c.child_id = v_kind limit 1;
  v_grenze := coalesce(v_grenze, case when v_wochenende then 60 else 30 end);
  select coalesce(sum(s.requested_minutes), 0) into v_belegt from public.screen_time_requests s
   where s.child_id = v_kind and s.status in ('pending', 'approved') and s.created_at >= v_tag_ab;
  v_minuten := least(v.minuten, v_grenze - v_belegt);
  if v_minuten < 1 then
    return jsonb_build_object('ok', false, 'grund', 'obergrenze');
  end if;
  -- earned_minutes = 0: nicht durch Lernen in LernZeit verdient (ältere Apps zeigen diese Zahl)
  insert into public.screen_time_requests (child_id, parent_id, requested_minutes, earned_minutes, abmachung_id, abmachung_tag, aufgabe)
  values (v_kind, v_eltern, v_minuten, 0, p_id, v_heute, v.titel) returning id into v_anfrage;
  return jsonb_build_object('ok', true, 'minuten', v_minuten, 'anfrage', v_anfrage);
end;
$$;
revoke execute on function public.abmachung_erledigt(uuid) from public, anon;
grant execute on function public.abmachung_erledigt(uuid) to authenticated;
