#!/usr/bin/env bash
# Prueft die Migration "Einladung geteilt" gegen ein lokales PostgreSQL (kein Supabase noetig).
#   scripts/test-einladung.sh "postgresql://postgres@localhost:5432/leere_datenbank"
set -euo pipefail
[ $# -eq 1 ] || { echo "Nutzung: $0 <connection-string einer leeren Datenbank>" >&2; exit 2; }
hier="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/scripts/sql/agenten-stub.sql" > /dev/null
psql "$1" -X -q -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
create table public.invitation_codes (id uuid primary key default gen_random_uuid(), code varchar not null, parent_id uuid not null, child_id uuid,
  is_used boolean default false, expires_at timestamptz not null, created_at timestamptz default now(), used_at timestamptz, consent_given_at timestamptz);
revoke update on public.invitation_codes from anon, authenticated;
create function public.bin_elternteil() returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'parent') $$;
create function public.einladungscode_absichern() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger einladungscode_absichern before insert on public.invitation_codes for each row execute function public.einladungscode_absichern();
SQL
for f in supabase/migrations/20261231090000_einladung_geteilt.sql scripts/sql/einladung-test.sql; do
  echo ">> $f"; psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/$f" > /dev/null
done
echo "Alle Einladungs-Tests bestanden."
