-- Probe der Zugriffsregeln vom 26.12.2026 mit echten Rollen (SQL-Editor oder psql).
-- Endet IMMER mit einer Ausnahme, damit nichts gespeichert wird:
--   „PROBE BESTANDEN“ = alles gut, sonst steht dort, welche Regel nicht mehr gilt.
do $probe$
declare
  v_kind uuid; v_elternteil uuid; v_frei uuid; v_freikind uuid; v_fremd uuid;
  v_runde public.game_sessions%rowtype;
  v_n integer;
  v_befehl text;
  v_fehler text[] := '{}';
begin
  select r.child_id, r.parent_id into v_kind, v_elternteil
    from parent_child_relationships r
    join child_settings c on c.child_id = r.child_id and c.parent_id = r.parent_id
    join subscriptions a on a.user_id = r.parent_id and a.plan = 'premium'
     and (a.status = 'active' or greatest(a.trial_end, a.current_period_end) > now()) limit 1;
  select r.parent_id, r.child_id into v_frei, v_freikind
    from parent_child_relationships r
    join child_settings c on c.child_id = r.child_id and c.parent_id = r.parent_id
    join subscriptions a on a.user_id = r.parent_id
     and not (a.status = 'active' or greatest(a.trial_end, a.current_period_end) > now()) limit 1;
  select id into v_fremd from profiles p where role = 'child'
     and not exists (select 1 from parent_child_relationships r where r.child_id = p.id) limit 1;
  if v_kind is null or v_frei is null or v_fremd is null then
    raise exception 'Probe braucht je ein Kind mit und ohne Premium und eins ohne Familie';
  end if;

  -- ── Kind ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_kind, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into game_sessions (user_id, grade, category, correct_answers, total_questions, time_earned, session_date)
  values (v_kind, 3, 'math', 500, 500, 1800, now() - interval '9 days') returning * into v_runde;
  if v_runde.total_questions <> 5 or v_runde.session_date <> now() then v_fehler := v_fehler || 'Runde: Umfang/Datum'::text; end if;

  foreach v_befehl in array array[
    format('insert into game_sessions (user_id, grade, category) values (%L, 3, ''math'')', v_kind),
    format('insert into learning_sessions (user_id, category, grade) values (%L, ''math'', 3)', v_kind),
    format('update user_achievements set is_completed = true where user_id = %L', v_kind),
    format('update daily_request_summary set total_minutes_approved = 0 where user_id = %L', v_kind),
    format('insert into child_settings (parent_id, child_id) values (%1$L, %1$L)', v_kind),
    format('insert into child_subject_visibility (parent_id, child_id, subject) values (%1$L, %1$L, ''math'')', v_kind),
    format('insert into learning_plans (parent_id, child_id, grade, subject, topic) values (%1$L, %1$L, 3, ''math'', ''x'')', v_kind),
    'select notiz from handysperre_freigaben', 'select monthly_cap_eur from ad_settings',
    'select get_cache_stats()', 'select spalten_vorgabe(''profiles'', ''role'')'
  ] loop
    begin
      execute v_befehl;
      v_fehler := v_fehler || ('erlaubt: ' || v_befehl);
    exception when others then null; end;
  end loop;

  insert into user_streak_states (user_id, streak_value, status) values (v_kind, 9999, 'active')
  on conflict (user_id) do update set streak_value = excluded.streak_value returning streak_value into v_n;
  if v_n > (select kette from meine_lerntage()) then v_fehler := v_fehler || 'Lerntage frei waehlbar'::text; end if;
  if (select count(*) from ai_question_cache) > 0 then v_fehler := v_fehler || 'Fragenvorrat lesbar'::text; end if;
  if notfall_schluessel_holen() is not null then v_fehler := v_fehler || 'Elterncode-Schluessel ohne Erlauben'::text; end if;
  for i in 1..11 loop perform claim_invitation_code('XXXXXX', v_kind); end loop;
  if claim_invitation_code('XXXXXX', v_kind) ->> 'error' not like 'Zu viele%' then v_fehler := v_fehler || 'Code raten unbegrenzt'::text; end if;

  -- ── Elternteil mit Premium ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_elternteil, 'role', 'authenticated')::text, true);
  update child_settings set weekday_max_minutes = weekday_max_minutes + 5 where child_id = v_kind;
  if not found then v_fehler := v_fehler || 'Premium kann Regeln nicht aendern'::text; end if;
  begin
    insert into child_settings (parent_id, child_id) values (v_elternteil, v_fremd);
    v_fehler := v_fehler || 'Regeln fuer fremdes Kind'::text;
  exception when others then null; end;
  delete from parent_child_relationships where parent_id = v_elternteil and child_id = v_kind;
  if exists (select 1 from child_settings where child_id = v_kind) then v_fehler := v_fehler || 'Regeln nach Trennung lesbar'::text; end if;

  -- ── Elternteil ohne Premium ──
  perform set_config('request.jwt.claims', json_build_object('sub', v_frei, 'role', 'authenticated')::text, true);
  begin
    update child_settings set screen_time_base_minutes = 480 where child_id = v_freikind;
    v_fehler := v_fehler || 'Limits ohne Premium'::text;
  exception when others then null; end;
  update child_settings set ruhezeit_von = 1200, ruhezeit_bis = 400 where child_id = v_freikind;
  if not found then v_fehler := v_fehler || 'Ruhezeit ohne Premium gesperrt'::text; end if;

  if cardinality(v_fehler) = 0 then raise exception 'PROBE BESTANDEN (nichts gespeichert)'; end if;
  raise exception 'PROBE NICHT BESTANDEN: %', array_to_string(v_fehler, ' | ');
end $probe$;
