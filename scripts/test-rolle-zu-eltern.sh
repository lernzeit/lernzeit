#!/usr/bin/env bash
# Prueft "Kinderkonto aus Versehen" (rolle_zu_eltern) gegen ein lokales PostgreSQL (kein Supabase noetig).
#   scripts/test-rolle-zu-eltern.sh "postgresql://postgres@localhost:5432/leere_datenbank"
set -euo pipefail
[ $# -eq 1 ] || { echo "Nutzung: $0 <connection-string einer leeren Datenbank>" >&2; exit 2; }
hier="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/scripts/sql/agenten-stub.sql" > /dev/null
# Spalten, Rechte und die beiden Trigger wie in der echten Datenbank
psql "$1" -X -q -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
grant execute on function auth.role() to anon, authenticated;
alter table public.profiles add column grade int, add column role_locked boolean not null default false,
  add column is_founding_family boolean not null default false, add column founding_family_at timestamptz;
alter table public.subscriptions add constraint ein_abo unique (user_id), add column plan text default 'free', add column quelle text,
  add column stripe_subscription_id text, add column bezahlt_seit timestamptz, add column current_period_start timestamptz, add column current_period_end timestamptz;
create function public.enforce_profile_role() returns trigger language plpgsql as $$ begin return new; end $$;
create trigger enforce_profile_role_trigger before insert or update on public.profiles for each row execute function public.enforce_profile_role();
create trigger enforce_profile_role_trg before insert or update on public.profiles for each row execute function public.enforce_profile_role();
alter table public.profiles enable row level security;
create policy eigenes on public.profiles to authenticated using (auth.uid() = id) with check (auth.uid() = id);
SQL
for f in supabase/migrations/20270102160000_rolle_zu_eltern.sql scripts/sql/rolle-zu-eltern-test.sql; do
  echo ">> $f"; psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/$f" 2>&1 | sed 's/^.*NOTICE: */   /'
done
echo "Alle Rollen-Tests bestanden."
