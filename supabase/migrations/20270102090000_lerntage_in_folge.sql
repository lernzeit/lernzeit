-- Lerntage in Folge zählt ab jetzt die Datenbank (02.01.2027).
--
-- Vorher luden App und send-push die letzten 400 bzw. 200 Runden und zählten
-- darin die Tage. Bei 20 Runden am Tag reichen 400 Runden nur 20 Tage zurück:
-- Nach 74 Lerntagen in Folge zeigte die App 19. Die Eltern-Übersicht las sogar
-- nur 30 Runden.
--
-- Regel wie bisher in der App: Gezählt werden Tage mit mindestens einer Runde.
-- Ein Tag Pause ist zu retten (die Kette geht mit der nächsten Runde weiter,
-- der Pausentag zählt nicht mit), ab zwei Tagen Pause beginnt sie neu. Drei
-- Tage nach der letzten Runde steht sie auf 0.
--
-- SECURITY INVOKER: Die Zeilenregeln von game_sessions gelten, also sehen nur
-- das Kind selbst, seine Eltern und die Service-Rolle etwas.

create or replace function public.lerntage_in_folge(p_kind uuid, p_zeitzone text default 'Europe/Berlin')
returns table (streak integer, inaktive_tage integer, letzter_tag date, runden_heute integer)
language sql
stable
security invoker
set search_path = ''
as $$
  with tage as (
    select (g.session_date at time zone p_zeitzone)::date as tag, count(*)::integer as runden
    from public.game_sessions g
    where g.user_id = p_kind and g.session_date is not null
    group by 1
  ), abstaende as (
    select tag, runden,
           lead(tag) over (order by tag) - tag as bis_zum_naechsten
    from tage
  ), stand as (
    select max(tag) as letzter,
           greatest(0, (now() at time zone p_zeitzone)::date - max(tag)) as pause,
           -- letzter Tag, nach dem die Kette gerissen ist
           max(tag) filter (where bis_zum_naechsten > 2) as riss,
           coalesce(sum(runden) filter (where tag = (now() at time zone p_zeitzone)::date), 0)::integer as heute
    from abstaende
  )
  select case when s.letzter is null or s.pause >= 3 then 0
              else (select count(*)::integer from tage t where s.riss is null or t.tag > s.riss) end,
         coalesce(s.pause, 0),
         s.letzter,
         s.heute
  from stand s;
$$;

revoke execute on function public.lerntage_in_folge(uuid, text) from public, anon;
grant execute on function public.lerntage_in_folge(uuid, text) to authenticated, service_role;

-- Der gespeicherte Stand (user_streak_states) bekommt immer den gerechneten
-- Wert. Bisher wurde ein zu hoher Wert nur gekappt, ein zu niedriger blieb
-- stehen. Ältere App-Versionen zeigen den größeren aus eigener Zählung und
-- gespeichertem Stand und stimmen damit auch ohne Update.
-- meine_lerntage() (Erfolge) zählt nach derselben Regel: gleich halten.
create or replace function public.lerntage_absichern()
returns trigger language plpgsql set search_path to 'public' as $$
declare
  v record;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  select * into v from public.lerntage_in_folge(auth.uid());
  new.streak_value := v.streak;
  new.last_activity_date := v.letzter_tag;
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.last_push_sent_date := old.last_push_sent_date;
  else
    new.last_push_sent_date := null;
  end if;
  return new;
end;
$$;
