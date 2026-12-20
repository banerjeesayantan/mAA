#!/usr/bin/env bash
# Runs the database migrations and the pgTAP suite in a SCRATCH PostgreSQL database.
#
# Safe by construction:
#   * refuses any host that is not local (the Supabase shim must never touch a real project)
#   * creates a throw-away database and always drops it
# Requires: psql, pg_prove, PostgreSQL 15+ with the pgvector and pgtap extensions installed.
# Connection settings come from the usual PG* environment variables (default: local socket).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOST="${PGHOST:-localhost}"
case "$HOST" in
  localhost|127.0.0.1|::1|/*) ;;
  *) echo "Refusing to run against non-local host '$HOST'." >&2; exit 2 ;;
esac

DB="fmc_test_$$"
ADMIN_DB="${PGDATABASE:-postgres}"
cleanup() { psql -X -q -d "$ADMIN_DB" -c "drop database if exists \"$DB\" with (force)" >/dev/null 2>&1 || true; }
trap cleanup EXIT

psql -X -q -v ON_ERROR_STOP=1 -d "$ADMIN_DB" -c "create database \"$DB\""
run() { psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1" >/dev/null; }

run "$ROOT/supabase/tests/support/00_supabase_shim.sql"
run "$ROOT/supabase/tests/support/01_test_helpers.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "applying $(basename "$f")"
  run "$f"
done

# Re-apply every migration a second time to prove they are safe to re-run where intended.
if [ "${FMC_SKIP_IDEMPOTENCY:-0}" != "1" ]; then
  for f in "$ROOT"/supabase/migrations/000[234]_*.sql; do
    echo "re-applying $(basename "$f") (idempotency check)"
    run "$f"
  done
fi

export PGOPTIONS="-c search_path=public,extensions"
pg_prove --ext .sql -d "$DB" -v "$ROOT/supabase/tests/database"

# Real concurrency (separate connections, committed data) on the same scratch database.
bash "$ROOT/scripts/db-concurrency-test.sh" "$DB"
