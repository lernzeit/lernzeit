-- Prueft 20261231090000_einladung_geteilt.sql (scripts/test-einladung.sh)
insert into public.profiles (id, name, role) values
  ('00000000-0000-4000-8000-00000000000a', 'A', 'parent'), ('00000000-0000-4000-8000-00000000000b', 'B', 'parent');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-00000000000a';
insert into public.invitation_codes (code, parent_id, expires_at, geteilt_am)
values ('111111', auth.uid(), now() + interval '7 days', now() - interval '3 days');
do $$ begin
  if (select geteilt_am from public.invitation_codes where code = '111111') is not null then raise exception 'geteilt_am darf die App nicht setzen'; end if;
end $$;
do $$ begin
  update public.invitation_codes set geteilt_am = now();
  raise exception 'Eltern duerfen Codes nicht direkt aendern';
exception when insufficient_privilege then null; end $$;

-- Fremder Code: nichts passiert
set request.jwt.claim.sub = '00000000-0000-4000-8000-00000000000b';
select public.einladung_geteilt('111111');
reset role;
do $$ begin
  if exists (select 1 from public.invitation_codes where geteilt_am is not null) then raise exception 'fremder Code veraendert'; end if;
end $$;

-- Eigener Code: gesetzt, der erste Zeitpunkt bleibt
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-4000-8000-00000000000a';
select public.einladung_geteilt('111111');
reset role;
do $$ begin
  if (select geteilt_am from public.invitation_codes) is null then raise exception 'geteilt_am fehlt'; end if;
end $$;
update public.invitation_codes set geteilt_am = '2026-01-01';
set role authenticated;
select public.einladung_geteilt('111111');
reset role;
do $$ begin
  if (select geteilt_am from public.invitation_codes) <> '2026-01-01' then raise exception 'zweites Teilen verschiebt die Frist'; end if;
end $$;

-- Eingeloest oder abgelaufen: kein Vermerk mehr
update public.invitation_codes set geteilt_am = null, is_used = true;
set role authenticated;
select public.einladung_geteilt('111111');
reset role;
update public.invitation_codes set is_used = false, expires_at = now() - interval '1 minute';
set role authenticated;
select public.einladung_geteilt('111111');
reset role;
do $$ begin
  if (select geteilt_am from public.invitation_codes) is not null then raise exception 'Vermerk trotz eingeloest/abgelaufen'; end if;
end $$;

set role anon;
do $$ begin
  perform public.einladung_geteilt('111111');
  raise exception 'ohne Anmeldung aufrufbar';
exception when insufficient_privilege then null; end $$;
reset role;
