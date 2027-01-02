#!/usr/bin/env bash
# Prueft "Abgemacht" (eigene Aufgaben der Eltern) gegen ein lokales PostgreSQL (kein Supabase noetig).
#   scripts/test-abgemacht.sh "postgresql://postgres@localhost:5432/leere_datenbank"
set -euo pipefail
[ $# -eq 1 ] || { echo "Nutzung: $0 <connection-string einer leeren Datenbank>" >&2; exit 2; }
hier="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/scripts/sql/agenten-stub.sql" > /dev/null
# Spalten, Rechte und ist_mein_kind() wie in der echten Datenbank
psql "$1" -X -q -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
alter table public.screen_time_requests add column requested_minutes int not null, add column earned_minutes int not null,
  add column status text not null default 'pending', add column responded_at timestamptz;
revoke insert, update, delete on public.screen_time_requests from anon, authenticated;
alter table public.subscriptions add column plan text, add column quelle text, add column current_period_end timestamptz;
create table public.child_settings (child_id uuid unique, weekday_max_minutes int, weekend_max_minutes int);
create function public.ist_mein_kind(p_kind uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from parent_child_relationships r join profiles p on p.id = r.parent_id
   where r.parent_id = auth.uid() and r.child_id = p_kind and r.parent_id <> r.child_id and p.role = 'parent') $$;
SQL
for f in supabase/migrations/20270102150000_abgemacht.sql scripts/sql/abgemacht-test.sql; do
  echo ">> $f"; psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/$f" 2>&1 | sed 's/^.*NOTICE: */   /'
done
echo "Alle Abgemacht-Tests bestanden."
