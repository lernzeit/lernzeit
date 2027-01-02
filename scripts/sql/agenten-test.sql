-- Tests der Agenten-Migrationen (scripts/test-agenten.sh). Jede Abweichung bricht mit einer Meldung ab.
\set ON_ERROR_STOP 1
create schema test;
create function test.gleich(ist anyelement, soll anyelement, was text) returns void language plpgsql as
  $$ begin if ist is distinct from soll then raise exception '%: erwartet %, bekommen %', was, soll, ist; end if; end $$;
create function test.scheitert(befehl text, code text, was text) returns void language plpgsql as
  $$ begin execute befehl; raise exception '%: haette scheitern muessen', was using errcode = 'XX999';
     exception when others then if sqlstate = 'XX999' then raise; end if;
       if sqlstate <> code then raise exception '%: erwartet Code %, bekommen % (%)', was, code, sqlstate, sqlerrm; end if; end $$;
grant usage on schema test to anon, authenticated, service_role;

insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'admin');
\set admin '''00000000-0000-0000-0000-00000000000a'''
\set fremd '''00000000-0000-0000-0000-00000000000b'''

-- ------------------------------------------------ Rechte
set role authenticated;
select set_config('request.jwt.claim.sub', :fremd, false);
select test.gleich((select count(*) from public.agenten_schalter), 0::bigint, 'Fremde sehen keine Schalter');
select test.scheitert($$select public.agent_start('produkt')$$, '42501', 'Agentenfunktion nicht ueber die App');
select test.scheitert($$select public.agent_beitrag('{}')$$, '42501', 'Beitrag nicht ueber die App');
select test.scheitert($$select * from public.eltern_stufen()$$, '42501', 'Stufen nicht ueber die App');
select test.scheitert($$select * from public.nachfrage_auswahl()$$, '42501', 'Auswahl nicht ueber die App');
select test.scheitert($$select public.agent_abwanderung()$$, '42501', 'Zahlen nicht ueber die App');
select test.scheitert($$select public.agenten_schalten('produkt', false)$$, '42501', 'Fremde schalten nicht');
select test.scheitert($$insert into public.agenten_laeufe (agent) values ('produkt')$$, '42501', 'kein direktes Schreiben');
set role anon;
select test.scheitert($$select public.agenten_schalten('produkt', false)$$, '42501', 'Unangemeldete schalten nicht');
select test.scheitert($$select * from public.agenten_vorschlaege$$, '42501', 'Unangemeldete lesen nicht');
set role authenticated;
select set_config('request.jwt.claim.sub', :admin, false);
select test.gleich((select count(*) from public.agenten_schalter), 6::bigint, 'Admin sieht Schalter');
reset role;

-- ------------------------------------------------ Vorschlagen
set role service_role;
select test.gleich(public.agent_start('produkt') ->> 'erlaubt', 'true', 'Start erlaubt');
select test.gleich(public.agent_vorschlagen(jsonb_build_object('agent', 'produkt', 'ausfuehrung', 'entwicklung', 'art', 'idee', 'schluessel', 'idee:rolle',
  'titel', 'Rollenwahl ohne Vorauswahl', 'auftrag', 'kurz')) ->> 'grund', 'auftrag_fehlt', 'Bauauftrag muss ausfuehrlich sein');
select test.gleich(public.agent_vorschlagen(jsonb_build_object('agent', 'produkt', 'ausfuehrung', 'entwicklung', 'art', 'idee', 'schluessel', 'idee:rolle',
  'titel', 'Rollenwahl ohne Vorauswahl', 'auftrag', repeat('x', 100), 'wichtig', 1)) ->> 'neu', 'true', 'neue Idee');
select test.gleich(public.agent_vorschlagen(jsonb_build_object('agent', 'produkt', 'ausfuehrung', 'entwicklung', 'art', 'idee', 'schluessel', 'idee:rolle',
  'titel', 'Anderer Titel', 'auftrag', repeat('x', 100))) ->> 'neu', 'false', 'gleicher Schluessel, keine Dublette');
select test.gleich(public.agent_vorschlagen('{"agent":"produkt","quatsch":1}') ->> 'grund', 'unbekannte_felder: quatsch', 'unbekannte Felder');
select test.gleich(public.agent_vorschlagen(jsonb_build_object('agent', 'kommentare', 'ausfuehrung', 'kommentare', 'art', 'kommentar', 'schluessel', 'k:1',
  'titel', 'Kommentar')) ->> 'grund', 'entwurf_fehlt', 'Kommentar braucht Text');
select test.gleich(public.agent_vorschlagen(jsonb_build_object('agent', 'kommentare', 'ausfuehrung', 'kommentare', 'art', 'kommentar', 'schluessel', 'k:1',
  'titel', 'Kommentar unter Beitrag', 'entwurf', 'Wie macht ihr das?', 'link', 'https://www.facebook.com/x/1', 'ablauf_tage', 3)) ->> 'neu', 'true', 'Kommentar');
select test.gleich(public.agent_vorschlagen(jsonb_build_object('agent', 'kommentare', 'ausfuehrung', 'kommentare', 'art', 'kommentar', 'schluessel', 'k:2',
  'titel', 'Mit Skript-Link', 'entwurf', 'Text', 'link', 'javascript:alert(1)')) ->> 'ok', 'false', 'nur https-Links');
select public.agent_vorschlagen(jsonb_build_object('agent', 'abwanderung', 'ausfuehrung', 'besitzer', 'art', 'hinweis', 'schluessel', 'a:' || n, 'titel', 'Hinweis ' || n)) from generate_series(1, 4) n;
select test.gleich(public.agent_vorschlagen('{"agent":"abwanderung","ausfuehrung":"besitzer","art":"hinweis","schluessel":"a:5","titel":"Hinweis 5"}') ->> 'grund', 'zu_viele_offene', 'Grenze offener Karten');
select test.gleich(public.agent_auftraege('entwicklung', 5), '[]'::jsonb, 'ohne Freigabe kein Auftrag');
reset role;

-- ------------------------------------------------ Entscheiden
select id as idee from public.agenten_vorschlaege where schluessel = 'idee:rolle' \gset
select id as komm from public.agenten_vorschlaege where schluessel = 'k:1' \gset
select id as hinw from public.agenten_vorschlaege where schluessel = 'a:1' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :fremd, false);
select test.scheitert(format($$select public.agenten_entscheiden(%L, 'freigeben')$$, :'idee'), '42501', 'Fremde geben nicht frei');
select set_config('request.jwt.claim.sub', :admin, false);
select test.gleich((public.agenten_entscheiden(:'idee', 'freigeben', 'Bitte zuerst')).status, 'freigegeben', 'Freigabe');
select test.scheitert(format($$select public.agenten_entscheiden(%L, 'ablehnen')$$, :'idee'), 'P0001', 'nur einmal entscheiden');
select test.gleich((public.agenten_entscheiden(:'idee', 'zurueckholen')).status, 'offen', 'Zurueckholen');
select test.gleich((public.agenten_entscheiden(:'idee', 'freigeben', 'Bitte zuerst')).notiz, 'Bitte zuerst', 'Notiz');
select test.gleich((public.agenten_entscheiden(:'komm', 'freigeben', null, 'Wie macht ihr das zu Hause?')).text_final, 'Wie macht ihr das zu Hause?', 'geaenderter Text');
select test.gleich((public.agenten_entscheiden(:'hinw', 'freigeben')).status, 'erledigt', 'Eigene Aufgabe ist mit dem Tipp erledigt');
select test.scheitert(format($$select public.agenten_entscheiden(%L, 'quatsch')$$, (select id from public.agenten_vorschlaege where schluessel = 'a:2')), 'P0001', 'unbekannte Wahl');
reset role;

-- ------------------------------------------------ Abholen und melden
set role service_role;
select public.agent_auftraege('entwicklung', 1) as geholt \gset
select test.gleich(:'geholt'::jsonb -> 0 ->> 'notiz', 'Bitte zuerst', 'Auftrag mit Notiz');
select test.gleich((:'geholt'::jsonb -> 0 ->> 'erneut')::boolean, false, 'beim ersten Mal nicht erneut');
select test.gleich(public.agent_auftraege('entwicklung', 1), '[]'::jsonb, 'nicht zweimal vergeben');
update public.agenten_vorschlaege set geholt_am = now() - interval '21 hours' where id = :'idee';
select test.gleich((public.agent_auftraege('entwicklung', 1) -> 0 ->> 'erneut')::boolean, true, 'abgebrochener Lauf bekommt ihn wieder');
select test.gleich(public.agent_melden(:'idee', true, 'Gebaut auf claude/idee-1', 'https://github.com/lernzeit/lernzeit/pull/1'), true, 'Melden');
select test.gleich(public.agent_melden(:'idee', false, 'nochmal'), false, 'nur einmal melden');
select test.gleich(public.agent_auftraege('kommentare', 5) -> 0 ->> 'text', 'Wie macht ihr das zu Hause?', 'veroeffentlicht wird der freigegebene Text');
update public.agenten_vorschlaege set geholt_am = now() - interval '21 hours', geholt_anzahl = 3 where id = :'komm';
select test.gleich(public.agent_auftraege('kommentare', 5), '[]'::jsonb, 'nach drei Versuchen Schluss');
select test.gleich((select status from public.agenten_vorschlaege where id = :'komm'), 'fehler', 'und als Fehler sichtbar');
-- Abgelaufenes zieht sich zurueck
update public.agenten_vorschlaege set ablauf_am = now() - interval '1 hour' where schluessel = 'a:3';
select public.agent_start('abwanderung');
select test.gleich((select status from public.agenten_vorschlaege where schluessel = 'a:3'), 'zurueckgezogen', 'Ablauf');
reset role;

-- ------------------------------------------------ Bearbeiten, Auswahl, eigener Auftrag
set role service_role;
select test.gleich(public.agent_vorschlagen('{"agent":"produkt","ausfuehrung":"besitzer","art":"entscheidung","schluessel":"e:1","titel":"Automatische Freigabe"}') ->> 'grund', 'auswahl_fehlt', 'Entscheidung braucht Auswahl');
select test.gleich(public.agent_vorschlagen('{"agent":"produkt","ausfuehrung":"entwicklung","art":"entscheidung","schluessel":"e:1","titel":"Automatische Freigabe","auswahl":["bis 30 Minuten","gar nicht"],"auftrag":"Der Agent baut die gewaehlte Grenze ein. Der Text muss mindestens achtzig Zeichen lang sein, damit er gilt."}') ->> 'neu', 'true', 'Entscheidung mit Auswahl');
select test.gleich(public.agent_vorschlagen('{"agent":"produkt","ausfuehrung":"entwicklung","art":"auftrag","schluessel":"e:2","titel":"Selbst erteilt"}') ->> 'grund', 'auftraege_erteilt_nur_der_betreiber', 'Agenten erteilen sich keine Auftraege');
reset role;
select id as wahl from public.agenten_vorschlaege where schluessel = 'e:1' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :fremd, false);
select test.scheitert(format($$select public.agenten_bearbeiten(%L, 'Neu')$$, :'wahl'), '42501', 'Fremde bearbeiten nicht');
select test.scheitert($$select public.agenten_beauftragen('entwicklung', 'Baue das', 'Bitte baue etwas Schoenes')$$, '42501', 'Fremde beauftragen nicht');
select test.scheitert($$select public.agenten_abwanderung()$$, '42501', 'Fremde sehen keine Zahlen');
select set_config('request.jwt.claim.sub', :admin, false);
select test.gleich((public.agenten_bearbeiten(:'wahl', p_titel => 'Freigabe bis zu einer Grenze')).titel, 'Freigabe bis zu einer Grenze', 'Titel aendern');
select test.gleich((select auftrag <> '' from public.agenten_vorschlaege where id = :'wahl'), true, 'nicht genannte Felder bleiben');
select test.scheitert(format($$select public.agenten_entscheiden(%L, 'freigeben')$$, :'wahl'), 'P0001', 'ohne Auswahl keine Freigabe');
select test.gleich((public.agenten_entscheiden(:'wahl', 'freigeben', p_gewaehlt => 'bis 30 Minuten')).gewaehlt, 'bis 30 Minuten', 'Auswahl gespeichert');
select test.scheitert(format($$select public.agenten_bearbeiten(%L, 'Zu spaet')$$, :'wahl'), 'P0001', 'nach der Entscheidung nicht mehr aendern');
select test.gleich((public.agenten_beauftragen('social', 'Beitrag zur Zeugniszeit', 'Bitte einen Beitrag zur Zeugniszeit Ende Januar planen.')).status, 'freigegeben', 'eigener Auftrag gilt sofort');
select test.gleich(public.agenten_abwanderung() ? 'eltern_nach_stufe', true, 'Zahlen im Cockpit');
reset role;
set role service_role;
select test.gleich(public.agent_auftraege('social', 1) -> 0 ->> 'art', 'auftrag', 'Agent bekommt den eigenen Auftrag');
select test.gleich(public.agent_auftraege('entwicklung', 5) -> 0 ->> 'gewaehlt', 'bis 30 Minuten', 'Agent bekommt die Auswahl');
reset role;

-- ------------------------------------------------ Schalter
set role authenticated;
select set_config('request.jwt.claim.sub', :admin, false);
select test.gleich((public.agenten_schalten('alle', false)).an, false, 'Notaus');
reset role;
set role service_role;
select test.gleich(public.agent_start('social') ->> 'erlaubt', 'false', 'Notaus stoppt alle');
select test.gleich(public.agent_beitrag('{"schluessel":"x:1"}') ->> 'grund', 'ausgeschaltet', 'Notaus stoppt Beitraege');
reset role;
update public.agenten_schalter set an = true;

-- ------------------------------------------------ Beitraege
set role service_role;
\set gut '{"schluessel":"b:1","format":"bild","zielgruppe":"eltern","thema":"Streit ums Handy","text":"Fünf Minuten noch? Bei uns eher vierzig. Wie ist das bei euch?\\n\\nErstellt mit KI-Unterstützung. #schulkind #familie","medien":[{"url":"https://raw.githubusercontent.com/lernzeit/lernzeit/claude/social-medien/2027-01/b1/1.jpg","alt":"Karte mit dem Satz: Nur noch fünf Minuten."}],"anlass":"Test"}'
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('geplant_fuer', now() + interval '20 hours')) ->> 'neu', 'true', 'Beitrag geplant');
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('geplant_fuer', now() + interval '20 hours')) ->> 'neu', 'false', 'kein doppelter Beitrag');
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('schluessel', 'b:2', 'geplant_fuer', now() + interval '20 hours 5 minutes')) ->> 'grund', 'tag_belegt', 'ein Beitrag am Tag');
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('schluessel', 'b:3', 'geplant_fuer', now() - interval '1 hour')) ->> 'grund', 'zeitpunkt', 'nicht in der Vergangenheit');
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('schluessel', 'b:4', 'geplant_fuer', now() + interval '3 days', 'text', 'Garantiert bessere Noten mit LernZeit. Erstellt mit KI.')) ->> 'grund', 'Unbelegtes Versprechen', 'Werberegeln');
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('schluessel', 'b:5', 'geplant_fuer', now() + interval '3 days', 'text', 'Ein Beitrag ganz ohne den Hinweis.')) ->> 'grund', 'KI-Hinweis fehlt', 'KI-Hinweis');
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('schluessel', 'b:6', 'geplant_fuer', now() + interval '3 days', 'medien', '[{"url":"https://example.com/a.jpg","alt":"fremdes Bild von woanders"}]'::jsonb)) ->> 'ok', 'false', 'nur eigene Medien');
select test.gleich(public.social_text_fehler('Hol dir jetzt Premium! Erstellt mit KI.', 'jugendliche'), array['Kaufaufforderung an Kinder oder Jugendliche'], 'keine Kaufaufforderung an Jugendliche');
select test.gleich(public.social_text_fehler('Als Vater von drei Töchtern kenne ich das. Erstellt mit KI.', 'eltern'), array['Auftreten als Person'], 'keine Person');
select test.gleich(public.social_text_fehler('Danke an @lernzeit_app und @anna.k! Erstellt mit KI.', 'eltern'), array['Personen markiert'], 'keine Personen markieren');
-- TikTok: Reels und Karussells auf allen drei Kanaelen, einzelne Bilder nicht
select public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('schluessel', 'b:tt' || f, 'format', f, 'geplant_fuer', now() + make_interval(days => 4 + n::int)))
  from unnest(array['reel', 'karussell', 'bild']) with ordinality x(f, n);
select test.gleich((select string_agg(cardinality(kanaele)::text, ',' order by schluessel) from public.social_beitraege where schluessel like 'b:tt%'), '2,3,3', 'TikTok je Format');
select test.gleich(public.agent_beitrag(:'gut'::jsonb || jsonb_build_object('schluessel', 'b:yt', 'kanaele', '["youtube"]'::jsonb, 'geplant_fuer', now() + interval '9 days')) ->> 'ok', 'false', 'keine anderen Kanaele');
reset role;
delete from public.social_beitraege where schluessel like 'b:tt%';
set role service_role;
select jsonb_array_length(public.agent_beitraege_holen(30)) as n1 \gset
select test.gleich(:n1, 1, 'faelliger Beitrag');
select test.gleich((public.agent_beitraege_holen(30) -> 0 ->> 'erneut')::boolean, true, 'zweites Holen nur mit Hinweis');
select id as beitrag from public.social_beitraege where schluessel = 'b:1' \gset
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :fremd, false);
select test.scheitert(format($$select public.social_stoppen(%L, true)$$, :'beitrag'), '42501', 'Fremde stoppen nicht');
select set_config('request.jwt.claim.sub', :admin, false);
select test.gleich((public.social_stoppen(:'beitrag', true)).status, 'gestoppt', 'Stoppen');
select test.gleich((public.social_stoppen(:'beitrag', false)).status, 'geplant', 'doch veroeffentlichen');
select test.gleich((public.social_bearbeiten(:'beitrag', 'Neuer Text vom Betreiber. Erstellt mit KI-Unterstützung.')).text, 'Neuer Text vom Betreiber. Erstellt mit KI-Unterstützung.', 'Text aendern');
select test.scheitert(format($$select public.social_bearbeiten(%L, 'Text ohne den noetigen Hinweis')$$, :'beitrag'), 'P0001', 'Regeln gelten auch beim Bearbeiten');
select test.scheitert(format($$select public.social_bearbeiten(%L, null, now() - interval '1 hour')$$, :'beitrag'), 'P0001', 'nicht in die Vergangenheit');
reset role;
-- verpasster Beitrag rueckt auf den naechsten freien Tag
insert into public.social_beitraege (schluessel, format, zielgruppe, thema, text, medien, geplant_fuer)
  values ('b:verpasst', 'bild', 'eltern', 'Verpasst', 'Dieser Beitrag wurde verpasst.', '[{"url":"https://x.de/1.jpg"}]', now() - interval '26 hours');
set role service_role;
select public.agent_beitraege_holen(1);
reset role;
select test.gleich((select status || ' ' || (geplant_fuer > now())::text from public.social_beitraege where schluessel = 'b:verpasst'), 'geplant true', 'verpasster Beitrag wird neu geplant');
select test.gleich((select count(distinct (geplant_fuer at time zone 'Europe/Berlin')::date) from public.social_beitraege where status = 'geplant'), 2::bigint, 'weiter ein Beitrag je Tag');
delete from public.social_beitraege where schluessel = 'b:verpasst';
set role service_role;
select test.gleich(public.agent_beitrag_melden(:'beitrag', '{"status":"uebergeben","buffer_ids":{"facebook":"f1","instagram":"i1"}}'), true, 'uebergeben');
select test.gleich(public.agent_beitraege_holen(30), '[]'::jsonb, 'nicht zweimal uebergeben');
select test.gleich(public.agent_beitrag_melden(:'beitrag', '{"status":"geplant"}'), false, 'nicht zurueck auf geplant');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :admin, false);
select test.scheitert(format($$select public.social_stoppen(%L, true)$$, :'beitrag'), 'P0001', 'nach der Uebergabe nur in Buffer');
reset role;
set role service_role;
select test.gleich(public.agent_beitrag_melden(:'beitrag', '{"status":"gepostet","links":{"instagram":"https://www.instagram.com/p/x/"},"kennzahlen":{"reichweite":120}}'), true, 'gepostet');
select test.gleich((select kennzahlen ->> 'reichweite' from public.social_beitraege where id = :'beitrag'), '120', 'Kennzahlen');
select test.gleich(public.agent_trend('{"kanal":"instagram","zielgruppe":"eltern","thema":"Hausaufgaben-Alltag als Sketch"}'), true, 'Trend');
select test.gleich(public.agent_trend('{"kanal":"instagram","zielgruppe":"eltern","thema":"Hausaufgaben-Alltag als Sketch"}'), false, 'Trend nicht doppelt');
reset role;

-- ------------------------------------------------ Abwanderung
create function test.familie(nr int, alter_tage int, hinweis boolean, verbunden int, gelernt int, beantragt int) returns uuid language plpgsql as $fn$
declare e uuid := ('00000000-0000-0000-0001-' || lpad(nr::text, 12, '0'))::uuid; k uuid := ('00000000-0000-0000-0002-' || lpad(nr::text, 12, '0'))::uuid;
begin
  insert into auth.users values (e, 'e' || nr || '@example.org', now(), case when hinweis then '{"nachfrage_hinweis":"2026-12-29"}' else '{}' end::jsonb);
  insert into public.profiles (id, name, role, created_at, last_platform) values (e, 'E' || nr, 'parent', now() - make_interval(days => alter_tage), 'ios');
  if verbunden is not null then
    insert into public.profiles (id, name, role, created_at) values (k, 'K' || nr, 'child', now() - make_interval(days => verbunden));
    insert into public.parent_child_relationships (parent_id, child_id, created_at) values (e, k, now() - make_interval(days => verbunden));
  end if;
  if gelernt is not null then insert into public.game_sessions (user_id, created_at) values (k, now() - make_interval(days => gelernt)); end if;
  if beantragt is not null then insert into public.screen_time_requests (child_id, parent_id, created_at) values (k, e, now() - make_interval(days => beantragt)); end if;
  return e;
end $fn$;
select test.familie(1, 13, true, null, null, null) as ohne_kind \gset
select test.familie(2, 13, false, null, null, null) as ohne_hinweis \gset
select test.familie(3, 5, true, null, null, null) as zu_frueh \gset
select test.familie(4, 12, true, 10, null, null) as nicht_gelernt \gset
select test.familie(5, 20, true, 19, 9, null) as nicht_beantragt \gset
select test.familie(6, 40, true, 39, 20, 21) as aufgehoert \gset
select test.familie(7, 40, true, 39, 2, 3) as aktiv \gset
select test.familie(8, 90, true, null, null, null) as zu_alt \gset
select test.familie(9, 13, true, null, null, null) as testkonto \gset
select test.familie(10, 13, true, null, null, null) as gerade_mail \gset
insert into public.admin_testkonten values (:'testkonto');
insert into public.service_mail_versand (user_id, art, created_at) values (:'gerade_mail', 'einrichtung', now() - interval '1 day');
set role service_role;
select test.gleich((select jsonb_object_agg(user_id, stufe) from public.nachfrage_auswahl()),
  jsonb_build_object(:'ohne_kind', 'ohne_kind', :'nicht_gelernt', 'nicht_gelernt', :'nicht_beantragt', 'nicht_beantragt', :'aufgehoert', 'aufgehoert'), 'genau diese vier');
insert into public.nachfrage_versand (user_id, stufe, status) values (:'ohne_kind', 'ohne_kind', 'gesendet');
select test.gleich((select count(*) from public.nachfrage_auswahl()), 3::bigint, 'nur eine Mail je Konto');
select test.gleich((public.agent_abwanderung(current_date - 100) -> 'eltern_nach_stufe' ->> 'ohne_kind')::int, 5, 'Zahlen ohne Testkonten');
select test.gleich(public.agent_abwanderung(current_date - 100)::text ~ '@', false, 'keine Adressen in den Zahlen');
select test.gleich(public.agent_nachfrage_antwort('kind_will_nicht'), true, 'Grund zaehlen');
select test.scheitert($$select public.agent_nachfrage_antwort('egal')$$, '23514', 'nur feste Gruende');
reset role;

-- ------------------------------------------------ Tageszahlen
insert into public.subscriptions (user_id, status, store_produkt) values (:'aktiv', 'active', 'x.yearly'), (:'testkonto', 'active', 'x.monthly');
insert into public.analytics_events (event_name, anonymous_id, platform, properties) values
  ('page_view', 'g1', 'web', '{}'), ('page_view', 'g1', 'web', '{}'), ('page_view', 'g2', 'web', '{}'),
  ('sign_up_error', 'g1', 'web', '{"fehler":"benutzername_vergeben"}'), ('sign_up_error', 'g1', 'web', '{"fehler":"benutzername_vergeben"}');
insert into public.analytics_events (event_name, anonymous_id, platform, created_at) values ('page_view', 'g3', 'web', now() - interval '9 days');
set role authenticated;
select test.scheitert($$select public.agent_lage()$$, '42501', 'Lage nicht ueber die App');
reset role;
set role service_role;
select test.gleich(public.agent_lage() -> 'abos' ->> 'aktiv', '1', 'Abos ohne Testkonten');
select test.gleich(public.agent_lage() -> 'website_besucher', '[2, 1]'::jsonb, 'Besucher je Woche, jede Person einmal');
select test.gleich(public.agent_lage() -> 'anmeldefehler_14_tage' -> 0, '{"fehler": "benutzername_vergeben", "anzahl": 2, "personen": 1}'::jsonb, 'Fehler mit Anzahl und Personen');
reset role;
-- ------------------------------------------------ Suchzahlen
insert into public.suchzahlen (quelle, von, bis, daten, erstellt_am) values ('hand', '2026-10-01', '2026-12-31', '{"n":1}', now() - interval '1 day'), ('auto', '2026-12-01', '2026-12-28', '{"n":2}', now());
set role authenticated;
select test.scheitert($$select public.agent_suche()$$, '42501', 'Suchzahlen nicht ueber die App');
select test.scheitert($$select * from public.suchzahlen$$, '42501', 'Tabelle Suchzahlen gesperrt');
reset role;
set role service_role;
select test.gleich(public.agent_suche() -> 0 -> 'daten' ->> 'n', '2', 'Neuester Stand zuerst');
select test.gleich(jsonb_array_length(public.agent_suche(5)), 2, 'Mehrere Staende');
reset role;
-- ------------------------------------------------ Sofortstart
create schema if not exists vault; create schema if not exists net;
create table if not exists vault.decrypted_secrets (name text, decrypted_secret text);
create table if not exists net._http_response (id bigint, status_code int);
create table if not exists net.rufe (id bigint generated always as identity, url text, headers jsonb, body jsonb);
create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.rufe (url, headers, body) values (url, headers, body) returning id $$;
update public.agenten_vorschlaege set status = 'erledigt', erledigt_am = now() where status in ('freigegeben', 'in_arbeit');
update public.agenten_laeufe set status = 'ok', beendet_am = now() where status = 'laeuft';
update public.agenten_schalter set an = true;
insert into public.agenten_vorschlaege (agent, ausfuehrung, art, schluessel, titel, auftrag, status, entschieden_am) values ('social', 'social', 'auftrag', 'eigen:sofort', 'Sofort', 'Bitte erledigen.', 'freigegeben', now());
insert into vault.decrypted_secrets values ('agent_start', ' geheim ');
select test.gleich(public.agenten_wecken(), 0, 'Zwei Minuten Bedenkzeit');
update public.agenten_vorschlaege set entschieden_am = now() - interval '3 minutes' where schluessel = 'eigen:sofort';
update public.agenten_schalter set an = false where agent = 'social';
select test.gleich(public.agenten_wecken(), 0, 'Ausgeschalteter Agent startet nicht');
update public.agenten_schalter set an = true where agent = 'social';
select test.gleich(public.agenten_wecken(), 1, 'Aufgabe wartet: Start');
select test.gleich((select headers ->> 'Authorization' from net.rufe), 'Bearer geheim', 'Token geht mit');
select test.gleich((select body ->> 'text' from net.rufe), 'social', 'Agent steht im Aufruf');
select test.gleich(public.agenten_wecken(), 0, 'Kein zweiter Start, solange unklar ist, ob er lief');
select test.gleich((public.agent_start('social') ->> 'nur_auftraege'), 'true', 'Sofortlauf erkannt');
update public.agenten_start set gestartet_am = now() - interval '10 minutes' where agent = 'social';
select test.gleich(public.agenten_wecken(), 0, 'Laeuft schon');
update public.agenten_laeufe set status = 'ok', beendet_am = now() where status = 'laeuft';
select test.gleich(public.agenten_wecken(), 1, 'Aufgabe noch da: naechster Lauf');
select public.agent_start('social'); update public.agenten_laeufe set status = 'ok' where status = 'laeuft';
select test.gleich((public.agent_start('social') ->> 'nur_auftraege'), 'false', 'Danach wieder ein normaler Lauf');
update public.agenten_laeufe set status = 'ok' where status = 'laeuft';
update public.agenten_start set gestartet_am = now() - interval '2 hours', anzahl = hoechstens_am_tag where agent = 'social';
select test.gleich(public.agenten_wecken(), 0, 'Tagesgrenze');
insert into net._http_response select anfrage, 401 from public.agenten_start where agent = 'social';
select public.agenten_wecken();
select test.gleich((select count(*)::int from public.agenten_vorschlaege where schluessel like 'hinweis:start-social-%'), 1, 'Abgelehntes Token wird gemeldet');
insert into public.agenten_vorschlaege (agent, ausfuehrung, art, schluessel, titel, auftrag, status, entschieden_am) values ('kommentare', 'kommentare', 'auftrag', 'eigen:pc', 'Am PC erledigen', 'Bitte erledigen.', 'freigegeben', now() - interval '1 hour');
select test.gleich(public.agenten_wecken(), 0, 'Grenze 0: Kommentare startet nie sofort');
set role authenticated;
select test.scheitert($$select public.agenten_wecken()$$, '42501', 'Wecken nicht ueber die App');
select test.scheitert($$select * from public.agenten_start$$, '42501', 'Starttabelle gesperrt');
reset role;
\echo ALLE TESTS BESTANDEN
