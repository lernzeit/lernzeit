-- Beitraege fuer Facebook und Instagram und Trend-Beobachtungen (29.12.2026).
--
-- Veroeffentlicht wird ueber Buffer (Connector des Social-Agenten), nicht ueber eine eigene Meta-App. Diese Tabellen
-- halten den Plan fest: Im Cockpit ist jeder Beitrag vorher zu sehen und laesst sich dort aendern oder stoppen.

create table public.social_beitraege (
  id uuid primary key default gen_random_uuid(),
  schluessel text not null unique check (schluessel ~ '^[a-z0-9][a-z0-9:_.-]{2,99}$'),
  format text not null check (format in ('bild', 'karussell', 'reel')),
  zielgruppe text not null check (zielgruppe in ('eltern', 'jugendliche', 'familie')),
  thema text not null check (char_length(btrim(thema)) between 3 and 120),
  text text not null check (char_length(text) between 20 and 2200),
  -- [{"url": "https://…", "alt": "…"}], beim Karussell in Reihenfolge
  medien jsonb not null check (jsonb_typeof(medien) = 'array' and jsonb_array_length(medien) between 1 and 10),
  -- Welcher Trend oder welche Beobachtung dahintersteht.
  anlass text not null default '' check (char_length(anlass) <= 600),
  kanaele text[] not null default array['facebook', 'instagram']
    check (cardinality(kanaele) between 1 and 2 and kanaele <@ array['facebook', 'instagram']),
  geplant_fuer timestamptz not null,
  status text not null default 'geplant' check (status in ('geplant', 'uebergeben', 'gepostet', 'gestoppt', 'fehler')),
  geholt_am timestamptz,
  -- {"facebook": "<Buffer-ID>", "instagram": "<Buffer-ID>"} und {"facebook": "https://…", …}
  buffer_ids jsonb not null default '{}'::jsonb check (jsonb_typeof(buffer_ids) = 'object'),
  links jsonb not null default '{}'::jsonb check (jsonb_typeof(links) = 'object'),
  kennzahlen jsonb not null default '{}'::jsonb check (jsonb_typeof(kennzahlen) = 'object'),
  kennzahlen_am timestamptz,
  fehler text check (char_length(fehler) <= 1000),
  gepostet_am timestamptz,
  erstellt_am timestamptz not null default now()
);
create index social_beitraege_plan on public.social_beitraege (status, geplant_fuer);

-- Was bei den Zielgruppen gerade viel Reichweite hat. Nur Thema, Machart und Zahlen in eigenen Worten,
-- keine Namen, keine Profile, keine kopierten Texte. Nach 90 Tagen geloescht.
create table public.social_trends (
  id uuid primary key default gen_random_uuid(),
  gesehen_am date not null default (now() at time zone 'Europe/Berlin')::date,
  kanal text not null check (kanal in ('instagram', 'facebook', 'tiktok', 'youtube', 'web')),
  zielgruppe text not null check (zielgruppe in ('eltern', 'jugendliche', 'familie')),
  thema text not null check (char_length(btrim(thema)) between 3 and 160),
  machart text not null default '' check (char_length(machart) <= 400),
  reichweite text not null default '' check (char_length(reichweite) <= 160),
  warum text not null default '' check (char_length(warum) <= 400),
  link text check (link ~ '^https://[^\s<>"'']{4,}$' and char_length(link) <= 500),
  erstellt_am timestamptz not null default now(),
  unique (kanal, gesehen_am, thema)
);

do $$
declare t text;
begin
  foreach t in array array['social_beitraege', 'social_trends'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('create policy nur_admin_lesen on public.%I for select to authenticated using (public.has_role(auth.uid(), ''admin''::public.app_role))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- Betreiber (Cockpit)

create function public.social_stoppen(p_id uuid, p_stopp boolean) returns public.social_beitraege
language plpgsql security definer set search_path = ''
as $fn$
declare b public.social_beitraege;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
  select * into b from public.social_beitraege where id = p_id for update;
  if not found then
    raise exception 'Beitrag nicht gefunden' using errcode = 'P0002';
  end if;
  if p_stopp and b.status = 'geplant' then
    update public.social_beitraege set status = 'gestoppt' where id = p_id returning * into b;
  elsif not p_stopp and b.status = 'gestoppt' and b.geplant_fuer > now() then
    update public.social_beitraege set status = 'geplant' where id = p_id returning * into b;
  elsif p_stopp and b.status = 'uebergeben' then
    raise exception 'Schon an Buffer übergeben. Bitte dort löschen.' using errcode = 'P0001';
  else
    raise exception 'Das geht bei diesem Beitrag nicht mehr' using errcode = 'P0001';
  end if;
  return b;
end $fn$;

-- Text oder Zeitpunkt aendern, solange der Beitrag noch nicht bei Buffer liegt.
create function public.social_bearbeiten(p_id uuid, p_text text default null, p_geplant_fuer timestamptz default null) returns public.social_beitraege
language plpgsql security definer set search_path = ''
as $fn$
declare b public.social_beitraege; v_fehler text[];
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
  select * into b from public.social_beitraege where id = p_id for update;
  if not found or b.status not in ('geplant', 'gestoppt') then
    raise exception 'Das geht bei diesem Beitrag nicht mehr' using errcode = 'P0001';
  end if;
  if nullif(btrim(p_text), '') is not null then
    v_fehler := public.social_text_fehler(p_text, b.zielgruppe);
    if cardinality(v_fehler) > 0 then
      raise exception '%', array_to_string(v_fehler, '; ') using errcode = 'P0001';
    end if;
  end if;
  if p_geplant_fuer is not null and p_geplant_fuer <= now() then
    raise exception 'Der Zeitpunkt liegt in der Vergangenheit' using errcode = 'P0001';
  end if;
  update public.social_beitraege set text = coalesce(nullif(btrim(p_text), ''), text), geplant_fuer = coalesce(p_geplant_fuer, geplant_fuer)
   where id = p_id returning * into b;
  return b;
end $fn$;

-- ---------------------------------------------------------------- Agenten

-- Textregeln, die vor jedem automatischen Beitrag gelten. Leere Liste = in Ordnung.
-- Ausfuehrlich prueft scripts/lib/beitrag-regeln.mjs; hier stehen nur die harten Grenzen.
create function public.social_text_fehler(p_text text, p_zielgruppe text) returns text[]
language sql immutable set search_path = ''
as $fn$
  select coalesce(array_agg(r.grund), '{}'::text[]) from (values
    ('KI-Hinweis fehlt', p_text !~* '(mit ki|ki-unterstützung|ki-gestützt)'),
    ('Mehr als 5 Hashtags', (select count(*) from regexp_matches(p_text, '#[[:alnum:]_]+', 'g')) > 5),
    ('Personen markiert', p_text ~ '(^|\s)@(?!lernzeit_app\M)[[:alnum:]_.]+'),
    ('Unbelegtes Versprechen', p_text ~* '(garantiert|100 ?%|nie wieder|bessere noten|unumgehbar|testsieger|kinderärzt)'),
    ('Kaufaufforderung an Kinder oder Jugendliche', p_zielgruppe = 'jugendliche'
       and p_text ~* '(kauf|premium|abo\M|jetzt holen|sag deinen eltern)'),
    ('Auftreten als Person', p_text ~* '(vater von|mutter von|meine[nr]? (tochter|töchter|sohn|söhne|kinder)|ich als gründer)')
  ) r(grund, trifft) where r.trifft
$fn$;

create function public.agent_beitrag(p jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid;
  v_wann timestamptz;
  v_fehler text[];
begin
  if jsonb_typeof(p) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'grund', 'kein_objekt');
  end if;
  if not public.agent_erlaubt('social') then
    return jsonb_build_object('ok', false, 'grund', 'ausgeschaltet');
  end if;
  select id into v_id from public.social_beitraege where schluessel = p ->> 'schluessel';
  if found then
    return jsonb_build_object('ok', true, 'id', v_id, 'neu', false);
  end if;
  v_wann := (p ->> 'geplant_fuer')::timestamptz;
  if v_wann is null or v_wann < now() + interval '30 minutes' or v_wann > now() + interval '21 days' then
    return jsonb_build_object('ok', false, 'grund', 'zeitpunkt');
  end if;
  v_fehler := public.social_text_fehler(coalesce(p ->> 'text', ''), p ->> 'zielgruppe');
  if cardinality(v_fehler) > 0 then
    return jsonb_build_object('ok', false, 'grund', array_to_string(v_fehler, '; '));
  end if;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p -> 'medien') = 'array' then p -> 'medien' else '[]'::jsonb end) m
              where coalesce(m ->> 'url', '') !~ '^https://raw\.githubusercontent\.com/lernzeit/lernzeit/[A-Za-z0-9/_.-]+\.(jpg|mp4)$'
                 or char_length(coalesce(m ->> 'alt', '')) not between 10 and 1000) then
    return jsonb_build_object('ok', false, 'grund', 'medien: nur eigene Dateien (jpg, mp4) mit Bildbeschreibung');
  end if;
  -- Hoechstens ein Beitrag am Tag, damit die Seite nicht zuspammt.
  if exists (select 1 from public.social_beitraege
              where status in ('geplant', 'uebergeben', 'gepostet')
                and (geplant_fuer at time zone 'Europe/Berlin')::date = (v_wann at time zone 'Europe/Berlin')::date) then
    return jsonb_build_object('ok', false, 'grund', 'tag_belegt');
  end if;
  insert into public.social_beitraege (schluessel, format, zielgruppe, thema, text, medien, anlass, kanaele, geplant_fuer)
  values (p ->> 'schluessel', p ->> 'format', p ->> 'zielgruppe', btrim(p ->> 'thema'), p ->> 'text', p -> 'medien',
          coalesce(p ->> 'anlass', ''),
          coalesce((select array_agg(k) from jsonb_array_elements_text(p -> 'kanaele') k), array['facebook', 'instagram']), v_wann)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'neu', true);
exception
  when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format
    or datetime_field_overflow or invalid_parameter_value then
    return jsonb_build_object('ok', false, 'grund', 'ungueltig: ' || left(sqlerrm, 200));
end $fn$;

-- Faellige Beitraege an Buffer uebergeben. erneut = true: Ein frueherer Lauf hat ihn schon geholt, aber nichts
-- gemeldet. Dann zuerst in Buffer nachsehen, ob er dort schon steht.
-- Verpasste Beitraege (Lauf ausgefallen) ruecken auf den naechsten freien Tag zur gleichen Uhrzeit.
create function public.agent_beitraege_holen(p_stunden int default 6) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare v_aus jsonb; r record; v_neu timestamp;
begin
  if not public.agent_erlaubt('social') then
    return '[]'::jsonb;
  end if;
  for r in select id, geplant_fuer at time zone 'Europe/Berlin' as lokal from public.social_beitraege
            where status = 'geplant' and geplant_fuer < now() order by geplant_fuer loop
    v_neu := (now() at time zone 'Europe/Berlin')::date + r.lokal::time;
    while v_neu <= (now() at time zone 'Europe/Berlin') or exists (select 1 from public.social_beitraege b
        where b.id <> r.id and b.status in ('geplant', 'uebergeben', 'gepostet') and (b.geplant_fuer at time zone 'Europe/Berlin')::date = v_neu::date) loop
      v_neu := v_neu + interval '1 day';
    end loop;
    update public.social_beitraege set geplant_fuer = v_neu at time zone 'Europe/Berlin' where id = r.id;
  end loop;
  with wahl as (
    select id, geholt_am is not null as erneut from public.social_beitraege
     where status = 'geplant' and geplant_fuer between now() and now() + make_interval(hours => least(greatest(p_stunden, 1), 72))
     order by geplant_fuer for update skip locked
  ), geholt as (
    update public.social_beitraege b set geholt_am = now() from wahl where b.id = wahl.id returning b.*, wahl.erneut
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'format', format, 'text', text, 'medien', medien, 'kanaele', to_jsonb(kanaele),
      'geplant_fuer', to_char(geplant_fuer at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'erneut', erneut) order by geplant_fuer), '[]'::jsonb)
    into v_aus from geholt;
  return v_aus;
end $fn$;

-- Stand melden: uebergeben (buffer_ids), gepostet (links, kennzahlen) oder fehler.
create function public.agent_beitrag_melden(p_id uuid, p jsonb) returns boolean
language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.social_beitraege
     set status = coalesce(p ->> 'status', status),
         buffer_ids = buffer_ids || coalesce(p -> 'buffer_ids', '{}'::jsonb),
         links = links || coalesce(p -> 'links', '{}'::jsonb),
         kennzahlen = case when p ? 'kennzahlen' then p -> 'kennzahlen' else kennzahlen end,
         kennzahlen_am = case when p ? 'kennzahlen' then now() else kennzahlen_am end,
         fehler = case when p ? 'fehler' then left(p ->> 'fehler', 1000) else fehler end,
         gepostet_am = case when p ->> 'status' = 'gepostet' and gepostet_am is null then now() else gepostet_am end
   where id = p_id and status in ('geplant', 'uebergeben', 'gepostet', 'fehler')
     and coalesce(p ->> 'status', 'uebergeben') in ('uebergeben', 'gepostet', 'fehler');
  return found;
end $fn$;

create function public.agent_trend(p jsonb) returns boolean
language plpgsql security definer set search_path = ''
as $fn$
begin
  delete from public.social_trends where gesehen_am < current_date - 90;
  insert into public.social_trends (kanal, zielgruppe, thema, machart, reichweite, warum, link)
  values (p ->> 'kanal', p ->> 'zielgruppe', btrim(p ->> 'thema'), coalesce(p ->> 'machart', ''), coalesce(p ->> 'reichweite', ''),
          coalesce(p ->> 'warum', ''), p ->> 'link')
  on conflict (kanal, gesehen_am, thema) do nothing;
  return found;
end $fn$;

revoke execute on function public.social_text_fehler(text, text), public.agent_beitrag(jsonb), public.agent_beitraege_holen(int),
  public.agent_beitrag_melden(uuid, jsonb), public.agent_trend(jsonb) from public, anon, authenticated;
grant execute on function public.social_text_fehler(text, text), public.agent_beitrag(jsonb), public.agent_beitraege_holen(int),
  public.agent_beitrag_melden(uuid, jsonb), public.agent_trend(jsonb) to service_role;
revoke execute on function public.social_stoppen(uuid, boolean), public.social_bearbeiten(uuid, text, timestamptz) from public, anon;
grant execute on function public.social_stoppen(uuid, boolean), public.social_bearbeiten(uuid, text, timestamptz) to authenticated;
