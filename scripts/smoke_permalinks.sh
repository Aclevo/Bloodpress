#!/usr/bin/env bash
# Reset a database with rewrite mode enabled and run the rewriting-proxy smoke test.
set -euo pipefail

cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"

SMOKE_PORT="${SMOKE_PORT:-8103}"
DB="${DB:-/tmp/bp-m19-permalinks-smoke.db}"
rm -f "$DB"

blood run -- reset "$DB" >&2
sqlite3 "$DB" "INSERT INTO options(name, value) VALUES('permalink_structure', '/archives/%post_id%') ON CONFLICT(name) DO UPDATE SET value = excluded.value; INSERT INTO options(name, value) VALUES('rewrite_support', '1') ON CONFLICT(name) DO UPDATE SET value = excluded.value;"

blood run -- serve "$DB" "$SMOKE_PORT" >/tmp/bp-m19-permalinks-server.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true; wait "$SERVER_PID" 2>/dev/null || true' EXIT

for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$SMOKE_PORT/"; then
    break
  fi
  sleep 0.25
done
if ! curl -fsS -o /dev/null "http://127.0.0.1:$SMOKE_PORT/"; then
  echo "server did not start; log:" >&2
  cat /tmp/bp-m19-permalinks-server.log >&2
  exit 1
fi

node scripts/rewrite_proxy_smoke.mjs "http://127.0.0.1:$SMOKE_PORT"
