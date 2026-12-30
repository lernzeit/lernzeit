-- Sicherheits-Check 29.12.2026, Teil Datenbank.
-- Muster wie am 26.12.2026: Trigger laufen mit den Rechten des Aufrufers. Direkte Schreibzugriffe aus der App
-- haben current_user = anon/authenticated und werden geprueft; Server (service_role) und eigene
-- SECURITY-DEFINER-Funktionen (postgres) nicht.

-- ── Anfragen: nur noch ueber die Funktion screen-time-request ────────────
-- Vorher konnte ein Kind eine eigene Anfrage mit status = 'approved' und 600 Minuten anlegen und ueber
-- claim_approved_time einloesen (nachgewiesen, zurueckgerollt). Keine App-Version schreibt hier direkt.
revoke insert, update, delete on public.screen_time_requests from anon, authenticated;
alter policy "Children can create requests to their parents" on public.screen_time_requests with check (false);
alter policy "Parents can update requests from their children" on public.screen_time_requests using (false) with check (false);

-- ── Verdiente Minuten: anlegen ja, aendern nur der Server ────────────────
revoke update, delete on public.user_earned_minutes from anon, authenticated;
alter policy "Users can update own requested minutes" on public.user_earned_minutes using (false) with check (false);

-- ── Einladungscodes: nur Eltern, sechs Ziffern, hoechstens 8 Tage, 20 offene ─
-- Vorher konnte jedes Konto beliebig viele Codes ohne Ablauf anlegen und damit den Vorrat verstopfen.
revoke update on public.invitation_codes from anon, authenticated;
alter policy "Parents can update own codes" on public.invitation_codes using (false) with check (false);

create or replace function public.einladungscode_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if not public.bin_elternteil() then
    raise exception 'Nur Eltern koennen Einladungscodes anlegen' using errcode = '42501';
  end if;
  if new.code !~ '^[0-9]{6}$' then
    raise exception 'Ungueltiger Einladungscode' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('einladung:' || auth.uid()::text));
  if (select count(*) from public.invitation_codes c
       where c.parent_id = auth.uid() and c.is_used = false and c.expires_at > now()) >= 20 then
    raise exception 'Zu viele offene Einladungscodes' using errcode = '54000';
  end if;
  new.child_id := null; new.is_used := false; new.used_at := null; new.created_at := now();
  new.expires_at := least(new.expires_at, now() + interval '8 days');
  return new;
end;
$$;
create or replace trigger einladungscode_absichern before insert on public.invitation_codes
  for each row execute function public.einladungscode_absichern();

-- ── Kommentare im Ideen-Forum: Verstecken nur durch Admins ───────────────
create or replace function public.kommentar_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.is_hidden := false; new.created_at := now();
    return new;
  end if;
  new.idea_id := old.idea_id; new.user_id := old.user_id; new.created_at := old.created_at;
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    new.is_hidden := old.is_hidden;
  end if;
  return new;
end;
$$;
create or replace trigger kommentar_absichern before insert or update on public.feature_idea_comments
  for each row execute function public.kommentar_absichern();

-- ── Messereignisse: jeder darf sie schreiben, aber nur kleine ────────────
-- Groesstes echtes Ereignis: 130 Zeichen. Vorher ging auch 1 MB, ohne Anmeldung.
create or replace function public.messereignis_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.event_name !~ '^[a-z0-9_]{1,60}$' or length(new.properties::text) > 4000 then
    raise exception 'Ungueltiges Ereignis' using errcode = '22023';
  end if;
  new.created_at := now();
  new.anonymous_id := left(new.anonymous_id, 80);
  new.utm_source := left(new.utm_source, 200);
  new.utm_medium := left(new.utm_medium, 200);
  new.utm_campaign := left(new.utm_campaign, 200);
  new.utm_content := left(new.utm_content, 200);
  new.utm_term := left(new.utm_term, 200);
  new.gclid := left(new.gclid, 200);
  new.referrer := left(new.referrer, 500);
  new.page_path := left(new.page_path, 300);
  new.platform := left(new.platform, 20);
  return new;
end;
$$;
create or replace trigger messereignis_absichern before insert on public.analytics_events
  for each row execute function public.messereignis_absichern();

-- ── Meldungen zu Aufgaben ────────────────────────────────────────────────
-- Sie steuern das naechtliche Aufraeumen und die Regel-Analyse. Hoechstens echt: 426 Zeichen Frage,
-- 1267 Zeichen Einzelheiten, 53 am Tag.
create or replace function public.meldung_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if length(new.question_content) > 2000 or length(new.feedback_details) > 6000
     or length(new.category) > 40 or length(new.question_type) > 40 then
    raise exception 'Meldung zu lang' using errcode = '22023';
  end if;
  new.created_at := now(); new.analyzed_at := null;
  if (select count(*) from public.question_feedback f
       where f.user_id = new.user_id and f.created_at > now() - interval '24 hours') >= 200 then
    return null;
  end if;
  return new;
end;
$$;
create or replace trigger meldung_absichern before insert on public.question_feedback
  for each row execute function public.meldung_absichern();

-- ── Rolle: fest, sobald ein Elternteil verbunden ist ─────────────────────
-- Konten aus Google/Apple behalten role_locked = false, wenn sie "Kind" waehlen, und konnten spaeter
-- zu "Elternteil" wechseln.
create or replace function public.enforce_profile_role()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_is_admin boolean := false;
  v_is_service boolean := false;
begin
  v_is_service := (auth.role() = 'service_role');
  if auth.uid() is not null then
    v_is_admin := public.has_role(auth.uid(), 'admin'::app_role);
  end if;
  if v_is_service or v_is_admin then
    return new;
  end if;
  if new.role = 'admin' and (tg_op = 'INSERT' or new.role is distinct from old.role) then
    raise exception 'Cannot self-assign admin role';
  end if;
  if tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      if coalesce(old.role_locked, true) = false and new.role in ('parent', 'child')
         and not exists (select 1 from public.parent_child_relationships r where r.child_id = old.id) then
        new.role_locked := true;
      else
        new.role := old.role;
      end if;
    end if;
    if coalesce(old.role_locked, false) = true and new.role_locked = false then
      new.role_locked := true;
    end if;
    if new.is_founding_family is distinct from old.is_founding_family then
      new.is_founding_family := old.is_founding_family;
    end if;
    if new.founding_family_at is distinct from old.founding_family_at then
      new.founding_family_at := old.founding_family_at;
    end if;
  end if;
  if tg_op = 'INSERT' then
    if new.role not in ('parent', 'child') then
      raise exception 'Invalid role on profile insert';
    end if;
    if new.is_founding_family = true then
      new.is_founding_family := false;
      new.founding_family_at := null;
    end if;
  end if;
  return new;
end;
$$;

-- ── KI-Nutzung je Konto und Tag ──────────────────────────────────────────
-- Bisher hatte nur das Vorlesen eine Tagesgrenze; Fragen, Erklaerungen, Tutor, Antwortpruefung und Lernplaene
-- konnte ein einzelnes Konto unbegrenzt abrufen (Kosten). Die Grenzen stehen in den Funktionen.
create table if not exists public.ki_nutzung_tag (
  user_id uuid not null references auth.users(id) on delete cascade,
  tag date not null default current_date,
  art text not null,
  anzahl integer not null default 0,
  primary key (user_id, tag, art)
);
alter table public.ki_nutzung_tag enable row level security;
revoke all on public.ki_nutzung_tag from public, anon, authenticated;
grant select, insert, update, delete on public.ki_nutzung_tag to service_role;

create or replace function public.ki_nutzung_zaehlen(p_user uuid, p_art text, p_menge integer default 1)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  n integer;
begin
  insert into ki_nutzung_tag (user_id, tag, art, anzahl)
  values (p_user, current_date, left(p_art, 30), greatest(p_menge, 0))
  on conflict (user_id, tag, art) do update set anzahl = ki_nutzung_tag.anzahl + excluded.anzahl
  returning anzahl into n;
  -- eigene Zaehler nur einen Monat aufheben
  if n = greatest(p_menge, 0) then
    delete from ki_nutzung_tag where user_id = p_user and tag < current_date - 31;
  end if;
  return n;
end;
$$;
revoke execute on function public.ki_nutzung_zaehlen(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.ki_nutzung_zaehlen(uuid, text, integer) to service_role;

-- ── "Handysperre ist aus": Warnung nur weglassen, wenn die Eltern es erlaubt haben ──
-- Vorher reichte schon die Bitte des Kindes, um die Warnung zu unterdruecken.
create or replace function public.notify_handysperre_aus()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  service_key text;
begin
  if not (coalesce(old.screen_time_managed, false) and not coalesce(new.screen_time_managed, false)) then
    return new;
  end if;
  if exists (select 1 from geraet_freigaben g
             where g.child_id = new.child_id and g.zweck = 'aufheben' and g.status = 'erlaubt'
               and g.created_at > now() - interval '1 hour')
     or exists (select 1 from notfall_entsperrungen n
             where n.child_id = new.child_id and n.zweck = 'aufheben'
               and n.created_at > now() - interval '1 hour') then
    return new;
  end if;

  select decrypted_secret into service_key
  from vault.decrypted_secrets where name = 'service_role_key' limit 1;
  if service_key is null or service_key = '' then
    raise log 'notify_handysperre_aus: service_role_key fehlt im Vault';
    return new;
  end if;
  perform net.http_post(
    url := 'https://fsmgynpdfxkaiiuguqyr.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'Authorization', 'Bearer ' || service_key),
    body := jsonb_build_object('event', 'handysperre_aus', 'child_id', new.child_id)
  );
  return new;
exception when others then
  raise log 'notify_handysperre_aus failed: %', sqlerrm;
  return new;
end;
$$;

-- ── Geschenkte Monate gelten auch nach abgelaufener Testphase ────────────
-- check-subscription liest status und trial_end. Bisher blieb der Status 'canceled' stehen: Der Monat stand
-- im Protokoll, Premium blieb zu. Bei laufendem App-Store-Abo wurde trial_end nicht verlaengert.
create or replace function public.apply_premium_grant(
  p_user_id uuid, p_months integer, p_reason text, p_source_ref uuid default null::uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_ende timestamptz;
begin
  if p_months <= 0 then
    raise exception 'months must be > 0';
  end if;
  insert into public.premium_grants (user_id, months, reason, source_ref)
  values (p_user_id, p_months, p_reason, p_source_ref);

  select greatest(s.current_period_end, s.trial_end) into v_ende
    from public.subscriptions s where s.user_id = p_user_id;
  v_ende := greatest(coalesce(v_ende, now()), now()) + make_interval(months => p_months);

  insert into public.subscriptions as s (user_id, plan, status, current_period_start, current_period_end, trial_end)
  values (p_user_id, 'premium', 'trialing', now(), v_ende, v_ende)
  on conflict (user_id) do update
    set plan = 'premium',
        status = case when s.status = 'active' then 'active' else 'trialing' end,
        current_period_end = v_ende,
        trial_end = v_ende,
        cancel_at = case when s.cancel_at is null then null else v_ende end;
end;
$$;

-- ── Anmeldung mit Benutzernamen ──────────────────────────────────────────
-- Ohne Anmeldung aufrufbar: nie die echte E-Mail-Adresse eines Kontos herausgeben, nur die interne.
create or replace function public.get_email_by_username(p_username text)
returns text language sql stable security definer set search_path to '' as $$
  select u.email
    from auth.users u
    join public.profiles p on p.id = u.id
   where lower(p.username) = lower(p_username) and u.email like '%@lernzeit.internal'
   limit 1;
$$;
create unique index if not exists profiles_username_klein_key on public.profiles (lower(username));

-- ── Rollenabfrage nur fuer das eigene Konto (ausser Server) ──────────────
create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path to '' as $$
  select (_user_id = auth.uid() or coalesce(auth.role(), '') not in ('anon', 'authenticated'))
     and exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

-- ── Rechte aufraeumen ────────────────────────────────────────────────────
revoke execute on function public.is_premium(uuid) from public, anon, authenticated;
grant execute on function public.is_premium(uuid) to service_role;

revoke execute on function
  public.forget_ad_attribution(), public.get_children_platforms(), public.set_own_platform(text),
  public.set_child_platform(uuid, text), public.get_ai_latency_summary(integer),
  public.get_ai_model_metrics_summary(timestamptz, text)
  from public, anon;
grant execute on function
  public.forget_ad_attribution(), public.get_children_platforms(), public.set_own_platform(text),
  public.set_child_platform(uuid, text), public.get_ai_latency_summary(integer),
  public.get_ai_model_metrics_summary(timestamptz, text)
  to authenticated, service_role;

do $$
declare
  r record;
begin
  -- Trigger-Funktionen ruft nur die Datenbank selbst auf (das Recht wird beim Anlegen des Triggers geprueft)
  for r in select p.oid::regprocedure::text f from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.f);
  end loop;
  -- Tabellen, die nur der Server liest und schreibt
  for r in select c.oid::regclass::text t from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
              and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                                 and p.roles && array['public', 'anon', 'authenticated']::name[]) loop
    execute format('revoke all on %s from public, anon, authenticated', r.t);
  end loop;
end;
$$;
revoke all on all sequences in schema public from anon, authenticated;

-- Ohne Anmeldung wird nur gemessen, sonst nichts geschrieben. TRUNCATE umgeht RLS, braucht niemand.
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
grant insert on public.analytics_events to anon;

-- Neue Funktionen sind kuenftig nicht mehr automatisch ohne Anmeldung aufrufbar
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon;

alter function public.update_updated_at_column() set search_path to 'public';
alter function public.update_subscriptions_updated_at() set search_path to 'public';
