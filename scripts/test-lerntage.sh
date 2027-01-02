#!/usr/bin/env bash
# Prueft "Lerntage in Folge" gegen ein lokales PostgreSQL (kein Supabase noetig).
#   scripts/test-lerntage.sh "postgresql://postgres@localhost:5432/leere_datenbank"
set -euo pipefail
[ $# -eq 1 ] || { echo "Nutzung: $0 <connection-string einer leeren Datenbank>" >&2; exit 2; }
hier="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/scripts/sql/agenten-stub.sql" > /dev/null
# Tabellen und Zeilenregel wie in der echten Datenbank
psql "$1" -X -q -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
alter table public.game_sessions add column if not exists session_date timestamptz default now();
grant usage on schema public, auth to authenticated;
grant select on public.game_sessions, public.parent_child_relationships to authenticated;
create table public.user_streak_states (user_id uuid primary key, streak_value int, last_activity_date date, last_push_sent_date date);
grant select, insert, update on public.user_streak_states to authenticated;
create function public.lerntage_absichern() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger lerntage_absichern before insert or update on public.user_streak_states for each row execute function public.lerntage_absichern();
alter table public.game_sessions enable row level security;
create policy "Parents can view linked children game sessions" on public.game_sessions for select using (auth.uid() = user_id
  or exists (select 1 from public.parent_child_relationships pcr where pcr.parent_id = auth.uid() and pcr.child_id = game_sessions.user_id));
SQL
for f in supabase/migrations/20270102090000_lerntage_in_folge.sql scripts/sql/lerntage-test.sql; do
  echo ">> $f"; psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/$f" 2>&1 | sed 's/^.*NOTICE: */   /'
done
echo "Alle Lerntage-Tests bestanden."
