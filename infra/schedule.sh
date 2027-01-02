#!/usr/bin/env bash
# Has Google call the daily jobs: the shop lists at 03:00 and the card reminders at 09:00, in Israel.
# Run it once, and again after JOBS_API_KEY changes. It asks for the key, unless JOBS_API_KEY is set.
# The key is kept in the jobs, where only the project's members can see it.
# Usage: schedule.sh <Google project> [server address]
set -euo pipefail
PROJECT="${1:?Usage: $0 <Google project> [server address]}"
SERVER="${2:-https://gift-cards-api.vercel.app}"
REGION=europe-west1
export CLOUDSDK_CORE_DISABLE_PROMPTS=1

KEY="${JOBS_API_KEY:-}"
if [[ -z "$KEY" ]]; then
  read -rsp "JOBS_API_KEY of the live server: " KEY
  echo
fi
LC_ALL=C
[[ "$KEY" =~ ^[[:graph:]]+$ ]] || { echo "This is not a key" >&2; exit 1; }

# Counts the reminders that are due, and sends none. The key goes through a pipe, so that it is not in the list of running programs.
STATUS="$(curl -sS -o /dev/null -w '%{http_code}' -H @- "$SERVER/api/jobs/monthly-email?check=true" <<< "x-api-key: $KEY")"
[[ "$STATUS" == 200 ]] || { echo "The server answered $STATUS, so nothing was changed. Is this its key?" >&2; exit 1; }

QUOTE="'"
FLAGS="$(mktemp)"
trap 'rm -f "$FLAGS"' EXIT

# schedule <name> <when> <path>
schedule() {
  local verb=create headers=--headers
  if gcloud scheduler jobs describe "$1" --project "$PROJECT" --location "$REGION" >/dev/null 2>&1; then
    verb=update headers=--update-headers
  fi
  # Inside single quotes, YAML changes nothing but a doubled quote.
  printf -- "%s:\n  x-api-key: '%s'\n" "$headers" "${KEY//$QUOTE/$QUOTE$QUOTE}" > "$FLAGS"
  gcloud scheduler jobs "$verb" http "$1" --project "$PROJECT" --location "$REGION" --format=none \
    --schedule "$2" --time-zone Asia/Jerusalem --uri "$SERVER/api/jobs/$3" --http-method GET \
    --attempt-deadline 300s --max-retry-attempts 2 --flags-file "$FLAGS"
  echo "$1: $verb"
}
schedule gift-cards-shop-lists '0 3 * * *' scrape-providers
schedule gift-cards-reminders '0 9 * * *' monthly-email
