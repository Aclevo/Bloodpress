#!/usr/bin/env bash
# Reset a seeded database and run the phase 8 browser smoke test (settings, tools, privacy, admin completion).
set -euo pipefail

cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"

SMOKE_PORT="${SMOKE_PORT:-8101}"
DB="${DB:-/tmp/bloodpress_smoke_phase8.db}"
rm -f "$DB"

blood run -- reset "$DB" >&2
blood run -- serve "$DB" "$SMOKE_PORT" >/tmp/bloodpress_smoke_phase8_server.log 2>&1 &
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
  cat /tmp/bloodpress_smoke_phase8_server.log >&2
  exit 1
fi

node scripts/browser_smoke_phase8.mjs "http://127.0.0.1:$SMOKE_PORT"
