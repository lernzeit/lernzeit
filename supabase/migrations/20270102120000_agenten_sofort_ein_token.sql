-- Einen API-Ausloeser gibt es nur fuer Claude-Code-Aufgaben, nicht fuer die geplanten Aufgaben der einzelnen Agenten.
-- Deshalb startet eine gemeinsame Aufgabe „LernZeit-Agenten: Sofortstart“; der Agent steht im Text des Aufrufs.
-- Ein Token fuer alle im Vault: agent_start. Der Agent Kommentare braucht den PC und bleibt beim Zeitplan.
update public.agenten_start set hoechstens_am_tag = 0 where agent = 'kommentare';
update public.agenten_start set adresse = 'https://api.anthropic.com/v1/claude_code/routines/trig_01Cw6ipCyuGBqASjs4Hcjj5h/fire';

create or replace function public.agenten_wecken() returns int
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
            'Claude hat den Start abgelehnt (Fehler ' || v_status || '). Erzeuge bei der geplanten Aufgabe „LernZeit-Agenten: Sofortstart“ ein neues Token und ersetze es in Supabase im Vault unter agent_start. Bis dahin gilt der feste Zeitplan.', 2, now() + interval '7 days')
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
    select decrypted_secret into v_token from vault.decrypted_secrets where name = 'agent_start' limit 1;
    continue when coalesce(btrim(v_token), '') = '';

    update public.agenten_start set gestartet_am = now(), tag = v_heute, anzahl = case when tag = v_heute then anzahl + 1 else 1 end, gesehen = false,
      anfrage = net.http_post(url := r.adresse, body := jsonb_build_object('text', r.agent),
        headers := jsonb_build_object('Authorization', 'Bearer ' || btrim(v_token), 'anthropic-version', '2023-06-01',
          'anthropic-beta', 'experimental-cc-routine-2026-04-01', 'Content-Type', 'application/json'),
        timeout_milliseconds := 30000)
    where agent = r.agent;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $fn$;
