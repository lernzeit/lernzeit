-- Neues Fach Französisch (22.12.2026), ab Klasse 5 wie Latein.

-- Sekunden je richtiger Aufgabe. Hat ein Elternteil Latein angepasst, gilt derselbe Wert als Ausgangspunkt.
alter table public.child_settings
  add column if not exists french_seconds_per_task integer not null default 30;
update public.child_settings
   set french_seconds_per_task = latin_seconds_per_task
 where latin_seconds_per_task <> 30 and french_seconds_per_task = 30;

-- Runden und Hefte dürfen das Fach speichern
alter table public.game_sessions
  drop constraint if exists game_sessions_category_check,
  add constraint game_sessions_category_check check (category = any (array[
    'math','german','english','french','geography','history','physics','biology','chemistry','latin','science',
    'mathematik','deutsch','englisch','geographie','geschichte','physik','biologie','chemie','unknown']));
alter table public.kind_hefte
  drop constraint if exists kind_hefte_fach_check,
  add constraint kind_hefte_fach_check check (fach in (
    'math','german','english','french','science','geography','history','physics','biology','chemistry','latin'));

alter type public.achievement_category add value if not exists 'french' after 'english';
