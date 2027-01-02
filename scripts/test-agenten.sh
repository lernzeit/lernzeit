#!/usr/bin/env bash
# Prueft die Agenten-Migrationen gegen ein lokales PostgreSQL (kein Supabase noetig).
#   scripts/test-agenten.sh "postgresql://postgres@localhost:5432/leere_datenbank"
set -euo pipefail
[ $# -eq 1 ] || { echo "Nutzung: $0 <connection-string einer leeren Datenbank>" >&2; exit 2; }
hier="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for f in scripts/sql/agenten-stub.sql supabase/migrations/20261229220000_agenten.sql supabase/migrations/20261229221000_social.sql \
         supabase/migrations/20261229222000_nachfrage.sql supabase/migrations/20261229224000_agent_lage.sql \
         supabase/migrations/20261231110000_social_tiktok.sql supabase/migrations/20270102090000_suchzahlen.sql supabase/migrations/20270102110000_agenten_sofort.sql supabase/migrations/20270102120000_agenten_sofort_ein_token.sql supabase/migrations/20270102130000_agenten_sofort_grenze_null.sql scripts/sql/agenten-test.sql; do
  echo ">> $f"; psql "$1" -X -q -v ON_ERROR_STOP=1 -f "$hier/$f" > /dev/null
done
echo "Alle Agenten-Tests bestanden."
