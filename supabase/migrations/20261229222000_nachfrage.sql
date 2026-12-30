-- Nachfrage bei Eltern, die stecken geblieben sind (29.12.2026).
--
-- Eine Bitte um Rueckmeldung per E-Mail ist Werbung im Sinne des UWG (BGH VI ZR 225/17). Erlaubt ist sie ohne
-- ausdrueckliche Einwilligung nur unter § 7 Abs. 3 UWG: Bei der Registrierung und in jeder Mail muss klar auf das
-- Widerspruchsrecht hingewiesen werden. Deshalb bekommen nur Konten eine Mail, bei deren Registrierung der Hinweis
-- stand (Metadatum "nachfrage_hinweis", gesetzt in AuthForm und GoogleRoleSelection). Aeltere Konten fragt weiter
-- nur die App (AbwanderungUmfrage). Je Konto hoechstens eine Mail, nie an Kinderkonten.

create table public.nachfrage_versand (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stufe text not null check (stufe in ('ohne_kind', 'nicht_gelernt', 'nicht_beantragt', 'aufgehoert')),
  status text not null default 'wird_gesendet' check (status in ('wird_gesendet', 'gesendet', 'fehler')),
  onesignal_id text,
  fehler text,
  created_at timestamptz not null default now()
);

-- Gruende aus den Antworten, ohne Bezug zum Konto (die Antwort selbst liegt im Postfach des Cockpits).
create table public.nachfrage_antworten (
  id uuid primary key default gen_random_uuid(),
  tag date not null default (now() at time zone 'Europe/Berlin')::date,
  grund text not null check (grund in ('kind_will_nicht', 'aufgaben_passen_nicht', 'fehler_in_aufgaben', 'sperre_technik',
    'einrichtung_aufwendig', 'weiss_nicht_weiter', 'zu_teuer', 'keine_zeit', 'andere_loesung', 'datenschutz', 'brauchen_nicht', 'anderes'))
);

do $$
declare t text;
begin
  foreach t in array array['nachfrage_versand', 'nachfrage_antworten'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('create policy nur_admin_lesen on public.%I for select to authenticated using (public.has_role(auth.uid(), ''admin''::public.app_role))', t);
  end loop;
end $$;

-- Wo steht welche Familie? Ohne Testkonten, nur bestaetigte Elternkonten.
--   ohne_kind        kein Kind verbunden
--   nicht_gelernt    Kind verbunden, noch keine Runde
--   nicht_beantragt  gelernt, aber nie Bildschirmzeit beantragt
--   aufgehoert       letzte Runde vor mehr als 14 Tagen
--   aktiv            in den letzten 14 Tagen gelernt und schon einmal beantragt (oder erst seit Kurzem dabei)
create function public.eltern_stufen()
returns table (user_id uuid, registriert_am timestamptz, stufe text, seit timestamptz, plattform text, hinweis boolean)
language sql stable security definer set search_path = ''
as $fn$
  with eltern as (
    select p.id, p.created_at, p.last_platform, u.raw_user_meta_data ->> 'nachfrage_hinweis' is not null as hinweis
      from public.profiles p join auth.users u on u.id = p.id
     where p.role = 'parent' and u.email is not null and u.email_confirmed_at is not null
       and p.id not in (select t.user_id from public.lz_testkonten() t)
  ), stand as (
    select e.*,
      (select min(r.created_at) from public.parent_child_relationships r where r.parent_id = e.id) as verbunden,
      (select max(g.created_at) from public.game_sessions g
         join public.parent_child_relationships r on r.child_id = g.user_id where r.parent_id = e.id) as gelernt,
      exists (select 1 from public.screen_time_requests q
         join public.parent_child_relationships r on r.child_id = q.child_id where r.parent_id = e.id) as beantragt
    from eltern e
  )
  select s.id, s.created_at,
    case when s.verbunden is null then 'ohne_kind'
         when s.gelernt is null then 'nicht_gelernt'
         when s.gelernt < now() - interval '14 days' and s.beantragt then 'aufgehoert'
         when not s.beantragt and s.gelernt < now() - interval '7 days' then 'nicht_beantragt'
         else 'aktiv' end,
    case when s.verbunden is null then s.created_at when s.gelernt is null then s.verbunden else s.gelernt end,
    coalesce(s.last_platform, 'unbekannt'), s.hinweis
  from stand s
$fn$;

-- Wer bekommt heute die eine Nachfrage? Erst nach den Hilfe-Mails (Tag 1 und 8) und nie dicht nach einer anderen Mail.
create function public.nachfrage_auswahl()
returns table (user_id uuid, email text, name text, stufe text, registriert_am timestamptz)
language sql stable security definer set search_path = ''
as $fn$
  select s.user_id, u.email::text, p.name, s.stufe, s.registriert_am
    from public.eltern_stufen() s
    join auth.users u on u.id = s.user_id
    join public.profiles p on p.id = s.user_id
   where s.hinweis and s.stufe <> 'aktiv'
     and s.seit > now() - interval '45 days'
     and s.seit < now() - case s.stufe when 'ohne_kind' then interval '12 days' when 'aufgehoert' then interval '14 days' else interval '7 days' end
     and not exists (select 1 from public.nachfrage_versand v where v.user_id = s.user_id)
     and not exists (select 1 from public.service_mail_versand m where m.user_id = s.user_id and m.created_at > now() - interval '3 days')
   order by s.seit
$fn$;

-- Zahlen fuer den Agenten "Abwanderung": nur Summen, keine Konten.
create function public.agent_abwanderung(p_ab date default date '2026-10-24') returns jsonb
language sql stable security definer set search_path = ''
as $fn$
  with s as (select * from public.eltern_stufen()),
  kinder as (
    select p.id, p.created_at,
      exists (select 1 from public.parent_child_relationships r where r.child_id = p.id) as verbunden,
      exists (select 1 from public.game_sessions g where g.user_id = p.id) as gelernt
    from public.profiles p
    where p.role = 'child' and p.id not in (select t.user_id from public.lz_testkonten() t)
  )
  select jsonb_build_object(
    'ab', p_ab,
    'eltern_nach_stufe', coalesce((select jsonb_object_agg(x.stufe, x.n) from (select stufe, count(*) n from s where registriert_am >= p_ab group by stufe) x), '{}'::jsonb),
    'eltern_nach_stufe_und_geraet', coalesce((select jsonb_agg(to_jsonb(x)) from (select stufe, plattform, count(*) as anzahl from s where registriert_am >= p_ab group by 1, 2 order by 1, 2) x), '[]'::jsonb),
    'eltern_je_woche', coalesce((select jsonb_agg(to_jsonb(x)) from (
        select to_char(date_trunc('week', registriert_am at time zone 'Europe/Berlin'), 'YYYY-MM-DD') as woche, count(*) as neu,
               count(*) filter (where stufe <> 'ohne_kind') as verknuepft,
               count(*) filter (where stufe not in ('ohne_kind', 'nicht_gelernt')) as gelernt,
               count(*) filter (where stufe = 'aktiv') as aktiv
          from s where registriert_am >= p_ab group by 1 order by 1 desc limit 10) x), '[]'::jsonb),
    'kinderkonten', (select jsonb_build_object('neu', count(*), 'ohne_eltern', count(*) filter (where not verbunden),
        'nie_gelernt', count(*) filter (where not gelernt), 'ohne_beides', count(*) filter (where not verbunden and not gelernt))
        from kinder where created_at >= p_ab),
    'umfrage_in_der_app', coalesce((select jsonb_agg(to_jsonb(x)) from (
        select u.anlass, g as grund, count(*) as anzahl from public.abwanderung_umfrage u, unnest(u.gruende) g group by 1, 2 order by 3 desc) x), '[]'::jsonb),
    'nachfragen', (select jsonb_build_object('gesendet', count(*) filter (where status = 'gesendet'), 'fehler', count(*) filter (where status = 'fehler'),
        'mit_hinweis_registriert', (select count(*) from s where hinweis)) from public.nachfrage_versand),
    'antworten', coalesce((select jsonb_object_agg(x.grund, x.n) from (select grund, count(*) n from public.nachfrage_antworten group by grund) x), '{}'::jsonb)
  )
$fn$;

-- Dieselben Zahlen fuer das Cockpit.
create function public.agenten_abwanderung(p_ab date default date '2026-10-24') returns jsonb
language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
  return public.agent_abwanderung(p_ab);
end $fn$;

create function public.agent_nachfrage_antwort(p_grund text) returns boolean
language plpgsql security definer set search_path = ''
as $fn$
begin
  insert into public.nachfrage_antworten (grund) values (p_grund);
  return true;
end $fn$;

revoke execute on function public.eltern_stufen(), public.nachfrage_auswahl(), public.agent_abwanderung(date),
  public.agent_nachfrage_antwort(text) from public, anon, authenticated;
grant execute on function public.eltern_stufen(), public.nachfrage_auswahl(), public.agent_abwanderung(date),
  public.agent_nachfrage_antwort(text) to service_role;
revoke execute on function public.agenten_abwanderung(date) from public, anon;
grant execute on function public.agenten_abwanderung(date) to authenticated;
