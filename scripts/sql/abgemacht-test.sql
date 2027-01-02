-- Prueft die Migration 20270102150000_abgemacht.sql. Aufruf: scripts/test-abgemacht.sh
create function pg_temp.konto(rolle text) returns uuid language plpgsql as $$
declare i uuid := gen_random_uuid(); begin
  insert into auth.users (id) values (i); insert into public.profiles (id, name, role) values (i, rolle, rolle); return i; end $$;
-- Als angemeldetes Konto ausfuehren, mit den Rechten der App
create function pg_temp.als(wer uuid, befehl text) returns jsonb language plpgsql as $$
declare j jsonb; begin
  perform set_config('request.jwt.claim.sub', coalesce(wer::text, ''), true);
  set local role authenticated;
  begin execute 'select to_jsonb(' || befehl || ')' into j;
  exception when insufficient_privilege then j := '"verboten"'; end;
  reset role; return j; end $$;
create function pg_temp.soll(ist jsonb, erwartet jsonb, was text) returns void language plpgsql as $$ begin
  if ist is distinct from erwartet then raise exception 'FEHLER %: % (erwartet %)', was, ist, erwartet; end if;
  raise notice 'OK %', was; end $$;

do $$
declare
  k uuid := pg_temp.konto('child'); e uuid := pg_temp.konto('parent'); e2 uuid := pg_temp.konto('parent');
  fremd uuid := pg_temp.konto('parent'); k2 uuid := pg_temp.konto('child');
  a uuid; b uuid; c uuid; j jsonb; n int;
  heute int := extract(isodow from now() at time zone 'Europe/Berlin'); morgen int := heute % 7 + 1;
begin
  insert into public.parent_child_relationships (parent_id, child_id, created_at) values (e, k, now() - interval '2 days'), (e2, k, now()), (fremd, k2, now());
  insert into public.child_settings values (k, 30, 30);

  -- Abnahme: 20 Minuten lesen, 15 Minuten
  j := pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 15)', k, E'  20 Minuten\n lesen '));
  perform pg_temp.soll(j -> 'ok', 'true', 'Elternteil legt an'); a := (j ->> 'id')::uuid;
  j := pg_temp.als(k, format('public.abmachungen_des_kindes(%L)', k));
  perform pg_temp.soll(j #> '{abmachungen,0}', jsonb_build_object('id', a, 'titel', '20 Minuten lesen', 'minuten', 15, 'wochentage', null, 'ruht', false, 'heute', true, 'stand', 'offen'), 'Kind sieht sie offen');

  -- Fremde und Falsche
  perform pg_temp.soll(pg_temp.als(fremd, format('public.abmachungen_des_kindes(%L)', k)), '"verboten"', 'fremdes Elternteil liest nicht');
  perform pg_temp.soll(pg_temp.als(k2, format('public.abmachungen_des_kindes(%L)', k)), '"verboten"', 'fremdes Kind liest nicht');
  perform pg_temp.soll(pg_temp.als(null, format('public.abmachungen_des_kindes(%L)', k)), '"verboten"', 'ohne Anmeldung nichts');
  perform pg_temp.soll(pg_temp.als(fremd, format('public.abmachung_anlegen(%L, %L, 15)', k, 'x')), '"verboten"', 'fremdes Elternteil legt nicht an');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_anlegen(%L, %L, 15)', k, 'x')), '"verboten"', 'Kind legt nicht an');
  perform pg_temp.soll(pg_temp.als(fremd, format('public.abmachung_beenden(%L)', a)), 'false', 'fremdes Elternteil beendet nicht');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_beenden(%L)', a)), 'false', 'Kind beendet nicht');
  perform pg_temp.soll(pg_temp.als(k2, format('public.abmachung_erledigt(%L)', a)), '{"ok": false, "grund": "weg"}', 'fremdes Kind meldet nicht');
  perform pg_temp.soll(pg_temp.als(e, format('public.abmachung_erledigt(%L)', a)), '{"ok": false, "grund": "weg"}', 'Elternteil meldet nicht');
  perform pg_temp.soll(pg_temp.als(e, '(select count(*) from public.kind_abmachungen)'), '"verboten"', 'Tabelle direkt gesperrt');
  perform pg_temp.soll(pg_temp.als(e, format('public.kind_hat_premium(%L)', k)), '"verboten"', 'Hilfsfunktion gesperrt');

  -- Angaben
  foreach j in array array[pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 7)', k, 'x')), pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 15)', k, '  ')),
    pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 15)', k, repeat('x', 61))), pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 15, %L)', k, 'x', '{}')),
    pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 15, %L)', k, 'x', '{8}')), pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, null)', k, 'x')),
    pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 15, %L)', k, 'x', '{1,NULL}'))] loop
    perform pg_temp.soll(j, '{"ok": false, "grund": "angaben"}', 'falsche Angaben abgelehnt');
  end loop;

  -- Kostenlos eine, mit Premium mehr; Premium des anderen Elternteils zaehlt
  perform pg_temp.soll(pg_temp.als(e2, format('public.abmachung_anlegen(%L, %L, 10)', k, 'x')), '{"ok": false, "grund": "premium"}', 'ohne Premium nur eine');

  -- Erledigt melden
  j := pg_temp.als(k, format('public.abmachung_erledigt(%L)', a));
  perform pg_temp.soll(j - 'anfrage', '{"ok": true, "minuten": 15}', 'Kind meldet erledigt');
  perform pg_temp.soll((select to_jsonb(x) from (select requested_minutes, status, aufgabe, earned_minutes, parent_id from public.screen_time_requests where child_id = k) x),
    jsonb_build_object('requested_minutes', 15, 'status', 'pending', 'aufgabe', '20 Minuten lesen', 'earned_minutes', 0, 'parent_id', e), 'normale offene Anfrage mit Namen');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', a)), '{"ok": false, "grund": "schon_gemeldet"}', 'zweiter Tipp geht nicht');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachungen_des_kindes(%L)', k)) #> '{abmachungen,0,stand}', '"wartet"', 'wartet auf die Eltern');

  -- Einmal: abgelehnt heute nicht noch einmal, morgen wieder; ueber Nacht offen bleibt offen
  update public.screen_time_requests set status = 'denied', responded_at = now() where abmachung_id = a;
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', a)), '{"ok": false, "grund": "schon_gemeldet"}', 'abgelehnt: heute nicht noch einmal');
  update public.screen_time_requests set status = 'pending', abmachung_tag = abmachung_tag - 1, created_at = created_at - interval '1 day' where abmachung_id = a;
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', a)), '{"ok": false, "grund": "schon_gemeldet"}', 'einmalige von gestern noch offen');
  update public.screen_time_requests set status = 'denied' where abmachung_id = a;
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', a)) -> 'ok', 'true', 'einmalige gestern abgelehnt: heute wieder');
  update public.screen_time_requests set status = 'approved', responded_at = now() where abmachung_id = a and status = 'pending';
  perform pg_temp.soll(pg_temp.als(e, format('public.abmachungen_des_kindes(%L)', k)) #> '{abmachungen,0,stand}', '"genehmigt"', 'genehmigt steht heute noch da');

  -- Einmalige genehmigt: Platz ist wieder frei. Obergrenze 30, davon 15 belegt.
  j := pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 30, %L)', k, 'Vokabeln abfragen', array[heute, heute]::smallint[])); b := (j ->> 'id')::uuid;
  perform pg_temp.soll(j -> 'ok', 'true', 'nach der Genehmigung ist Platz fuer die naechste');
  perform pg_temp.soll((select to_jsonb(wochentage) from public.kind_abmachungen where id = b), to_jsonb(array[heute]), 'Wochentage ohne Dubletten');
  insert into public.subscriptions (user_id, plan, status) values (e2, 'premium', 'active');
  j := pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 5, %L)', k, 'Ranzen packen', array[morgen]::smallint[])); c := (j ->> 'id')::uuid;
  perform pg_temp.soll(j -> 'ok', 'true', 'mit Premium des anderen Elternteils mehrere');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', c)), '{"ok": false, "grund": "nicht_heute"}', 'anderer Wochentag geht nicht');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', b)) - 'anfrage', '{"ok": true, "minuten": 15}', 'auf die Tagesobergrenze gekuerzt');
  j := pg_temp.als(e, format('public.abmachung_anlegen(%L, %L, 5)', k, 'Instrument')); 
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', j ->> 'id')), '{"ok": false, "grund": "obergrenze"}', 'Obergrenze erreicht');

  -- Wochentage: gestern genehmigt, heute wieder moeglich
  update public.screen_time_requests set status = 'approved', responded_at = now() - interval '1 day', created_at = created_at - interval '1 day', abmachung_tag = abmachung_tag - 1 where abmachung_id = b;
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', b)) -> 'ok', 'true', 'wiederkehrende am naechsten Tag wieder');

  -- Premium vorbei: nur die aelteste laeuft
  update public.subscriptions set status = 'canceled';
  -- now() ist in einer Transaktion gleich: Reihenfolge von Hand
  update public.kind_abmachungen set created_at = now() - case id when b then interval '3 hours' else interval '2 hours' end where id in (b, c);
  select count(*) into n from jsonb_array_elements(pg_temp.als(k, format('public.abmachungen_des_kindes(%L)', k)) -> 'abmachungen') z where (z ->> 'ruht')::boolean;
  perform pg_temp.soll(to_jsonb(n), '2', 'ohne Premium ruhen die uebrigen');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', c)), '{"ok": false, "grund": "ruht"}', 'ruhende nicht meldbar');

  -- Beenden, Konto loeschen, nicht verbunden
  perform pg_temp.soll(pg_temp.als(e2, format('public.abmachung_beenden(%L)', b)), 'true', 'jedes Elternteil beendet');
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', b)), '{"ok": false, "grund": "weg"}', 'beendete nicht meldbar');
  if not exists (select 1 from public.screen_time_requests where abmachung_id = b and status = 'pending') then raise exception 'FEHLER: offene Anfrage weg'; end if;
  delete from public.parent_child_relationships where child_id = k;
  update public.kind_abmachungen set wochentage = array[heute] where id = c;
  perform pg_temp.soll(pg_temp.als(k, format('public.abmachung_erledigt(%L)', c)), '{"ok": false, "grund": "nicht_verbunden"}', 'ohne Eltern keine Anfrage');
  delete from auth.users where id = e;
  if (select count(*) from public.kind_abmachungen where child_id = k and parent_id is null) <> 4 then raise exception 'FEHLER: Abmachungen gingen mit dem Elternteil'; end if;
  delete from auth.users where id = k;
  if exists (select 1 from public.kind_abmachungen) then raise exception 'FEHLER: Abmachungen bleiben nach Loeschen des Kindes'; end if;
  raise notice 'OK Konto loeschen';
end $$;
