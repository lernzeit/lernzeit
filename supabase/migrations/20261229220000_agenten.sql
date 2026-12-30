-- LernZeit-Agenten: Vorschlaege, Freigaben, Laeufe und Schalter (29.12.2026).
--
-- Ablauf: Ein Agent (geplante Claude-Aufgabe, arbeitet ueber den Supabase-Connector) legt einen Vorschlag an.
-- Der Betreiber entscheidet im Cockpit (LernZeit -> Agenten). Der zustaendige Agent holt nur Freigegebenes ab
-- und meldet das Ergebnis. Beitraege fuer Facebook und Instagram: 20261229221000_social.sql.
--
-- Rechte: Lesen nur Admins (RLS). Geschrieben wird nur ueber Funktionen:
--   agenten_*  fuer den Betreiber (prueft die Admin-Rolle)
--   agent_*    fuer die Agenten (nur Service-Rolle bzw. Datenbankzugang, nie ueber die App)

create table public.agenten_schalter (
  agent text primary key check (agent in ('alle', 'produkt', 'entwicklung', 'social', 'kommentare', 'abwanderung')),
  name text not null,
  aufgabe text not null default '',
  an boolean not null default true,
  geaendert_am timestamptz not null default now()
);
insert into public.agenten_schalter (agent, name, aufgabe) values
  ('alle', 'Alle LernZeit-Agenten', 'Notausschalter für alle Agenten und das automatische Posten.'),
  ('produkt', 'Produkt und Vertrieb', 'Wertet täglich Zahlen, Rückmeldungen und Markt aus und schlägt Verbesserungen vor.'),
  ('entwicklung', 'Entwicklung', 'Baut nachts, was du freigegeben hast, und stellt die Monatsausgabe zusammen.'),
  ('social', 'Social Media', 'Sucht, was gerade gut läuft, erstellt Beiträge und plant sie für Facebook und Instagram ein.'),
  ('kommentare', 'Kommentare und Nachrichten', 'Schlägt Antworten und Kommentare vor und veröffentlicht sie nach deiner Freigabe.'),
  ('abwanderung', 'Abwanderung', 'Findet Konten, die stecken geblieben sind, und fragt Eltern, was gefehlt hat.');

create table public.agenten_laeufe (
  id uuid primary key default gen_random_uuid(),
  agent text not null references public.agenten_schalter (agent),
  begonnen_am timestamptz not null default now(),
  beendet_am timestamptz,
  status text not null default 'laeuft' check (status in ('laeuft', 'ok', 'fehler', 'gestoppt')),
  bericht text not null default '' check (char_length(bericht) <= 4000)
);
create index agenten_laeufe_agent on public.agenten_laeufe (agent, begonnen_am desc);

create table public.agenten_vorschlaege (
  id uuid primary key default gen_random_uuid(),
  -- Wer schlaegt vor, wer fuehrt nach der Freigabe aus ('besitzer' = der Betreiber selbst).
  agent text not null references public.agenten_schalter (agent),
  ausfuehrung text not null check (ausfuehrung in ('produkt', 'entwicklung', 'social', 'kommentare', 'abwanderung', 'besitzer')),
  -- idee = Vorschlag zum Bauen, entscheidung = Frage mit Auswahl, auftrag = vom Betreiber selbst erteilt,
  -- ausgabe = Monatsausgabe, hinweis = nur zur Kenntnis bzw. selbst zu erledigen.
  art text not null check (art in ('idee', 'entscheidung', 'auftrag', 'kommentar', 'antwort', 'profil', 'ausgabe', 'hinweis')),
  -- Eindeutig, damit ein wiederholter Lauf nichts doppelt anlegt.
  schluessel text not null unique check (schluessel ~ '^[a-z0-9][a-z0-9:_.-]{2,199}$'),
  titel text not null check (char_length(btrim(titel)) between 3 and 160),
  kurz text not null default '' check (char_length(kurz) <= 800),
  -- Text, den der Betreiber vor der Freigabe aendern darf (Kommentar, Antwort, Profiltext).
  entwurf text check (char_length(entwurf) <= 2200),
  -- Antworten zur Wahl, wenn Ja oder Nein nicht reicht.
  auswahl text[] check (cardinality(auswahl) between 2 and 5),
  gewaehlt text,
  -- Weitere Angaben fuer die Anzeige: [{"name": "...", "wert": "..."}]
  angaben jsonb not null default '[]'::jsonb check (jsonb_typeof(angaben) = 'array'),
  -- Vollstaendiger Auftrag fuer den ausfuehrenden Agenten.
  auftrag text not null default '' check (char_length(auftrag) <= 20000),
  link text check (link ~ '^https://[^\s<>"'']{4,}$' and char_length(link) <= 500),
  wichtig smallint not null default 2 check (wichtig between 1 and 3),
  aufwand text check (aufwand in ('klein', 'mittel', 'gross')),
  status text not null default 'offen'
    check (status in ('offen', 'freigegeben', 'in_arbeit', 'erledigt', 'abgelehnt', 'fehler', 'zurueckgezogen')),
  notiz text check (char_length(notiz) <= 2000),
  text_final text check (char_length(text_final) <= 2200),
  entschieden_am timestamptz,
  geholt_am timestamptz,
  geholt_anzahl smallint not null default 0,
  ergebnis text check (char_length(ergebnis) <= 2000),
  ergebnis_link text check (ergebnis_link ~ '^https://[^\s<>"'']{4,}$' and char_length(ergebnis_link) <= 500),
  erledigt_am timestamptz,
  -- Danach zieht sich der Vorschlag selbst zurueck (z. B. Kommentar unter einem alten Beitrag).
  ablauf_am timestamptz,
  bearbeitet_am timestamptz,
  erstellt_am timestamptz not null default now()
);
create index agenten_vorschlaege_status on public.agenten_vorschlaege (status, erstellt_am desc);

-- ---------------------------------------------------------------- Rechte

do $$
declare t text;
begin
  foreach t in array array['agenten_schalter', 'agenten_laeufe', 'agenten_vorschlaege'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('create policy nur_admin_lesen on public.%I for select to authenticated using (public.has_role(auth.uid(), ''admin''::public.app_role))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- Betreiber (Cockpit)

create function public.agenten_entscheiden(p_id uuid, p_wahl text, p_notiz text default null, p_text text default null, p_gewaehlt text default null)
returns public.agenten_vorschlaege
language plpgsql security definer set search_path = ''
as $fn$
declare
  v public.agenten_vorschlaege;
  v_text text := nullif(btrim(p_text), '');
  v_notiz text := nullif(btrim(p_notiz), '');
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
  select * into v from public.agenten_vorschlaege where id = p_id for update;
  if not found then
    raise exception 'Vorschlag nicht gefunden' using errcode = 'P0002';
  end if;

  if p_wahl = 'zurueckholen' then
    if v.status not in ('freigegeben', 'abgelehnt', 'fehler') then
      raise exception 'Zurückholen geht nicht mehr' using errcode = 'P0001';
    end if;
    update public.agenten_vorschlaege
       set status = 'offen', entschieden_am = null, text_final = null, gewaehlt = null, geholt_am = null, geholt_anzahl = 0
     where id = p_id returning * into v;
    return v;
  end if;

  if v.status <> 'offen' then
    raise exception 'Schon entschieden' using errcode = 'P0001';
  end if;

  if p_wahl = 'freigeben' then
    if v.auswahl is not null and not coalesce(p_gewaehlt = any (v.auswahl), false) then
      raise exception 'Bitte eine Antwort wählen' using errcode = 'P0001';
    end if;
    -- Was der Betreiber selbst erledigt, ist mit seinem Tipp abgeschlossen.
    update public.agenten_vorschlaege
       set status = case when ausfuehrung = 'besitzer' then 'erledigt' else 'freigegeben' end,
           text_final = case when entwurf is null then null else coalesce(v_text, entwurf) end,
           gewaehlt = case when auswahl is null then null else p_gewaehlt end,
           notiz = v_notiz, entschieden_am = now(),
           erledigt_am = case when ausfuehrung = 'besitzer' then now() end
     where id = p_id returning * into v;
  elsif p_wahl = 'ablehnen' then
    update public.agenten_vorschlaege
       set status = 'abgelehnt', notiz = v_notiz, entschieden_am = now()
     where id = p_id returning * into v;
  else
    raise exception 'Unbekannte Wahl' using errcode = 'P0001';
  end if;
  return v;
end $fn$;

-- Karte aendern, solange sie offen ist. Weggelassene Werte (null) bleiben.
create function public.agenten_bearbeiten(p_id uuid, p_titel text default null, p_kurz text default null, p_entwurf text default null,
  p_auftrag text default null, p_wichtig smallint default null)
returns public.agenten_vorschlaege
language plpgsql security definer set search_path = ''
as $fn$
declare v public.agenten_vorschlaege;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
  update public.agenten_vorschlaege
     set titel = coalesce(nullif(btrim(p_titel), ''), titel), kurz = coalesce(btrim(p_kurz), kurz),
         entwurf = case when entwurf is null then null else coalesce(nullif(btrim(p_entwurf), ''), entwurf) end,
         auftrag = coalesce(btrim(p_auftrag), auftrag), wichtig = coalesce(p_wichtig, wichtig), bearbeitet_am = now()
   where id = p_id and status = 'offen' returning * into v;
  if not found then
    raise exception 'Nur offene Karten lassen sich ändern' using errcode = 'P0001';
  end if;
  return v;
end $fn$;

-- Eigener Auftrag des Betreibers: ist mit dem Absenden freigegeben.
create function public.agenten_beauftragen(p_agent text, p_titel text, p_auftrag text)
returns public.agenten_vorschlaege
language plpgsql security definer set search_path = ''
as $fn$
declare v public.agenten_vorschlaege;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
  if coalesce(p_agent, '') not in ('produkt', 'entwicklung', 'social', 'kommentare', 'abwanderung') or char_length(btrim(coalesce(p_auftrag, ''))) < 10 then
    raise exception 'Agent oder Auftrag fehlt' using errcode = 'P0001';
  end if;
  insert into public.agenten_vorschlaege (agent, ausfuehrung, art, schluessel, titel, auftrag, wichtig, status, entschieden_am)
  values (p_agent, p_agent, 'auftrag', 'eigen:' || gen_random_uuid(), btrim(p_titel), btrim(p_auftrag), 1, 'freigegeben', now())
  returning * into v;
  return v;
end $fn$;

create function public.agenten_schalten(p_agent text, p_an boolean)
returns public.agenten_schalter
language plpgsql security definer set search_path = ''
as $fn$
declare s public.agenten_schalter;
begin
  if not public.has_role(auth.uid(), 'admin'::public.app_role) then
    raise exception 'Nur für Admins' using errcode = '42501';
  end if;
  update public.agenten_schalter set an = p_an, geaendert_am = now()
   where agent = p_agent and p_an is not null returning * into s;
  if not found then
    raise exception 'Unbekannter Agent' using errcode = 'P0001';
  end if;
  return s;
end $fn$;

-- ---------------------------------------------------------------- Agenten

create function public.agent_erlaubt(p_agent text) returns boolean
language sql stable security definer set search_path = ''
as $fn$
  select coalesce(bool_and(an), false) and count(*) = 2
    from public.agenten_schalter where agent in ('alle', p_agent) and p_agent <> 'alle'
$fn$;

-- Beginn eines Laufs: Schalter pruefen, Abgelaufenes zurueckziehen, Gedaechtnis liefern.
create function public.agent_start(p_agent text) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_lauf uuid;
begin
  if not exists (select 1 from public.agenten_schalter where agent = p_agent and agent <> 'alle') then
    raise exception 'Unbekannter Agent: %', p_agent;
  end if;
  update public.agenten_vorschlaege set status = 'zurueckgezogen', erledigt_am = now()
   where status in ('offen', 'freigegeben') and ablauf_am < now();
  -- Abgebrochene Laeufe nicht ewig als laufend zeigen.
  update public.agenten_laeufe set status = 'fehler', beendet_am = now(), bericht = 'Lauf ohne Abschluss beendet.'
   where status = 'laeuft' and begonnen_am < now() - interval '6 hours';
  delete from public.agenten_laeufe where begonnen_am < now() - interval '180 days';

  if not public.agent_erlaubt(p_agent) then
    insert into public.agenten_laeufe (agent, status, beendet_am, bericht)
    values (p_agent, 'gestoppt', now(), 'Ausgeschaltet.') returning id into v_lauf;
    return jsonb_build_object('erlaubt', false, 'grund', 'ausgeschaltet', 'lauf', v_lauf);
  end if;

  insert into public.agenten_laeufe (agent) values (p_agent) returning id into v_lauf;
  return jsonb_build_object(
    'erlaubt', true,
    'lauf', v_lauf,
    'jetzt', to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD"T"HH24:MI'),
    'wochentag', extract(isodow from now() at time zone 'Europe/Berlin'),
    'freigegeben', (select count(*) from public.agenten_vorschlaege where ausfuehrung = p_agent and status = 'freigegeben'),
    'offen', coalesce((select jsonb_agg(jsonb_build_object('schluessel', schluessel, 'titel', titel) order by erstellt_am)
                 from public.agenten_vorschlaege where agent = p_agent and status in ('offen', 'freigegeben', 'in_arbeit')), '[]'::jsonb),
    'abgelehnt', coalesce((select jsonb_agg(jsonb_build_object('titel', x.titel, 'notiz', x.notiz))
                 from (select titel, notiz from public.agenten_vorschlaege where agent = p_agent and status = 'abgelehnt'
                        order by entschieden_am desc limit 30) x), '[]'::jsonb),
    'erledigt', coalesce((select jsonb_agg(jsonb_build_object('titel', x.titel, 'gewaehlt', x.gewaehlt, 'notiz', x.notiz, 'ergebnis', x.ergebnis, 'am', x.erledigt_am::date))
                 from (select titel, gewaehlt, notiz, ergebnis, erledigt_am from public.agenten_vorschlaege where agent = p_agent and status = 'erledigt'
                        order by erledigt_am desc limit 30) x), '[]'::jsonb),
    'letzter_bericht', (select bericht from public.agenten_laeufe where agent = p_agent and status = 'ok' order by begonnen_am desc limit 1)
  );
end $fn$;

-- Vorschlag anlegen. Antwort: {"ok": true, "id": …, "neu": true|false} oder {"ok": false, "grund": …}.
create function public.agent_vorschlagen(p jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_agent text := p ->> 'agent';
  v_id uuid;
  v_offen int;
  v_grenze int;
  v_unbekannt text;
begin
  if jsonb_typeof(p) is distinct from 'object' then
    return jsonb_build_object('ok', false, 'grund', 'kein_objekt');
  end if;
  select string_agg(k, ', ') into v_unbekannt from jsonb_object_keys(p) k
   where k not in ('agent', 'ausfuehrung', 'art', 'schluessel', 'titel', 'kurz', 'entwurf', 'angaben', 'auswahl', 'auftrag', 'link', 'wichtig', 'aufwand', 'ablauf_tage');
  if v_unbekannt is not null then
    return jsonb_build_object('ok', false, 'grund', 'unbekannte_felder: ' || v_unbekannt);
  end if;
  if not public.agent_erlaubt(v_agent) then
    return jsonb_build_object('ok', false, 'grund', 'ausgeschaltet');
  end if;
  select id into v_id from public.agenten_vorschlaege where schluessel = p ->> 'schluessel';
  if found then
    return jsonb_build_object('ok', true, 'id', v_id, 'neu', false);
  end if;
  -- Lieber wenige gute Vorschlaege: Wer zu viele offene hat, wartet auf Entscheidungen.
  v_grenze := case v_agent when 'kommentare' then 10 when 'produkt' then 6 else 4 end;
  select count(*) into v_offen from public.agenten_vorschlaege where agent = v_agent and status = 'offen';
  if v_offen >= v_grenze then
    return jsonb_build_object('ok', false, 'grund', 'zu_viele_offene', 'offen', v_offen);
  end if;
  if p ->> 'art' = 'auftrag' then
    return jsonb_build_object('ok', false, 'grund', 'auftraege_erteilt_nur_der_betreiber');
  end if;
  if p ->> 'art' = 'entscheidung' and jsonb_typeof(p -> 'auswahl') is distinct from 'array' then
    return jsonb_build_object('ok', false, 'grund', 'auswahl_fehlt');
  end if;
  -- Veroeffentlicht wird nur Text, den der Betreiber gesehen hat.
  if (p ->> 'art') in ('kommentar', 'antwort', 'profil') and nullif(btrim(p ->> 'entwurf'), '') is null then
    return jsonb_build_object('ok', false, 'grund', 'entwurf_fehlt');
  end if;
  if p ->> 'ausfuehrung' = 'entwicklung' and char_length(coalesce(p ->> 'auftrag', '')) < 80 then
    return jsonb_build_object('ok', false, 'grund', 'auftrag_fehlt');
  end if;

  insert into public.agenten_vorschlaege
    (agent, ausfuehrung, art, schluessel, titel, kurz, entwurf, angaben, auswahl, auftrag, link, wichtig, aufwand, ablauf_am)
  values (
    v_agent, p ->> 'ausfuehrung', p ->> 'art', p ->> 'schluessel', btrim(p ->> 'titel'), coalesce(btrim(p ->> 'kurz'), ''),
    nullif(btrim(p ->> 'entwurf'), ''), coalesce(p -> 'angaben', '[]'::jsonb),
    case when jsonb_typeof(p -> 'auswahl') = 'array' then array(select jsonb_array_elements_text(p -> 'auswahl')) end,
    coalesce(p ->> 'auftrag', ''), p ->> 'link',
    coalesce((p ->> 'wichtig')::smallint, 2), p ->> 'aufwand',
    case when (p ->> 'ablauf_tage')::int between 1 and 60 then now() + make_interval(days => (p ->> 'ablauf_tage')::int) end
  ) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'neu', true);
exception
  when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range or foreign_key_violation then
    return jsonb_build_object('ok', false, 'grund', 'ungueltig: ' || left(sqlerrm, 200));
end $fn$;

-- Freigegebenes abholen: Nur wer den Wechsel gewinnt, bekommt den Auftrag. Ein abgebrochener Lauf bekommt ihn
-- hoechstens zweimal wieder (erneut = true: erst nachsehen, ob schon etwas geschehen ist).
create function public.agent_auftraege(p_agent text, p_hoechstens int default 1) returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_aus jsonb;
begin
  if not public.agent_erlaubt(p_agent) then
    return '[]'::jsonb;
  end if;
  update public.agenten_vorschlaege
     set status = 'fehler', ergebnis = 'Mehrfach begonnen und nicht abgeschlossen.', erledigt_am = now()
   where ausfuehrung = p_agent and status = 'in_arbeit' and geholt_am < now() - interval '20 hours' and geholt_anzahl >= 3;
  with wahl as (
    select id, status = 'in_arbeit' as erneut from public.agenten_vorschlaege
     where ausfuehrung = p_agent
       and (status = 'freigegeben' or (status = 'in_arbeit' and geholt_am < now() - interval '20 hours'))
     order by wichtig, entschieden_am
     limit greatest(0, least(coalesce(p_hoechstens, 1), 20))
     for update skip locked
  ), geholt as (
    update public.agenten_vorschlaege v
       set status = 'in_arbeit', geholt_am = now(), geholt_anzahl = v.geholt_anzahl + 1
      from wahl where v.id = wahl.id
    returning v.*, wahl.erneut
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'art', art, 'titel', titel, 'kurz', kurz, 'auftrag', auftrag, 'angaben', angaben, 'link', link,
      'text', text_final, 'gewaehlt', gewaehlt, 'notiz', notiz, 'erneut', erneut) order by wichtig, entschieden_am), '[]'::jsonb)
    into v_aus from geholt;
  return v_aus;
end $fn$;

create function public.agent_melden(p_id uuid, p_ok boolean, p_ergebnis text, p_link text default null) returns boolean
language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.agenten_vorschlaege
     set status = case when p_ok then 'erledigt' else 'fehler' end,
         ergebnis = left(coalesce(p_ergebnis, ''), 2000), ergebnis_link = p_link, erledigt_am = now()
   where id = p_id and status = 'in_arbeit';
  return found;
end $fn$;

create function public.agent_ende(p_lauf uuid, p_ok boolean, p_bericht text) returns boolean
language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.agenten_laeufe
     set status = case when p_ok then 'ok' else 'fehler' end, beendet_am = now(), bericht = left(coalesce(p_bericht, ''), 4000)
   where id = p_lauf and status = 'laeuft';
  return found;
end $fn$;

-- SECURITY-DEFINER-Funktionen sind sonst ueber /rest/v1/rpc fuer alle aufrufbar.
revoke execute on function public.agent_erlaubt(text), public.agent_start(text), public.agent_vorschlagen(jsonb),
  public.agent_auftraege(text, int), public.agent_melden(uuid, boolean, text, text), public.agent_ende(uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.agent_erlaubt(text), public.agent_start(text), public.agent_vorschlagen(jsonb),
  public.agent_auftraege(text, int), public.agent_melden(uuid, boolean, text, text), public.agent_ende(uuid, boolean, text)
  to service_role;
revoke execute on function public.agenten_entscheiden(uuid, text, text, text, text), public.agenten_schalten(text, boolean),
  public.agenten_bearbeiten(uuid, text, text, text, text, smallint), public.agenten_beauftragen(text, text, text) from public, anon;
grant execute on function public.agenten_entscheiden(uuid, text, text, text, text), public.agenten_schalten(text, boolean),
  public.agenten_bearbeiten(uuid, text, text, text, text, smallint), public.agenten_beauftragen(text, text, text) to authenticated;
