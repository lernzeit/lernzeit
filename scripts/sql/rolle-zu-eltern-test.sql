-- Prueft die Migration 20270102160000_rolle_zu_eltern.sql. Aufruf: scripts/test-rolle-zu-eltern.sh
create function pg_temp.konto(rolle text, fest boolean default true, mail text default null) returns uuid language plpgsql as $$
declare i uuid := gen_random_uuid(); begin
  insert into auth.users (id, email, raw_user_meta_data) values (i, coalesce(mail, i || '@example.org'), jsonb_build_object('role', rolle, 'grade', 4, 'name', 'Probe'));
  insert into public.profiles (id, name, role, grade, role_locked) values (i, 'Probe', rolle, case when rolle = 'child' then 4 end, fest);
  insert into public.subscriptions (user_id, plan, status, trial_end, current_period_end) values (i, 'premium', 'trialing', now() - interval '3 days', now() - interval '3 days');
  return i; end $$;
-- Als angemeldetes Konto ausfuehren, mit den Rechten der App
create function pg_temp.als(wer uuid, befehl text) returns text language plpgsql as $$
declare t text; begin
  perform set_config('request.jwt.claim.sub', coalesce(wer::text, ''), true); perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
  begin execute befehl into t; exception when insufficient_privilege then t := 'verboten'; end;
  reset role; return t; end $$;
create function pg_temp.soll(ist text, erwartet text, was text) returns void language plpgsql as $$ begin
  if ist is distinct from erwartet then raise exception 'FEHLER %: % (erwartet %)', was, ist, erwartet; end if;
  raise notice 'OK %', was; end $$;
create function pg_temp.rolle(k uuid) returns text language sql as $$ select role || ' ' || coalesce(grade::text, '-') || ' ' || role_locked from public.profiles where id = k $$;

do $$
declare k uuid; e uuid; z record; fest boolean; frage text := 'select public.rolle_frage_zeigen()'; los text := 'select public.rolle_zu_eltern()';
begin
  foreach fest in array array[true, false] loop
    k := pg_temp.konto('child', fest);
    perform pg_temp.soll(pg_temp.als(k, frage), 'true', 'unbenutzt: Karte, role_locked ' || fest);
    perform pg_temp.soll(pg_temp.als(k, los), 'true', 'unbenutzt: wechselt, role_locked ' || fest);
    perform pg_temp.soll(pg_temp.rolle(k), 'parent - true', 'Profil');
    select raw_user_meta_data as m, s.* into z from auth.users u join public.subscriptions s on s.user_id = u.id where u.id = k;
    perform pg_temp.soll(z.m::text, '{"name": "Probe", "role": "parent"}', 'Metadaten');
    perform pg_temp.soll((z.status = 'trialing' and z.trial_end = now() + interval '28 days' and z.current_period_end = z.trial_end)::text, 'true', '28 Tage Testphase ab jetzt');
    perform pg_temp.soll(pg_temp.als(k, los), 'false', 'zweites Mal geht nicht');
    perform pg_temp.soll(pg_temp.als(k, frage), 'false', 'danach keine Karte');
    update public.profiles set role = 'child' where id = k;
    perform pg_temp.soll(pg_temp.rolle(k), 'parent - true', 'zurueck zu Kind geht nicht');
  end loop;

  k := pg_temp.konto('child'); insert into public.game_sessions (user_id) values (k);
  perform pg_temp.soll(pg_temp.als(k, frage) || pg_temp.als(k, los) || pg_temp.rolle(k), 'falsefalsechild 4 true', 'mit Lernrunde: nein');
  k := pg_temp.konto('child'); e := pg_temp.konto('parent'); insert into public.parent_child_relationships (parent_id, child_id) values (e, k);
  perform pg_temp.soll(pg_temp.als(k, frage) || pg_temp.als(k, los) || pg_temp.rolle(k), 'falsefalsechild 4 true', 'mit Eltern: nein');
  perform pg_temp.soll(pg_temp.als(e, frage) || pg_temp.als(e, los) || pg_temp.rolle(e), 'falsefalseparent - true', 'Elternkonto: nein');
  k := pg_temp.konto('child', true, 'mia@lernzeit.internal');
  perform pg_temp.soll(pg_temp.als(k, frage) || pg_temp.als(k, los), 'falsefalse', 'ohne echte E-Mail: nein');
  perform pg_temp.soll(pg_temp.als(null, los), 'verboten', 'ohne Anmeldung: nein');

  -- Direkt und mit selbst gesetzter Einstellung
  k := pg_temp.konto('child'); e := pg_temp.konto('child');
  perform pg_temp.als(k, format('update public.profiles set role = ''parent'' where id = %L returning role', k));
  perform pg_temp.soll(pg_temp.rolle(k), 'child 4 true', 'direktes Aendern wirkungslos');
  insert into public.game_sessions (user_id) values (k); perform set_config('lernzeit.rolle_zu_eltern', k::text, true);
  perform pg_temp.als(k, format('update public.profiles set role = ''parent'' where id = %L returning role', k));
  perform pg_temp.soll(pg_temp.rolle(k), 'child 4 true', 'Einstellung allein reicht nicht, benutztes Konto');
  perform set_config('lernzeit.rolle_zu_eltern', e::text, true); perform set_config('request.jwt.claim.sub', k::text, true);
  update public.profiles set role = 'parent' where id = e;
  perform pg_temp.soll(pg_temp.rolle(e), 'child 4 true', 'fremdes Konto geht nicht'); perform set_config('lernzeit.rolle_zu_eltern', '', true);
  perform pg_temp.soll(pg_temp.als(k, format('select public.rolle_wechsel_erlaubt(%L)', e)), 'verboten', 'Regel nicht direkt abfragbar');

  -- „Nein“ blendet nur die Karte aus; ein echtes Abo bleibt
  update auth.users set raw_user_meta_data = raw_user_meta_data || '{"rolle_bestaetigt": "child"}' where id = e;
  perform pg_temp.soll(pg_temp.als(e, frage), 'false', 'nach Nein keine Karte');
  update public.subscriptions set status = 'active', quelle = 'revenuecat' where user_id = e;
  perform pg_temp.soll(pg_temp.als(e, los) || (select status from public.subscriptions where user_id = e), 'trueactive', 'bezahltes Abo unberuehrt');
end $$;
