#!/usr/bin/env bash
# Prueft "Eltern an offene Anfragen erinnern" gegen ein lokales PostgreSQL (kein Supabase noetig).
#   scripts/test-anfrage-erinnern.sh "postgresql://postgres@localhost:5432/leere_datenbank"
set -euo pipefail
[ $# -eq 1 ] || { echo "Nutzung: $0 <connection-string einer leeren Datenbank>" >&2; exit 2; }
hier="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/scripts/sql/agenten-stub.sql" > /dev/null
# Spalten und Rechte wie in der echten Datenbank, dazu eine offene Anfrage von vor der Einfuehrung
psql "$1" -X -q -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
alter table public.screen_time_requests add column requested_minutes int, add column status text not null default 'pending';
revoke insert, update, delete on public.screen_time_requests from anon, authenticated;
with k as (insert into public.profiles (id, role) values (gen_random_uuid(), 'child') returning id),
     e as (insert into public.profiles (id, role) values (gen_random_uuid(), 'parent') returning id),
     v as (insert into public.parent_child_relationships (parent_id, child_id) select e.id, k.id from e, k)
insert into public.screen_time_requests (child_id, parent_id, requested_minutes, created_at) select k.id, e.id, 10, '2027-01-05 13:00+00' from e, k;
SQL
for f in supabase/migrations/20270102120000_anfrage_erinnern.sql scripts/sql/anfrage-erinnern-test.sql; do
  echo ">> $f"; psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/$f" 2>&1 | sed 's/^.*NOTICE: */   /'
done
echo "Alle Erinnerungs-Tests bestanden."
