-- Prueft lerntage_in_folge (Migration 20270102090000). Aufruf: scripts/test-lerntage.sh
create function pg_temp.runden(k uuid, tage_her int, anzahl int default 1, uhr interval default '12 hours') returns void language sql as $$
  insert into public.game_sessions (user_id, session_date)
  select k, (((now() at time zone 'Europe/Berlin')::date - tage_her) + uhr + make_interval(secs => n)) at time zone 'Europe/Berlin'
  from generate_series(1, anzahl) n $$;
create function pg_temp.soll(k uuid, erwartet int, pause int, was text) returns void language plpgsql as $$
declare r record; begin
  select * into strict r from public.lerntage_in_folge(k);
  if r.streak is distinct from erwartet or r.inaktive_tage is distinct from pause then
    raise exception 'FEHLER %: % Tage, % Pause (erwartet %, %)', was, r.streak, r.inaktive_tage, erwartet, pause; end if;
  raise notice 'OK %', was; end $$;

do $$
declare k uuid; fremd uuid := gen_random_uuid(); mama uuid := gen_random_uuid(); n int;
begin
  k := gen_random_uuid(); perform pg_temp.soll(k, 0, 0, 'keine Runden');

  -- Der gemeldete Fehler: 74 Tage mit je 21 Runden ergaben 19
  k := gen_random_uuid(); for i in 0..73 loop perform pg_temp.runden(k, i, 21); end loop;
  perform pg_temp.soll(k, 74, 0, '74 Tage mit 21 Runden am Tag');
  select runden_heute into n from public.lerntage_in_folge(k);
  if n <> 21 then raise exception 'FEHLER runden_heute %', n; end if;
  insert into public.parent_child_relationships (parent_id, child_id) values (mama, k);

  -- Zeilenregeln: Kind und Eltern sehen es, andere nicht
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', k::text, true); perform pg_temp.soll(k, 74, 0, 'Kind sieht den eigenen Stand');
  -- Aeltere App: schreibt ihre zu kleine Zahl, gespeichert wird die richtige
  insert into public.user_streak_states (user_id, streak_value) values (k, 19);
  if (select streak_value from public.user_streak_states where user_id = k) <> 74 then raise exception 'FEHLER: gespeicherter Stand zu niedrig'; end if;
  update public.user_streak_states set streak_value = 500 where user_id = k;
  if (select streak_value from public.user_streak_states where user_id = k) <> 74 then raise exception 'FEHLER: gespeicherter Stand zu hoch'; end if;
  raise notice 'OK gespeicherter Stand ist immer der gerechnete';
  perform set_config('request.jwt.claim.sub', mama::text, true); perform pg_temp.soll(k, 74, 0, 'Elternteil sieht den Stand des Kindes');
  perform set_config('request.jwt.claim.sub', fremd::text, true); perform pg_temp.soll(k, 0, 0, 'Fremde sehen nichts');
  reset role;
  if has_function_privilege('anon', 'public.lerntage_in_folge(uuid,text)', 'execute') then raise exception 'FEHLER: anon darf aufrufen'; end if;

  k := gen_random_uuid(); for i in 0..399 loop perform pg_temp.runden(k, i); end loop;
  perform pg_temp.soll(k, 400, 0, 'mehr als ein Jahr');

  k := gen_random_uuid(); for i in 1..5 loop perform pg_temp.runden(k, i); end loop;
  perform pg_temp.soll(k, 5, 1, 'heute noch nicht gelernt');

  k := gen_random_uuid(); for i in 2..6 loop perform pg_temp.runden(k, i); end loop;
  perform pg_temp.soll(k, 5, 2, 'ein Tag Pause, noch zu retten');
  perform pg_temp.runden(k, 0); perform pg_temp.soll(k, 6, 0, 'nach einem Tag Pause gerettet, Pausentag zaehlt nicht');

  k := gen_random_uuid(); for i in 3..9 loop perform pg_temp.runden(k, i); end loop;
  perform pg_temp.soll(k, 0, 3, 'drei Tage nach der letzten Runde: 0');
  perform pg_temp.runden(k, 0); perform pg_temp.soll(k, 1, 0, 'danach beginnt die Kette neu');

  -- 00:30 deutscher Zeit ist der neue Tag (UTC waere noch der alte)
  k := gen_random_uuid(); perform pg_temp.runden(k, 2); perform pg_temp.runden(k, 1, 1, '30 minutes');
  perform pg_temp.soll(k, 2, 1, 'Runde um 00:30 zaehlt zum neuen Tag');
end $$;
