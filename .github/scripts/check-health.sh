#!/usr/bin/env bash
# Fails unless <url>/api/health answers {"ok":true,...}. Retries, since a new address takes a while.
set -euo pipefail

url="${1:-}"
if [[ "$url" != https://* && "$url" != http://localhost:* ]]; then
  echo "No deployment address: '$url'" >&2
  exit 1
fi

for attempt in $(seq "${ATTEMPTS:-12}"); do
  body=$(curl -fsS --max-time 10 "${url%/}/api/health" || true)
  if jq -e '.ok == true' <<<"$body" >/dev/null 2>&1; then
    echo "Healthy: $body"
    exit 0
  fi
  echo "Attempt $attempt: not healthy yet"
  sleep "${DELAY:-10}"
done
echo "$url/api/health didn't answer ok" >&2
exit 1
