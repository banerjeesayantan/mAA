#!/usr/bin/env bash
# Proves the agent limit holds under real concurrency: many separate connections try to create
# agents for the same user at once. Runs against the SCRATCH database prepared by db-test.sh
# (never a real project). Usage: db-concurrency-test.sh <scratch-db-name>
set -euo pipefail
DB="${1:?scratch database name required}"
case "${PGHOST:-localhost}" in localhost|127.0.0.1|::1|/*) ;; *) echo "Refusing non-local host." >&2; exit 2 ;; esac

P() { psql -X -q -At -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
U_PLUS='cccccccc-0000-4000-8000-000000000001'   # family_plus: limit 3
U_FREE='cccccccc-0000-4000-8000-000000000002'   # free: limit 1
P -c "insert into auth.users (id, email) values ('$U_PLUS','cp@example.test'), ('$U_FREE','cf@example.test')"
P -c "insert into public.subscriptions (user_id, provider, provider_customer_id, product_id, status, current_period_end)
      values ('$U_PLUS','test','cc1','family_plus_monthly','active', now() + interval '30 days')"

attempt() { # user n -> prints OK or the SQLSTATE of the failure
  local out code
  if out=$(psql -X -q -At -d "$DB" -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -c "select public.agent_create('$1', 'Agent $2')" 2>&1 >/dev/null); then
    echo OK
  else
    code=$(echo "$out" | grep -o 'U[0-9]\{4\}' | head -1 || true)
    echo "${code:-ERR}"
  fi
}
export -f attempt; export DB

run_batch() { # user count
  seq 1 "$2" | xargs -P "$2" -I{} bash -c "attempt '$1' {}" | sort | uniq -c | tr -s ' ' | tr '\n' ';'
}

echo "family_plus (limit 3), 24 simultaneous creates:"; R1=$(run_batch "$U_PLUS" 24); echo "  $R1"
echo "free (limit 1), 24 simultaneous creates:";        R2=$(run_batch "$U_FREE" 24); echo "  $R2"
C1=$(P -c "select count(*) from public.agents where owner_user_id = '$U_PLUS'")
C2=$(P -c "select count(*) from public.agents where owner_user_id = '$U_FREE'")
echo "rows created: plus=$C1 free=$C2"
[ "$C1" = "3" ] && [ "$C2" = "1" ] || { echo "FAIL: limit exceeded or not reached under concurrency" >&2; exit 1; }
echo "$R1" | grep -q "3 OK" && echo "$R1" | grep -q "21 U0001" && ! echo "$R1" | grep -q ERR || { echo "FAIL: unexpected outcome mix (plus): $R1" >&2; exit 1; }
echo "$R2" | grep -q "1 OK" && echo "$R2" | grep -q "23 U0001" && ! echo "$R2" | grep -q ERR || { echo "FAIL: unexpected outcome mix (free): $R2" >&2; exit 1; }
echo "concurrency test: PASS"
