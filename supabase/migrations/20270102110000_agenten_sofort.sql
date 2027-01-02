-- Agenten sofort starten, wenn eine freigegebene Aufgabe auf sie wartet (Wunsch des Betreibers, 02.01.2027).
-- Alle zwei Minuten sieht agenten_wecken() nach und ruft die geplante Claude-Aufgabe ueber ihren API-Ausloeser auf.
-- Je Agent liegt im Vault ein eigenes Token, Name agent_start_<agent>; es kann nur diese eine Aufgabe starten.
-- Ohne Token bleibt es beim festen Zeitplan.
create table public.agenten_start (
  agent text primary key references public.agenten_schalter (agent),
  adresse text not null check (adresse ~ '^https://api\.anthropic\.com/v1/claude_code/routines/trig_[A-Za-z0-9]+/fire$'),
  hoechstens_am_tag int not null default 6 check (hoechstens_am_tag between 0 and 24),
  gestartet_am timestamptz,
  tag date,
  anzahl int not null default 0,
  anfrage bigint,
  /** Vom Agenten bei agent_start gesehen: Dieser Lauf erledigt nur Auftraege. */
  gesehen boolean not null default true
);
alter table public.agenten_start enable row level security;
revoke all on public.agenten_start from public, anon, authenticated, service_role;

insert into public.agenten_start (agent, adresse, hoechstens_am_tag) values
  ('entwicklung', 'https://api.anthropic.com/v1/claude_code/routines/trig_01LUNyXSXtZWmSKCJTCXXqoW/fire', 10),
  ('produkt', 'https://api.anthropic.com/v1/claude_code/routines/trig_015qZ7qHqRQztaY1f4M2ssWd/fire', 6),
  ('social', 'https://api.anthropic.com/v1/claude_code/routines/trig_01E582AwJNR19J1iXbiiwqY1/fire', 6),
  ('kommentare', 'https://api.anthropic.com/v1/claude_code/routines/trig_01V6THKE5QPin6VhEjvQ3QMF/fire', 4),
  ('abwanderung', 'https://api.anthropic.com/v1/claude_code/routines/trig_01Fju44B2Tgx7Y8ciptwqN6U/fire', 4);

create function public.agenten_wecken() returns int
language plpgsql security definer set search_path = ''
as $fn$
declare
  r record;
  v_token text;
  v_status int;
  v_n int := 0;
  v_heute date := (now() at time zone 'Europe/Berlin')::date;
begin
  for r in select * from public.agenten_start order by agent for update skip locked loop
    -- Ergebnis des letzten Starts: Hat Claude ihn abgelehnt, erfaehrt es der Betreiber, einmal am Tag.
    if r.anfrage is not null then
      select status_code into v_status from net._http_response where id = r.anfrage;
      if found then
        update public.agenten_start set anfrage = null where agent = r.agent;
        if coalesce(v_status, 0) in (400, 401, 403, 404) then
          insert into public.agenten_vorschlaege (agent, ausfuehrung, art, schluessel, titel, kurz, wichtig, ablauf_am)
          values (r.agent, 'besitzer', 'hinweis', 'hinweis:start-' || r.agent || '-' || v_heute, 'Sofortstart klappt nicht: ' || (select name from public.agenten_schalter s where s.agent = r.agent),
            'Claude hat den Start abgelehnt (Fehler ' || v_status || '). Erzeuge bei der geplanten Aufgabe ein neues Token und ersetze es in Supabase im Vault unter agent_start_' || r.agent || '. Bis dahin gilt der feste Zeitplan.', 2, now() + interval '7 days')
          on conflict (schluessel) do nothing;
        end if;
      end if;
    end if;

    continue when not public.agent_erlaubt(r.agent);
    -- Zwei Minuten Bedenkzeit, damit „Rückgängig“ noch greift und mehrere Freigaben einen Lauf ergeben.
    continue when not exists (select 1 from public.agenten_vorschlaege where ausfuehrung = r.agent and status = 'freigegeben' and entschieden_am < now() - interval '2 minutes');
    continue when exists (select 1 from public.agenten_laeufe where agent = r.agent and status = 'laeuft' and begonnen_am > now() - interval '5 hours');
    continue when r.tag = v_heute and r.anzahl >= r.hoechstens_am_tag;
    -- Kam nach dem letzten Start kein Lauf zustande (z. B. Nutzungslimit erreicht), erst nach einer Stunde wieder.
    continue when r.gestartet_am > now() - case when exists (select 1 from public.agenten_laeufe where agent = r.agent and begonnen_am >= r.gestartet_am) then interval '3 minutes' else interval '60 minutes' end;
    select decrypted_secret into v_token from vault.decrypted_secrets where name = 'agent_start_' || r.agent limit 1;
    continue when coalesce(btrim(v_token), '') = '';

    update public.agenten_start set gestartet_am = now(), tag = v_heute, anzahl = case when tag = v_heute then anzahl + 1 else 1 end, gesehen = false,
      anfrage = net.http_post(url := r.adresse, body := '{}'::jsonb,
        headers := jsonb_build_object('Authorization', 'Bearer ' || btrim(v_token), 'anthropic-version', '2023-06-01',
          'anthropic-beta', 'experimental-cc-routine-2026-04-01', 'Content-Type', 'application/json'),
        timeout_milliseconds := 30000)
    where agent = r.agent;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $fn$;
revoke execute on function public.agenten_wecken() from public, anon, authenticated, service_role;

/** War dieser Lauf ein Sofortstart? Gilt einmal und nur kurz nach dem Start. */
create function public.agent_sofortlauf(p_agent text) returns boolean
language sql security definer set search_path = ''
as $fn$
  with a as (update public.agenten_start set gesehen = true where agent = p_agent and not gesehen returning gestartet_am)
  select coalesce((select gestartet_am > now() - interval '15 minutes' from a), false)
$fn$;
revoke execute on function public.agent_sofortlauf(text) from public, anon, authenticated;
grant execute on function public.agent_sofortlauf(text) to service_role;

-- agent_start meldet es mit; sonst unveraendert.
do $do$
declare v text := pg_get_functiondef('public.agent_start(text)'::regprocedure);
begin
  if v not like '%''lauf'', v_lauf,%' then
    raise exception 'agent_start: Stelle nicht gefunden';
  end if;
  execute replace(v, '''lauf'', v_lauf,', '''lauf'', v_lauf, ''nur_auftraege'', public.agent_sofortlauf(p_agent),');
end $do$;
