-- Einladung geteilt, aber nach 24 Stunden nicht eingeloest: eine Push-Nachricht, hoechstens einmal je Elternteil (31.12.2026).
-- Ob und wann entscheidet send-push (_shared/einladung-erinnerung.ts), gemerkt wird sie in parent_link_reminders als Stufe 3.
alter table public.invitation_codes add column if not exists geteilt_am timestamptz;

-- Eltern duerfen Codes nicht aendern (revoke update, 29.12.2026), deshalb ueber eine Funktion. Der erste Zeitpunkt zaehlt.
create or replace function public.einladung_geteilt(p_code text)
returns void language sql security definer set search_path to '' as $$
  update public.invitation_codes
     set geteilt_am = now()
   where code = p_code and parent_id = auth.uid() and is_used = false and expires_at > now() and geteilt_am is null;
$$;
revoke execute on function public.einladung_geteilt(text) from public, anon;
grant execute on function public.einladung_geteilt(text) to authenticated, service_role;

-- Wie in 20261229210000_sicherheitscheck.sql, neu nur: geteilt_am setzt der Server
create or replace function public.einladungscode_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if not public.bin_elternteil() then
    raise exception 'Nur Eltern koennen Einladungscodes anlegen' using errcode = '42501';
  end if;
  if new.code !~ '^[0-9]{6}$' then
    raise exception 'Ungueltiger Einladungscode' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('einladung:' || auth.uid()::text));
  if (select count(*) from public.invitation_codes c
       where c.parent_id = auth.uid() and c.is_used = false and c.expires_at > now()) >= 20 then
    raise exception 'Zu viele offene Einladungscodes' using errcode = '54000';
  end if;
  new.child_id := null; new.is_used := false; new.used_at := null; new.created_at := now(); new.geteilt_am := null;
  new.expires_at := least(new.expires_at, now() + interval '8 days');
  return new;
end;
$$;
