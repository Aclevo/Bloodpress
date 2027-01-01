#!/usr/bin/env bash
# Reset a seeded database and run the phase 9 browser smoke test (Site Health, Updates, About, XML-RPC, protocol).
set -euo pipefail

cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"

SMOKE_PORT="${SMOKE_PORT:-8102}"
SCRATCH="$(mktemp -d /tmp/bloodpress_smoke_phase9.XXXXXX)"
DB="${DB:-$SCRATCH/site.db}"
rm -f "$DB"

blood run -- reset "$DB" >&2
mkdir -p "$SCRATCH/wp-content/fonts"
printf 'abcd' > "$SCRATCH/wp-content/fonts/test.woff2"
python3 - "$SCRATCH/core-7.2.zip" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'w') as z:
    z.writestr('wordpress/readme.txt', 'Bloodpress core smoke package\n')
PY
sqlite3 "$DB" "INSERT INTO options(name, value) VALUES('bloodpress_update_url', '$SCRATCH/core-7.2.zip') ON CONFLICT(name) DO UPDATE SET value = excluded.value;"
blood run -- serve "$DB" "$SMOKE_PORT" >/tmp/bloodpress_smoke_phase9_server.log 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true; wait "$SERVER_PID" 2>/dev/null || true; rm -rf "$SCRATCH"' EXIT

for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null "http://127.0.0.1:$SMOKE_PORT/"; then
    break
  fi
  sleep 0.25
done
if ! curl -fsS -o /dev/null "http://127.0.0.1:$SMOKE_PORT/"; then
  echo "server did not start; log:" >&2
  cat /tmp/bloodpress_smoke_phase9_server.log >&2
  exit 1
fi

node scripts/browser_smoke_phase9.mjs "http://127.0.0.1:$SMOKE_PORT"
