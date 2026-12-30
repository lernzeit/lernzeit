-- Sicherheits-Check, zweiter Teil (30.12.2026): Konto löschen, Datenexport, zwei Elternteile, Handysperre melden.

set lock_timeout = '5s';

-- Diese Tabelle gab es live, aber in keiner Migration.
create table if not exists public.feature_idea_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  idea_id uuid not null references public.feature_ideas(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.feature_idea_notifications enable row level security;

-- ── Konto löschen: alle Zeilen einer Person hängen am Konto ───────────────
-- Vorher löschte die Funktion delete-account eine feste Liste von Tabellen; neue Tabellen fehlten darin, 99 Zeilen
-- gelöschter Konten blieben liegen (sie bleiben, daher NOT VALID). Jetzt räumt die Datenbank selbst auf.
-- Neue Tabellen mit Bezug zu einer Person: immer FOREIGN KEY … ON DELETE CASCADE.
-- Ohne Fremdschlüssel bleiben mit Absicht revenuecat_events und vertragserklaerungen (Aufbewahrungspflicht).
alter table public.child_settings
  add constraint child_settings_child_id_fkey foreign key (child_id) references auth.users(id) on delete cascade not valid,
  add constraint child_settings_parent_id_fkey foreign key (parent_id) references auth.users(id) on delete cascade not valid;
alter table public.child_subject_visibility
  add constraint child_subject_visibility_child_id_fkey foreign key (child_id) references auth.users(id) on delete cascade not valid,
  add constraint child_subject_visibility_parent_id_fkey foreign key (parent_id) references auth.users(id) on delete cascade not valid;
alter table public.learning_plans
  add constraint learning_plans_child_id_fkey foreign key (child_id) references auth.users(id) on delete cascade not valid,
  add constraint learning_plans_parent_id_fkey foreign key (parent_id) references auth.users(id) on delete cascade not valid;
alter table public.screen_time_requests
  add constraint screen_time_requests_child_id_fkey foreign key (child_id) references auth.users(id) on delete cascade not valid,
  add constraint screen_time_requests_parent_id_fkey foreign key (parent_id) references auth.users(id) on delete cascade not valid;
alter table public.referrals
  add constraint referrals_referrer_id_fkey foreign key (referrer_id) references auth.users(id) on delete cascade not valid,
  add constraint referrals_referee_id_fkey foreign key (referee_id) references auth.users(id) on delete cascade not valid;
alter table public.code_versuche
  add constraint code_versuche_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.daily_challenges
  add constraint daily_challenges_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.daily_request_summary
  add constraint daily_request_summary_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.feature_ideas
  add constraint feature_ideas_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.feature_idea_comments
  add constraint feature_idea_comments_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.feature_idea_notifications
  add constraint feature_idea_notifications_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.feature_idea_votes
  add constraint feature_idea_votes_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.learning_sessions
  add constraint learning_sessions_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.parent_feedback
  add constraint parent_feedback_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.parent_link_reminders
  add constraint parent_link_reminders_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.premium_grants
  add constraint premium_grants_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.question_feedback
  add constraint question_feedback_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.referral_codes
  add constraint referral_codes_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.referral_milestones
  add constraint referral_milestones_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.review_queue
  add constraint review_queue_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.user_achievements
  add constraint user_achievements_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.user_difficulty_profiles
  add constraint user_difficulty_profiles_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.user_earned_minutes
  add constraint user_earned_minutes_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;

-- ── Datenexport: alle Tabellen mit Bezug zur Person ───────────────────────
-- Vorher eine feste Liste von 17 Tabellen; Hefte, Reise, Handyzeit, Lernpläne, Käufe u. a. fehlten.
-- Ausgenommen sind Geheimnisse der Handysperre: Der Export eines Kindes gäbe sonst den Elterncode heraus.
create or replace function public.nutzerdaten_export(p_nutzer uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  r record;
  v_zeilen jsonb;
  v_daten jsonb;
begin
  select jsonb_build_object('profiles', coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb))
    into v_daten from public.profiles p where p.id = p_nutzer;
  for r in
    select c.relname as tabelle, string_agg(format('t.%I = $1', a.attname), ' or ' order by a.attnum) as bedingung
      from pg_catalog.pg_class c
      join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
       and a.atttypid = 'uuid'::regtype
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
       and a.attname in ('user_id', 'child_id', 'parent_id', 'nutzer_id', 'melder_id', 'referrer_id', 'referee_id',
                         'gegeben_von', 'beantwortet_von')
       and c.relname not in ('notfall_schluessel', 'sperre_anfrage_schluessel', 'mitteilung_schluessel')
     group by c.relname order by c.relname
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t where %s',
                   r.tabelle, r.bedingung) into v_zeilen using p_nutzer;
    v_daten := v_daten || jsonb_build_object(r.tabelle, v_zeilen);
  end loop;
  return v_daten;
end;
$$;
revoke execute on function public.nutzerdaten_export(uuid) from public, anon, authenticated;
grant execute on function public.nutzerdaten_export(uuid) to service_role;

-- ── Regeln: eine Zeile je Kind, für alle Elternteile dieselbe ─────────────
-- Vorher legte ein zweites Elternteil eine eigene Zeile an. App und Server lesen genau eine Zeile je Kind; mit zweien
-- galt überall der Standard (30/60 Minuten), und die gesetzten Regeln waren wirkungslos.
create unique index if not exists child_settings_ein_kind on public.child_settings (child_id);
create unique index if not exists child_subject_visibility_kind_fach on public.child_subject_visibility (child_id, subject);
alter policy "Parents can view their child settings" on public.child_settings using (public.ist_mein_kind(child_id));
alter policy "Parents can update child settings" on public.child_settings
  using (public.ist_mein_kind(child_id)) with check (public.ist_mein_kind(child_id));
alter policy "Parents can view their child subject visibility" on public.child_subject_visibility
  using (public.ist_mein_kind(child_id));
alter policy "Parents can update child subject visibility" on public.child_subject_visibility
  using (public.ist_mein_kind(child_id)) with check (public.ist_mein_kind(child_id));

create or replace function public.kind_einstellungen_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
declare
  v_vorgabe constant jsonb := '{"weekday_max_minutes":30,"weekend_max_minutes":60,"screen_time_base_minutes":30,
    "freiminuten_wochenende":null,"math_seconds_per_task":30,"german_seconds_per_task":30,"english_seconds_per_task":30,
    "geography_seconds_per_task":30,"history_seconds_per_task":30,"physics_seconds_per_task":30,
    "biology_seconds_per_task":30,"chemistry_seconds_per_task":30,"latin_seconds_per_task":30,
    "science_seconds_per_task":30,"french_seconds_per_task":30}'::jsonb;
  v_neu jsonb;
  v_alt jsonb;
  v_spalte text;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.parent_id := old.parent_id;
    new.child_id := old.child_id;
  end if;
  if public.ich_habe_premium() then
    return new;
  end if;
  v_neu := to_jsonb(new);
  v_alt := case when tg_op = 'UPDATE' then to_jsonb(old) else v_vorgabe end;
  for v_spalte in select jsonb_object_keys(v_vorgabe) loop
    if v_neu -> v_spalte is distinct from v_alt -> v_spalte then
      raise exception 'Premium erforderlich' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

-- Löst sich ein Elternteil vom Kind (oder löscht das Konto), gehören Regeln, Fächer und Lernpläne dem verbliebenen.
create or replace function public.regeln_uebergeben()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_neu uuid;
begin
  select r.parent_id into v_neu from public.parent_child_relationships r
   where r.child_id = old.child_id and r.parent_id <> old.parent_id
   order by r.created_at, r.id limit 1;
  if v_neu is not null then
    update public.child_settings set parent_id = v_neu where child_id = old.child_id and parent_id = old.parent_id;
    update public.child_subject_visibility set parent_id = v_neu where child_id = old.child_id and parent_id = old.parent_id;
    update public.learning_plans set parent_id = v_neu where child_id = old.child_id and parent_id = old.parent_id;
  end if;
  return old;
end;
$$;
revoke execute on function public.regeln_uebergeben() from public, anon, authenticated;
create or replace trigger parent_child_relationships_uebergeben
  after delete on public.parent_child_relationships for each row execute function public.regeln_uebergeben();

-- ── Handysperre melden: auch wenn noch nie eine Regel geändert wurde ──────
-- 13 von 30 verknüpften Kindern haben keine Zeile in child_settings (Regeln ändern ist Premium). Die Meldung „Sperre
-- läuft“ änderte dort null Zeilen: Die Eltern sahen die eingerichtete Sperre nie.
create or replace function public.sperre_stand_setzen(p_kind uuid, p_an boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  update public.child_settings set screen_time_managed = p_an, updated_at = now() where child_id = p_kind;
  if not found and p_an then
    insert into public.child_settings (parent_id, child_id)
    select r.parent_id, r.child_id from public.parent_child_relationships r
     where r.child_id = p_kind order by r.created_at, r.id limit 1
    on conflict (child_id) do nothing;
    update public.child_settings set screen_time_managed = true, updated_at = now() where child_id = p_kind;
  end if;
end;
$$;
revoke execute on function public.sperre_stand_setzen(uuid, boolean) from public, anon, authenticated;

create or replace function public.set_screen_time_managed(ist_verwaltet boolean)
returns void language sql security definer set search_path to 'public' as $$
  select public.sperre_stand_setzen(auth.uid(), ist_verwaltet) where auth.uid() is not null;
$$;

create or replace function public.handysperre_stand_melden(ist_verwaltet boolean, p_grund jsonb default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_vorher boolean;
  v_grund jsonb;
begin
  if auth.uid() is null then
    raise exception 'nicht angemeldet';
  end if;
  select screen_time_managed into v_vorher from child_settings where child_id = auth.uid();
  perform public.sperre_stand_setzen(auth.uid(), ist_verwaltet);
  if coalesce(v_vorher, false) and not ist_verwaltet and p_grund is not null then
    select jsonb_object_agg(key, value) into v_grund
      from jsonb_each(p_grund)
     where key in ('authorization', 'trialUntil', 'budgetEingestellt', 'shieldedCount', 'zaehltNutzung',
                   'shieldAll', 'appStand', 'ort');
    update handysperre_wechsel set grund = v_grund
     where id = (select id from handysperre_wechsel
                  where child_id = auth.uid() and not an and zeit > now() - interval '1 minute'
                  order by zeit desc limit 1);
  end if;
end;
$$;

-- ── Bildschirmzeit-Anfrage: eine Zeile, alle Elternteile sehen und beantworten sie ─
-- Vorher schickte die App je Elternteil eine eigene Anfrage. Genehmigten beide, gab es die Minuten doppelt; genehmigte
-- eines, blieb die andere Zeile für immer offen und blockierte Minuten (7 von 8 Paaren).
alter policy "Parents can view requests from their children" on public.screen_time_requests
  using (public.ist_mein_kind(child_id));

create or replace function public.anfrage_anlegen(
  p_kind uuid, p_eltern uuid, p_minuten integer, p_verdient integer, p_nachricht text, p_tag_ab timestamptz)
returns setof public.screen_time_requests language plpgsql security definer set search_path to 'public' as $$
declare
  v public.screen_time_requests;
  v_minuten integer;
begin
  -- Nacheinander je Kind: Gleichzeitige Anfragen könnten sonst mehr Minuten belegen, als verdient sind.
  perform pg_advisory_xact_lock(hashtext('anfrage:' || p_kind::text));
  select * into v from public.screen_time_requests s
   where s.child_id = p_kind and s.parent_id <> p_eltern and s.status = 'pending'
     and coalesce(s.request_message, '') = coalesce(p_nachricht, '')
     and s.created_at > now() - interval '15 seconds'
   order by s.created_at limit 1;
  if found then
    return next v;
    return;
  end if;
  select least(p_minuten, p_verdient - coalesce(sum(s.requested_minutes), 0)) into v_minuten
    from public.screen_time_requests s
   where s.child_id = p_kind and s.status in ('pending', 'approved') and s.created_at >= p_tag_ab;
  if v_minuten < 1 then
    return;
  end if;
  insert into public.screen_time_requests (child_id, parent_id, requested_minutes, earned_minutes, request_message)
  values (p_kind, p_eltern, v_minuten, p_verdient, p_nachricht)
  returning * into v;
  return next v;
end;
$$;
revoke execute on function public.anfrage_anlegen(uuid, uuid, integer, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.anfrage_anlegen(uuid, uuid, integer, integer, text, timestamptz) to service_role;

-- ── Weiteres Elternteil: die bisherigen erfahren es und können es trennen ─
-- Ein Kind konnte sich mit einer zweiten E-Mail-Adresse selbst als „Elternteil“ verknüpfen und seine Anfragen
-- genehmigen, ohne dass jemand davon erfuhr.
create or replace function public.notify_elternteil_neu()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  service_key text;
begin
  if not exists (select 1 from public.parent_child_relationships r
                  where r.child_id = new.child_id and r.parent_id <> new.parent_id) then
    return new;
  end if;
  select decrypted_secret into service_key
    from vault.decrypted_secrets where name = 'service_role_key' limit 1;
  if service_key is null or service_key = '' then
    raise log 'notify_elternteil_neu: service_role_key fehlt im Vault';
    return new;
  end if;
  perform net.http_post(
    url := 'https://fsmgynpdfxkaiiuguqyr.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || service_key),
    body := jsonb_build_object('event', 'elternteil_neu', 'child_id', new.child_id, 'parent_id', new.parent_id)
  );
  return new;
exception when others then
  raise log 'notify_elternteil_neu failed: %', sqlerrm;
  return new;
end;
$$;
revoke execute on function public.notify_elternteil_neu() from public, anon, authenticated;
create or replace trigger parent_child_relationships_elternteil_neu
  after insert on public.parent_child_relationships for each row execute function public.notify_elternteil_neu();

create or replace function public.eltern_des_kindes(p_kind uuid)
returns table (id uuid, name text, ich boolean, seit timestamptz, trennbar boolean)
language sql stable security definer set search_path to 'public' as $$
  select r.parent_id, coalesce(nullif(trim(p.name), ''), 'Ohne Namen'), r.parent_id = auth.uid(), r.created_at,
         coalesce(r.parent_id <> auth.uid() and r.created_at > mein.created_at, false)
    from public.parent_child_relationships mein
    join public.parent_child_relationships r on r.child_id = mein.child_id
    left join public.profiles p on p.id = r.parent_id
   where mein.child_id = p_kind and mein.parent_id = auth.uid() and public.ist_mein_kind(p_kind)
   order by r.created_at, r.id;
$$;
revoke execute on function public.eltern_des_kindes(uuid) from public, anon;
grant execute on function public.eltern_des_kindes(uuid) to authenticated;

-- Nur wer länger verknüpft ist, kann das später dazugekommene Elternteil trennen – nie umgekehrt.
create or replace function public.elternteil_trennen(p_kind uuid, p_elternteil uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from public.eltern_des_kindes(p_kind) e where e.id = p_elternteil and e.trennbar) then
    raise exception 'Nicht erlaubt' using errcode = '42501';
  end if;
  delete from public.parent_child_relationships r where r.child_id = p_kind and r.parent_id = p_elternteil;
  return found;
end;
$$;
revoke execute on function public.elternteil_trennen(uuid, uuid) from public, anon;
grant execute on function public.elternteil_trennen(uuid, uuid) to authenticated;

-- ── Premium in der Datenbank wie in _shared/premium-stand.ts ──────────────
-- Store-Abos galten hier nach dem Ablauf weiter, bis die Meldung von RevenueCat kam.
create or replace function public.ich_habe_premium()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.subscriptions s
     where s.user_id = auth.uid() and s.plan = 'premium' and s.status <> 'canceled'
       and ((s.status = 'active' and s.quelle is distinct from 'revenuecat')
            or greatest(s.trial_end, s.current_period_end)
               + case when s.quelle = 'revenuecat' and s.cancel_at is null then interval '3 days' else interval '0' end
               > now()));
$$;

-- ── Ohne Anmeldung sichtbar ───────────────────────────────────────────────
-- Demo-Fragen: nur geprüfte (durchgefallene heißen 'failed', nicht 'rejected').
create or replace function public.get_demo_questions(p_grade integer, p_subject text, p_limit integer default 5)
returns table (question_text text, question_type text, correct_answer jsonb, options jsonb, hint text, difficulty text,
               grade integer, subject text)
language sql stable security definer set search_path to 'public' as $$
  select q.question_text, q.question_type, q.correct_answer, q.options, q.hint, q.difficulty, q.grade, q.subject
    from public.ai_question_cache q
   where q.grade = p_grade and q.subject = p_subject and q.is_active = true and q.quality_status = 'ok'
     and q.question_type in ('FREETEXT', 'MULTIPLE_CHOICE')
   order by random()
   limit least(greatest(coalesce(p_limit, 5), 1), 10);
$$;

-- Zahl der Kinderprofile nur noch für Admins und Server.
create or replace function public.claim_facts()
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_catalog' as $$
declare
  v_trial_tage       integer;
  v_code_tage        integer;
  v_quelle           text;
begin
  select pg_get_functiondef(p.oid) into v_quelle
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'handle_new_user'
   limit 1;
  v_trial_tage := nullif(substring(v_quelle from $re$interval\s*'(\d+)\s*days'$re$), '')::integer;

  select nullif(substring(pg_get_expr(d.adbin, d.adrelid) from $re$'(\d+)\s*days'$re$), '')::integer
    into v_code_tage
    from pg_attribute a
    join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
   where a.attrelid = 'public.invitation_codes'::regclass
     and a.attname  = 'expires_at';

  return jsonb_build_object(
    'trial_tage',        v_trial_tage,
    'einladungscode_tage', v_code_tage,
    'sekunden_je_aufgabe', (
      select coalesce(min(substring(pg_get_expr(d.adbin, d.adrelid) from '\d+')::integer), -1)
        from pg_attribute a
        join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
       where a.attrelid = 'public.child_settings'::regclass
         and a.attname like '%\_seconds\_per\_task'
    ),
    'sekunden_je_aufgabe_uneinheitlich', (
      select count(distinct substring(pg_get_expr(d.adbin, d.adrelid) from '\d+')) > 1
        from pg_attribute a
        join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
       where a.attrelid = 'public.child_settings'::regclass
         and a.attname like '%\_seconds\_per\_task'
    ),
    'minuten_werktags', public.spalten_vorgabe('child_settings', 'weekday_max_minutes'),
    'minuten_wochenende', public.spalten_vorgabe('child_settings', 'weekend_max_minutes'),
    'grundzeit_minuten', public.spalten_vorgabe('child_settings', 'screen_time_base_minutes'),
    'bildschirmzeit_verwaltet', public.spalten_vorgabe('child_settings', 'screen_time_managed'),
    'bildschirmzeit_auto_freigabe', public.spalten_vorgabe('child_settings', 'screen_time_auto_release'),
    'kinderprofile_gesamt', case when auth.role() = 'service_role' or public.has_role(auth.uid(), 'admin')
      then (select count(*) from public.profiles where role = 'child') end,
    'geprueft_am', now()
  );
end;
$$;

-- ── Registrierung: Rolle und Klasse nur aus dem erlaubten Bereich ─────────
-- Eine Klasse außerhalb 1–10 oder ohne Zahl ließ das Anlegen des Profils scheitern: Konto ohne Profil.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_tester_code text;
  v_is_founding boolean := false;
  v_referral_code text;
  v_referrer_id uuid;
  v_meta_role text := NEW.raw_user_meta_data->>'role';
  v_role_locked boolean := coalesce(NEW.raw_user_meta_data->>'role', '') in ('parent', 'child');
  v_rolle text;
begin
  v_rolle := case when v_role_locked then v_meta_role else 'child' end;
  v_tester_code := upper(coalesce(NEW.raw_user_meta_data->>'tester_code', ''));

  if v_tester_code <> '' then
    if exists (
      select 1 from public.tester_codes
      where code = v_tester_code and is_active = true and uses < max_uses
    ) then
      v_is_founding := true;
      update public.tester_codes set uses = uses + 1 where code = v_tester_code;
    end if;
  end if;

  insert into public.profiles (id, name, role, grade, username, is_founding_family, founding_family_at, role_locked)
  values (
    NEW.id,
    coalesce(NEW.raw_user_meta_data->>'name', ''),
    v_rolle,
    case when v_rolle = 'child'
      then least(greatest(coalesce(substring(NEW.raw_user_meta_data->>'grade' from '^[0-9]{1,2}$')::integer, 1), 1), 10)
      else null end,
    NEW.raw_user_meta_data->>'username',
    v_is_founding,
    case when v_is_founding then now() else null end,
    v_role_locked
  );

  v_referral_code := upper(coalesce(NEW.raw_user_meta_data->>'referral_code', ''));
  if v_referral_code <> '' and v_rolle = 'parent' then
    select user_id into v_referrer_id from public.referral_codes where code = v_referral_code;

    if v_referrer_id is not null and v_referrer_id <> NEW.id then
      begin
        insert into public.referrals(referrer_id, referee_id, status)
          values (v_referrer_id, NEW.id, 'invited');
        update public.subscriptions
          set trial_end = coalesce(trial_end, now()) + interval '30 days',
              current_period_end = coalesce(current_period_end, now()) + interval '30 days'
          where user_id = NEW.id;
      exception when unique_violation then
        null;
      end;
    end if;
  end if;

  return NEW;
exception when others then
  raise log 'Error in handle_new_user for %: %', NEW.id, sqlerrm;
  return NEW;
end;
$$;

reset lock_timeout;
