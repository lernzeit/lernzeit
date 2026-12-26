-- Sicherheitsbefunde vom 26.12.2026.
-- Muster: Trigger laufen mit den Rechten des Aufrufers (SECURITY INVOKER). Direkte Schreibzugriffe aus der App
-- haben current_user = anon/authenticated und werden geprueft; Server (service_role) und eigene
-- SECURITY-DEFINER-Funktionen (postgres) nicht.

-- ── Hilfen ───────────────────────────────────────────────────────────────
create or replace function public.ist_mein_kind(p_kind uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.parent_child_relationships r
      join public.profiles p on p.id = r.parent_id
     where r.parent_id = auth.uid() and r.child_id = p_kind
       and r.parent_id <> r.child_id and p.role = 'parent');
$$;

create or replace function public.bin_elternteil()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'parent');
$$;

create or replace function public.ich_habe_premium()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.subscriptions s
     where s.user_id = auth.uid() and s.plan = 'premium'
       and (s.status = 'active'
            or (s.status = 'trialing' and greatest(s.trial_end, s.current_period_end) > now())));
$$;

-- Namen der eigenen Eltern fuer das Kind, ohne deren private Einstellungen
create or replace function public.eltern_namen()
returns table(id uuid, name text, role text) language sql stable security definer set search_path to 'public' as $$
  select p.id, p.name, p.role from public.profiles p
    join public.parent_child_relationships r on r.parent_id = p.id
   where r.child_id = auth.uid();
$$;

revoke execute on function public.ist_mein_kind(uuid), public.bin_elternteil(), public.ich_habe_premium(),
  public.eltern_namen() from public, anon;
grant execute on function public.ist_mein_kind(uuid), public.bin_elternteil(), public.ich_habe_premium(),
  public.eltern_namen() to authenticated, service_role;

-- ── Eltern nur, solange die Verknuepfung besteht ─────────────────────────
alter policy "Parents can view their child settings" on public.child_settings to authenticated
  using (auth.uid() = parent_id and public.ist_mein_kind(child_id));
alter policy "Parents can create child settings" on public.child_settings to authenticated
  with check (auth.uid() = parent_id and public.ist_mein_kind(child_id));
alter policy "Parents can update child settings" on public.child_settings to authenticated
  using (auth.uid() = parent_id and public.ist_mein_kind(child_id))
  with check (auth.uid() = parent_id and public.ist_mein_kind(child_id));

alter policy "Parents can view their child subject visibility" on public.child_subject_visibility to authenticated
  using (auth.uid() = parent_id and public.ist_mein_kind(child_id));
alter policy "Parents can create child subject visibility" on public.child_subject_visibility to authenticated
  with check (auth.uid() = parent_id and public.ist_mein_kind(child_id));
alter policy "Parents can update child subject visibility" on public.child_subject_visibility to authenticated
  using (auth.uid() = parent_id and public.ist_mein_kind(child_id))
  with check (auth.uid() = parent_id and public.ist_mein_kind(child_id));

alter policy "Parents can view own learning plans" on public.learning_plans to authenticated
  using (auth.uid() = parent_id and public.ist_mein_kind(child_id));
alter policy "Parents can insert own learning plans" on public.learning_plans to authenticated
  with check (auth.uid() = parent_id and public.ist_mein_kind(child_id));
alter policy "Parents can update own learning plans" on public.learning_plans to authenticated
  using (auth.uid() = parent_id and public.ist_mein_kind(child_id))
  with check (auth.uid() = parent_id and public.ist_mein_kind(child_id));
-- Lernplaene legt nur der Server an (generate-learning-plan, lernplan_starten)
revoke insert, update on public.learning_plans from anon, authenticated;

-- ── Premium-Grenzen auf dem Server ───────────────────────────────────────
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
  if current_user not in ('anon', 'authenticated') or public.ich_habe_premium() then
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
create or replace trigger kind_einstellungen_absichern before insert or update on public.child_settings
  for each row execute function public.kind_einstellungen_absichern();

-- ── Lernrunden ───────────────────────────────────────────────────────────
-- learning_sessions: seit 08/2025 nur noch Altdaten, niemand schreibt mehr hinein
alter policy "Users can insert own learning sessions" on public.learning_sessions with check (false);
revoke insert, update, delete on public.learning_sessions from anon, authenticated;

create or replace function public.meine_sekunden_je_aufgabe(p_fach text)
returns integer language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_fach text := case lower(coalesce(p_fach, ''))
    when 'mathematik' then 'math' when 'deutsch' then 'german' when 'englisch' then 'english'
    when 'geographie' then 'geography' when 'geschichte' then 'history' when 'physik' then 'physics'
    when 'biologie' then 'biology' when 'chemie' then 'chemistry' else lower(coalesce(p_fach, '')) end;
  v_anzahl integer;
  v_wert integer;
begin
  select count(*), max((to_jsonb(s) ->> (v_fach || '_seconds_per_task'))::integer)
    into v_anzahl, v_wert
    from public.child_settings s where s.child_id = auth.uid();
  -- keine oder mehrere Zeilen: die App nimmt den Standard
  return case when v_anzahl = 1 then coalesce(v_wert, 30) else greatest(coalesce(v_wert, 30), 30) end;
end;
$$;
revoke execute on function public.meine_sekunden_je_aufgabe(text) from public, anon;
grant execute on function public.meine_sekunden_je_aufgabe(text) to authenticated, service_role;

-- Datum vom Server, Zeit aus richtigen Aufgaben x Einstellung, Mindestabstand (echte Runden: nie unter 10 s,
-- hoechstens 42 am Tag). Ob die Antworten stimmen, prueft weiter das Geraet.
create or replace function public.runde_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
declare
  v_letzte timestamptz;
  v_heute integer;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('runde:' || new.user_id::text));

  new.created_at := now();
  new.session_date := now();
  new.total_questions := least(greatest(coalesce(new.total_questions, 5), 1), 5);
  new.correct_answers := least(greatest(coalesce(new.correct_answers, 0), 0), new.total_questions);
  new.score := round(new.correct_answers * 100.0 / new.total_questions);

  select max(created_at), count(*) filter (where created_at > now() - interval '24 hours')
    into v_letzte, v_heute
    from public.game_sessions where user_id = new.user_id;
  if v_letzte > now() - make_interval(secs => new.total_questions * 1.5) then
    raise exception 'Runde zu schnell nach der letzten';
  end if;
  if v_heute >= 100 then
    raise exception 'Zu viele Runden an einem Tag';
  end if;

  if new.learning_plan_id is not null and not exists (
    select 1 from public.learning_plans l
      join public.parent_child_relationships r on r.parent_id = l.parent_id and r.child_id = l.child_id
     where l.id = new.learning_plan_id and l.child_id = new.user_id and l.parent_id <> l.child_id) then
    new.learning_plan_id := null;
  end if;

  new.time_earned := case when new.question_source = 'streak-recovery' then 0
    else least(greatest(coalesce(new.time_earned, 0), 0),
               new.correct_answers * public.meine_sekunden_je_aufgabe(new.category)) end;
  return new;
end;
$$;
create or replace trigger runde_absichern before insert on public.game_sessions
  for each row execute function public.runde_absichern();

-- ── Lerntage aus den gespeicherten Runden ────────────────────────────────
-- Kette mit hoechstens zwei Tagen Abstand (ein Tag Pause ist noch zu retten), Berliner Kalendertage
create or replace function public.meine_lerntage()
returns table(kette integer, letzter date) language sql stable security definer set search_path to 'public' as $$
  with tage as (
    select distinct (session_date at time zone 'Europe/Berlin')::date t
      from (select session_date from public.game_sessions where user_id = auth.uid()
            union all select session_date from public.learning_sessions where user_id = auth.uid()) s
     where session_date is not null
  ), l as (
    select t, row_number() over (order by t desc) rn, t - lead(t) over (order by t desc) luecke from tage
  )
  select coalesce(min(rn) filter (where luecke is null or luecke > 2), 0)::integer, max(t) from l;
$$;
revoke execute on function public.meine_lerntage() from public, anon;
grant execute on function public.meine_lerntage() to authenticated, service_role;

create or replace function public.lerntage_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
declare
  v record;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  select * into v from public.meine_lerntage();
  new.streak_value := least(greatest(coalesce(new.streak_value, 0), 0), v.kette);
  new.last_activity_date := v.letzter;
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.last_push_sent_date := old.last_push_sent_date;
  else
    new.last_push_sent_date := null;
  end if;
  return new;
end;
$$;
create or replace trigger lerntage_absichern before insert or update on public.user_streak_states
  for each row execute function public.lerntage_absichern();

-- ── Erfolge ──────────────────────────────────────────────────────────────
alter policy "Users can insert own achievements" on public.user_achievements with check (false);
alter policy "Users can update own achievements" on public.user_achievements using (false) with check (false);
alter policy "Users can delete own achievements" on public.user_achievements using (false);
revoke insert, update, delete on public.user_achievements from anon, authenticated;

-- Hoechststand eines Erfolgs nach den gespeicherten Runden; unbekannte Arten: 0
create or replace function public.mein_erfolg_stand(p_category text, p_type text)
returns integer language plpgsql stable security definer set search_path to 'public' as $$
declare
  v integer;
begin
  if p_type in ('streak', 'consistency') then
    select kette into v from public.meine_lerntage();
    return coalesce(v, 0);
  end if;
  if p_type = 'improvement' then
    select count(*) into v from (
      select row_number() over w rn,
             avg(punkte) over (w rows between 4 preceding and current row) neu,
             avg(punkte) over (w rows between 9 preceding and 5 preceding) alt
        from (select created_at, correct_answers * 100.0 / nullif(total_questions, 0) punkte
                from public.game_sessions where user_id = auth.uid()) g
      window w as (order by created_at)) x
     where rn >= 10 and neu > alt + 10;
    return v;
  end if;

  select case p_type
      when 'questions_solved' then sum(richtig) filter (where fach = p_category)
      when 'total_questions' then sum(richtig)
      when 'knowledge_thirst' then sum(richtig)
      when 'perfect_sessions' then count(*) filter (where richtig >= fragen)
      when 'fast_sessions' then count(*) filter (where dauer / fragen < 20)
      when 'speed_master' then count(*) filter (where dauer / fragen < 10 and richtig * 100.0 / fragen >= 80)
      when 'marathon_sessions' then count(*) filter (where fragen >= 20)
      when 'accuracy_master' then count(*) filter (where round(richtig * 100.0 / fragen) >= 90)
      when 'weekend_warrior' then count(*) filter (where extract(isodow from ort) in (6, 7))
      when 'overtime_learning' then sum(ceil(verdient / 60.0))
      when 'subjects_mastered' then count(distinct fach)
      when 'subject_explorer' then count(distinct fach)
      when 'time_traveler' then count(distinct extract(hour from ort))
      when 'supernova' then count(*) filter (where richtig >= fragen and dauer / fragen < 15 and fragen >= 10)
      else 0 end::integer
    into v
    from (
      select case lower(category) when 'mathematik' then 'math' when 'deutsch' then 'german'
                                  when 'englisch' then 'english' else lower(category) end fach,
             coalesce(correct_answers, 0) richtig, greatest(coalesce(total_questions, 5), 1) fragen,
             coalesce(time_spent, 0) dauer, coalesce(time_earned, 0) verdient,
             session_date at time zone 'Europe/Berlin' ort
        from (select category, correct_answers, total_questions, time_spent, time_earned, session_date
                from public.game_sessions where user_id = auth.uid()
              union all
              select category, correct_answers, total_questions, time_spent, time_earned, session_date
                from public.learning_sessions where user_id = auth.uid()) s
    ) r;
  return coalesce(v, 0);
end;
$$;
revoke execute on function public.mein_erfolg_stand(text, text) from public, anon, authenticated;

create or replace function public.update_achievement_progress(
  p_user_id uuid, p_category text, p_type text, p_increment integer default 1, p_absolute boolean default false)
returns json language plpgsql security definer set search_path to '' as $$
declare
  v_vorlage record;
  v_alt integer;
  v_fertig boolean;
  v_neu integer;
  v_hoechstens integer;
  v_liste json[] := '{}';
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if auth.uid() <> p_user_id then
    raise exception 'Unauthorized: Cannot update achievements for another user';
  end if;
  perform pg_advisory_xact_lock(hashtext('erfolg:' || p_user_id::text));
  v_hoechstens := public.mein_erfolg_stand(p_category, p_type);

  for v_vorlage in
    select * from public.achievements_template where category::text = p_category and type::text = p_type
  loop
    select current_progress, is_completed into v_alt, v_fertig
      from public.user_achievements where user_id = p_user_id and achievement_id = v_vorlage.id;
    v_alt := coalesce(v_alt, 0);
    if coalesce(v_fertig, false) then
      continue;
    end if;
    -- Der Aufrufer schlaegt vor, der gespeicherte Lernstand begrenzt
    v_neu := case when p_absolute then greatest(v_alt, coalesce(p_increment, 0))
                  else v_alt + least(greatest(coalesce(p_increment, 0), 0), 1000) end;
    v_neu := greatest(v_alt, least(v_neu, v_hoechstens));

    if v_fertig is null then
      insert into public.user_achievements (user_id, achievement_id, current_progress, is_completed)
      values (p_user_id, v_vorlage.id, v_neu, v_neu >= v_vorlage.requirement_value);
    else
      update public.user_achievements
         set current_progress = v_neu,
             is_completed = v_neu >= v_vorlage.requirement_value,
             earned_at = case when v_neu >= v_vorlage.requirement_value then now() else earned_at end
       where user_id = p_user_id and achievement_id = v_vorlage.id;
    end if;
    if v_neu >= v_vorlage.requirement_value then
      v_liste := array_append(v_liste, json_build_object(
        'name', v_vorlage.name, 'description', v_vorlage.description,
        'reward_minutes', v_vorlage.reward_minutes, 'icon', v_vorlage.icon, 'color', v_vorlage.color));
    end if;
  end loop;
  return json_build_object('success', true, 'new_achievements', to_json(v_liste));
end;
$$;

create or replace function public.update_achievement_progress(
  p_user_id uuid, p_category text, p_type text, p_increment integer default 1)
returns json language sql security definer set search_path to '' as $$
  select public.update_achievement_progress(p_user_id, p_category, p_type, p_increment, false);
$$;
revoke execute on function public.update_achievement_progress(uuid, text, text, integer, boolean),
  public.update_achievement_progress(uuid, text, text, integer) from public, anon;
grant execute on function public.update_achievement_progress(uuid, text, text, integer, boolean),
  public.update_achievement_progress(uuid, text, text, integer) to authenticated, service_role;

-- ── Tagesaufgabe: Ziel und Erledigung prueft der Server ──────────────────
create or replace function public.tagesaufgabe_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
declare
  v_ab timestamptz;
  v_erfuellt boolean := false;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.is_completed then
      return old;
    end if;
    new.id := old.id; new.user_id := old.user_id;
    new.challenge_date := old.challenge_date; new.created_at := old.created_at;
    if new.is_completed then
      new.challenge_type := old.challenge_type; new.challenge_params := old.challenge_params;
    end if;
  else
    if abs(new.challenge_date - (now() at time zone 'utc')::date) > 1 then
      raise exception 'Tagesaufgabe nur fuer heute';
    end if;
    new.is_completed := false; new.created_at := now();
  end if;

  case new.challenge_type
    when 'subject' then
      new.challenge_params := jsonb_build_object('subject', left(new.challenge_params ->> 'subject', 30),
                                                 'target_questions', 10, 'target_accuracy', 70);
      new.reward_minutes := 3;
    when 'speed' then
      new.challenge_params := '{"target_questions":5,"max_seconds":180}'::jsonb; new.reward_minutes := 2;
    when 'perfect' then
      new.challenge_params := '{"target_questions":5,"target_accuracy":100}'::jsonb; new.reward_minutes := 3;
    else raise exception 'Unbekannte Tagesaufgabe';
  end case;

  if not new.is_completed then
    new.completed_at := null;
    return new;
  end if;

  v_ab := new.challenge_date::timestamp at time zone 'Europe/Berlin';
  select case new.challenge_type
      when 'subject' then
        coalesce(sum(total_questions) filter (where category = new.challenge_params ->> 'subject'), 0) >= 10
        and coalesce(sum(correct_answers) filter (where category = new.challenge_params ->> 'subject'), 0) * 100
            >= 70 * coalesce(sum(total_questions) filter (where category = new.challenge_params ->> 'subject'), 0)
      when 'speed' then coalesce(bool_or(total_questions >= 5 and time_spent <= 180), false)
      else coalesce(bool_or(total_questions >= 5 and correct_answers >= total_questions), false) end
    into v_erfuellt
    from public.game_sessions
   where user_id = new.user_id and created_at >= v_ab and created_at < v_ab + interval '2 days';
  if not v_erfuellt then
    raise exception 'Tagesaufgabe noch nicht geschafft';
  end if;
  new.completed_at := now();
  return new;
end;
$$;
create or replace trigger tagesaufgabe_absichern before insert or update on public.daily_challenges
  for each row execute function public.tagesaufgabe_absichern();

-- ── Tagessumme der Anfragen: nur der Server schreibt ─────────────────────
alter policy "Users can insert own daily summary" on public.daily_request_summary with check (false);
alter policy "Users can update own daily summary" on public.daily_request_summary using (false) with check (false);
revoke insert, update, delete on public.daily_request_summary from anon, authenticated;

-- ── Genehmigte Zeit nur einmal ───────────────────────────────────────────
-- Bis 26.12.2026 loeschte die Funktion die Buchung, dieselbe Genehmigung liess sich danach erneut einloesen.
-- Ging das Entsperren schief, holt der naechste Abgleich die Zeit aus der Buchung nach (release.ts).
-- Aeltere Apps rufen die Funktion noch auf, deshalb bleibt sie ohne Wirkung bestehen.
create or replace function public.revoke_unlock(p_unlock_id uuid)
returns void language sql security definer set search_path to 'public' as $$ select null::void; $$;

-- ── Elterncode: Schluessel nur nach „Erlauben“, je Zustimmung einmal ─────
create or replace function public.notfall_schluessel_holen()
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  kind uuid := auth.uid();
  zeile notfall_schluessel%rowtype;
begin
  if kind is null then
    raise exception 'nicht angemeldet';
  end if;
  if not exists (select 1 from parent_child_relationships where child_id = kind) then
    raise exception 'kein Elternteil verknüpft';
  end if;
  insert into notfall_schluessel (child_id) values (kind) on conflict do nothing;
  select * into zeile from notfall_schluessel where child_id = kind for update;
  if not exists (
    select 1 from geraet_freigaben f
      join parent_child_relationships r on r.parent_id = f.beantwortet_von and r.child_id = f.child_id
     where f.child_id = kind and f.status = 'erlaubt' and f.beantwortet_von <> kind
       and f.beantwortet_am > now() - interval '15 minutes'
       and f.beantwortet_am > coalesce(zeile.ausgeliefert_am, '-infinity'::timestamptz)) then
    return null;
  end if;
  update notfall_schluessel set ausgeliefert_am = now() where child_id = kind;
  return encode(zeile.schluessel, 'hex');
end;
$$;

-- ── Codes: sicher zufaellig, Fehlversuche begrenzt ───────────────────────
create table public.code_versuche (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  art text not null,
  created_at timestamptz not null default now()
);
grant all on public.code_versuche to service_role;
alter table public.code_versuche enable row level security;
create policy "Nur der Server" on public.code_versuche for all to service_role using (true) with check (true);
create index code_versuche_user_idx on public.code_versuche (user_id, art, created_at desc);

create or replace function public.code_versuche_erschoepft(p_art text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select count(*) filter (where created_at > now() - interval '1 hour') >= 10 or count(*) >= 30
    from public.code_versuche
   where user_id = auth.uid() and art = p_art and created_at > now() - interval '1 day';
$$;
revoke execute on function public.code_versuche_erschoepft(text) from public, anon, authenticated;

create or replace function public.generate_invitation_code()
returns character varying language plpgsql security definer set search_path to '' as $$
declare
  v_code varchar(6);
begin
  if auth.uid() is null then
    raise exception 'nicht angemeldet';
  end if;
  loop
    v_code := lpad(((('x' || encode(extensions.gen_random_bytes(6), 'hex'))::bit(48)::bigint) % 1000000)::text, 6, '0');
    exit when not exists (select 1 from public.invitation_codes where code = v_code);
  end loop;
  return v_code;
end;
$$;
revoke execute on function public.generate_invitation_code() from public, anon;
grant execute on function public.generate_invitation_code() to authenticated, service_role;

create or replace function public.claim_invitation_code(code_to_claim text, claiming_child_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  code_record record;
  v_dienst boolean := coalesce(auth.role(), '') = 'service_role';
begin
  if not v_dienst and (auth.uid() is null or auth.uid() <> claiming_child_id) then
    return json_build_object('success', false, 'error', 'Nicht erlaubt');
  end if;
  if not v_dienst then
    perform pg_advisory_xact_lock(hashtext('code:' || claiming_child_id::text));
    if public.code_versuche_erschoepft('einladung') then
      return json_build_object('success', false, 'error', 'Zu viele Versuche. Bitte in einer Stunde noch einmal.');
    end if;
  end if;

  select c.* into code_record
    from public.invitation_codes c
    join public.profiles p on p.id = c.parent_id and p.role = 'parent'
   where c.code = code_to_claim and c.is_used = false and c.expires_at > now() and c.child_id is null
     and c.parent_id <> claiming_child_id
   for update of c;

  if not found then
    if not v_dienst then
      insert into public.code_versuche (user_id, art) values (claiming_child_id, 'einladung');
    end if;
    return json_build_object('success', false, 'error', 'Code nicht gefunden oder ungültig');
  end if;

  update public.invitation_codes
     set child_id = claiming_child_id, is_used = true, used_at = now()
   where id = code_record.id;
  insert into public.parent_child_relationships (parent_id, child_id)
  values (code_record.parent_id, claiming_child_id)
  on conflict do nothing;

  return json_build_object('success', true, 'parent_id', code_record.parent_id, 'child_id', claiming_child_id);
exception when others then
  raise log 'claim_invitation_code: %', sqlerrm;
  return json_build_object('success', false, 'error', 'Der Code konnte nicht eingelöst werden');
end;
$$;
revoke execute on function public.claim_invitation_code(text, uuid) from public, anon;
grant execute on function public.claim_invitation_code(text, uuid) to authenticated, service_role;

create or replace function public.cleanup_expired_codes()
returns void language sql security definer set search_path to '' as $$
  delete from public.invitation_codes
   where expires_at < now() and is_used = false
     and (parent_id = auth.uid() or auth.role() = 'service_role');
$$;

-- Empfehlungscode: neue Codes 10 Zeichen (die App nimmt 4–12), bestehende bleiben gueltig
create or replace function public.generate_referral_code(p_user_id uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare
  v_code text;
  v_zeichen constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Unauthorized';
  end if;
  select code into v_code from public.referral_codes where user_id = p_user_id;
  if v_code is not null then
    return v_code;
  end if;
  for versuch in 1..10 loop
    v_bytes := extensions.gen_random_bytes(10);
    select string_agg(substr(v_zeichen, 1 + get_byte(v_bytes, i) % 32, 1), '') into v_code
      from generate_series(0, 9) i;
    begin
      insert into public.referral_codes (user_id, code) values (p_user_id, v_code);
      return v_code;
    exception when unique_violation then
      select code into v_code from public.referral_codes where user_id = p_user_id;
      if v_code is not null then return v_code; end if;
    end;
  end loop;
  raise exception 'Could not generate unique code';
end;
$$;
revoke execute on function public.generate_referral_code(uuid) from public, anon;
grant execute on function public.generate_referral_code(uuid) to authenticated, service_role;
-- Selbst gewaehlte (erratbare) Codes: nicht mehr
alter policy "Users insert own referral code" on public.referral_codes with check (false);
revoke insert, update, delete on public.referral_codes from anon, authenticated;

create or replace function public.link_referral(p_code text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_werber uuid;
begin
  if v_uid is null then
    return json_build_object('success', false, 'error', 'not_authenticated');
  end if;
  if v_code = '' then
    return json_build_object('success', false, 'error', 'no_code');
  end if;
  if not public.bin_elternteil() then
    return json_build_object('success', false, 'error', 'not_parent');
  end if;
  if exists (select 1 from public.referrals where referee_id = v_uid) then
    return json_build_object('success', true, 'already_linked', true);
  end if;
  perform pg_advisory_xact_lock(hashtext('code:' || v_uid::text));
  if public.code_versuche_erschoepft('empfehlung') then
    return json_build_object('success', false, 'error', 'too_many_attempts');
  end if;

  select user_id into v_werber from public.referral_codes where code = v_code;
  if v_werber is null or v_werber = v_uid then
    insert into public.code_versuche (user_id, art) values (v_uid, 'empfehlung');
    return json_build_object('success', false, 'error', 'invalid_code');
  end if;

  begin
    insert into public.referrals (referrer_id, referee_id, status) values (v_werber, v_uid, 'invited');
  exception when unique_violation then
    return json_build_object('success', true, 'already_linked', true);
  end;
  update public.subscriptions
     set trial_end = coalesce(trial_end, now()) + interval '30 days',
         current_period_end = coalesce(current_period_end, now()) + interval '30 days'
   where user_id = v_uid;
  return json_build_object('success', true, 'linked', true);
end;
$$;
revoke execute on function public.link_referral(text) from public, anon;
grant execute on function public.link_referral(text) to authenticated, service_role;

-- ── Ideen-Forum ──────────────────────────────────────────────────────────
alter policy "Authenticated can read ideas" on public.feature_ideas
  using (user_id = auth.uid() or public.bin_elternteil() or public.has_role(auth.uid(), 'admin'::app_role));

create or replace function public.idee_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  -- Zaehler fuehren nur die Trigger auf Stimmen und Kommentaren
  if tg_op = 'INSERT' then
    new.vote_count := 0; new.comment_count := 0; new.created_at := now();
  else
    new.vote_count := old.vote_count; new.comment_count := old.comment_count;
    new.user_id := old.user_id; new.created_at := old.created_at;
  end if;
  if not public.has_role(auth.uid(), 'admin'::app_role) then
    new.status := case when tg_op = 'INSERT' then 'open' else old.status end;
    new.duplicate_of := case when tg_op = 'INSERT' then null else old.duplicate_of end;
  end if;
  return new;
end;
$$;
create or replace trigger idee_absichern before insert or update on public.feature_ideas
  for each row execute function public.idee_absichern();

-- ── Feedback: Tester-Kennzeichen kommt vom Profil, nicht vom Absender ────
create or replace function public.feedback_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.is_tester_feedback := coalesce(
      (select p.is_founding_family and p.role = 'parent' from public.profiles p where p.id = new.user_id), false);
    new.status := 'open'; new.admin_note := null; new.created_at := now();
  end if;
  return new;
end;
$$;
create or replace trigger feedback_absichern before insert on public.parent_feedback
  for each row execute function public.feedback_absichern();

-- ── Werbung: Loeschfrist fest, Budget und Notiz intern ───────────────────
create or replace function public.werbezuordnung_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.created_at := now();
    new.delete_after := now() + interval '1 year 1 mon';
    new.converted_at := null; new.reported_at := null;
  end if;
  return new;
end;
$$;
create or replace trigger werbezuordnung_absichern before insert on public.ad_attribution
  for each row execute function public.werbezuordnung_absichern();

-- Sichtbar nur, solange der Schalter an ist (keine Zeile = aus, so liest es werbemessung.ts)
alter policy "Anyone can read ad settings" on public.ad_settings using (tags_enabled);
create policy "Admins can read ad settings" on public.ad_settings for select to authenticated
  using (public.has_role(auth.uid(), 'admin'::app_role));
revoke select on public.ad_settings from anon, authenticated;
grant select (id, tags_enabled) on public.ad_settings to anon, authenticated;

-- ── Interne Angaben ──────────────────────────────────────────────────────
alter policy "Authenticated users can read cache" on public.ai_question_cache
  using (public.has_role(auth.uid(), 'admin'::app_role));

revoke select on public.handysperre_freigaben from anon, authenticated;
grant select (child_id, created_at) on public.handysperre_freigaben to authenticated;

revoke execute on function public.spalten_vorgabe(text, text) from public, anon, authenticated;

create or replace function public.get_cache_stats()
returns table(grade integer, subject text, total_questions bigint, avg_times_served numeric, last_added_at timestamptz)
language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.has_role(auth.uid(), 'admin'::app_role) then
    raise exception 'Nur fuer Admins' using errcode = '42501';
  end if;
  return query
  select aqc.grade, aqc.subject, count(*), round(avg(aqc.times_served), 2), max(aqc.created_at)
    from public.ai_question_cache aqc
   group by aqc.grade, aqc.subject
   order by aqc.grade, aqc.subject;
end;
$$;

revoke execute on function public.kind_einstellungen_absichern(), public.runde_absichern(), public.lerntage_absichern(),
  public.tagesaufgabe_absichern(), public.idee_absichern(), public.feedback_absichern(),
  public.werbezuordnung_absichern() from public, anon, authenticated;