-- Prueft anfragen_erinnern (Migration 20270102120000). Aufruf: scripts/test-anfrage-erinnern.sh
-- Feste Zeiten: 15:00 Uhr in Berlin, im Winter 14:00 UTC.
create function pg_temp.anfrage(k uuid, alt interval, jetzt timestamptz, st text default 'pending') returns uuid language sql as $$
  insert into public.screen_time_requests (child_id, parent_id, requested_minutes, status, created_at)
  values (k, k, 15, st, jetzt - alt) returning id $$;
create function pg_temp.soll(jetzt timestamptz, erwartet int, was text) returns void language plpgsql as $$
declare n int; begin
  select count(*) into n from public.anfragen_erinnern(jetzt);
  if n <> erwartet then raise exception 'FEHLER %: % Erinnerungen (erwartet %)', was, n, erwartet; end if;
  raise notice 'OK %', was; end $$;
create function pg_temp.familie(eltern_zahl int default 1) returns uuid language plpgsql as $$
declare k uuid := gen_random_uuid(); e uuid; begin
  insert into public.profiles (id, name, role) values (k, 'Kind', 'child');
  for i in 1..eltern_zahl loop
    e := gen_random_uuid();
    insert into public.profiles (id, name, role) values (e, 'E' || i, 'parent');
    insert into public.parent_child_relationships (parent_id, child_id) values (e, k);
  end loop;
  return k; end $$;

do $$
declare t timestamptz := '2027-01-12 14:00+00'; k uuid; a uuid; b uuid; r record;
begin
  -- Aus der Zeit vor der Migration (angelegt in test-anfrage-erinnern.sh)
  if (select count(*) from public.screen_time_requests where erinnert_am = '1970-01-01 00:00+00') <> 1 then raise exception 'FEHLER: alte Anfrage nicht markiert'; end if;
  perform pg_temp.soll((select created_at + interval '50 minutes' from public.screen_time_requests), 0, 'Anfrage von vor der Einfuehrung');

  k := pg_temp.familie(2); a := pg_temp.anfrage(k, '44 minutes', t);
  if (select erinnert_am from public.screen_time_requests where id = a) is not null then raise exception 'FEHLER: neue Anfrage gilt als erinnert'; end if;
  perform pg_temp.soll(t, 0, '44 Minuten alt: keine');
  select * into strict r from public.anfragen_erinnern(t + interval '2 minutes');
  if r.request_id <> a or r.child_id <> k or r.minuten <> 15 or cardinality(r.eltern) <> 2 then raise exception 'FEHLER: falsche Erinnerung %', r; end if;
  raise notice 'OK 46 Minuten alt: eine, an beide Eltern';
  perform pg_temp.soll(t + interval '2 minutes', 0, 'zweiter Lauf: keine');

  b := pg_temp.anfrage(k, '60 minutes', t + interval '2 hours');
  perform pg_temp.soll(t + interval '2 hours', 0, 'zweite Anfrage am selben Tag: keine');
  perform pg_temp.anfrage(k, '60 minutes', t + interval '1 day');
  perform pg_temp.soll(t + interval '1 day', 1, 'am naechsten Tag wieder eine');

  k := pg_temp.familie(); a := pg_temp.anfrage(k, '60 minutes', t); b := pg_temp.anfrage(k, '90 minutes', t);
  select * into strict r from public.anfragen_erinnern(t);
  if r.request_id <> b then raise exception 'FEHLER: nicht die aelteste'; end if;
  raise notice 'OK zwei offene Anfragen: eine Erinnerung, die aelteste';

  k := pg_temp.familie(); perform pg_temp.anfrage(k, '60 minutes', t, 'approved'); perform pg_temp.anfrage(k, '60 minutes', t, 'denied');
  perform pg_temp.soll(t, 0, 'beantwortete: keine');
  perform pg_temp.anfrage(k, '121 minutes', t);
  perform pg_temp.soll(t, 0, 'aelter als zwei Stunden: keine');

  -- Nachtruhe nach Berliner Zeit, auch in der Sommerzeit
  foreach t in array array['2027-01-13 06:59+00', '2027-01-13 19:31+00', '2027-01-13 02:00+00', '2027-07-13 05:59+00', '2027-07-13 18:31+00']::timestamptz[] loop
    k := pg_temp.familie(); a := pg_temp.anfrage(k, '60 minutes', t);
    perform pg_temp.soll(t, 0, 'Nachtruhe ' || (t at time zone 'Europe/Berlin'));
    update public.screen_time_requests set status = 'denied' where id = a;
  end loop;
  foreach t in array array['2027-01-14 07:00+00', '2027-01-14 19:30+00', '2027-07-14 06:00+00', '2027-07-14 18:30+00']::timestamptz[] loop
    k := pg_temp.familie(); perform pg_temp.anfrage(k, '60 minutes', t);
    perform pg_temp.soll(t, 1, 'erlaubt ' || (t at time zone 'Europe/Berlin'));
  end loop;

  -- Abgeschaltet: nur das andere Elternteil, ohne Empfaenger keine
  t := '2027-01-15 14:00+00';
  k := pg_temp.familie(2); perform pg_temp.anfrage(k, '60 minutes', t);
  update public.profiles set anfrage_erinnerung = false where id = (select parent_id from public.parent_child_relationships where child_id = k order by parent_id limit 1);
  select * into strict r from public.anfragen_erinnern(t);
  if r.eltern <> array[(select parent_id from public.parent_child_relationships where child_id = k order by parent_id desc limit 1)] then raise exception 'FEHLER: abgeschaltetes Elternteil'; end if;
  raise notice 'OK abgeschaltet: nur das andere Elternteil';
  k := pg_temp.familie(1); perform pg_temp.anfrage(k, '60 minutes', t);
  update public.profiles set anfrage_erinnerung = false where id = (select parent_id from public.parent_child_relationships where child_id = k);
  perform pg_temp.soll(t, 0, 'alle abgeschaltet: keine');

  if exists (select 1 from public.screen_time_requests where status = 'approved' and erinnert_am is not null) then raise exception 'FEHLER: beantwortete Anfrage veraendert'; end if;
  if has_function_privilege('authenticated', 'public.anfragen_erinnern(timestamptz)', 'execute') or has_function_privilege('anon', 'public.anfragen_erinnern(timestamptz)', 'execute')
    then raise exception 'FEHLER: Apps duerfen die Auswahl aufrufen'; end if;
  if has_column_privilege('authenticated', 'public.screen_time_requests', 'erinnert_am', 'update') then raise exception 'FEHLER: erinnert_am fuer Apps beschreibbar'; end if;
  raise notice 'OK nur der Server';
end $$;
