#!/usr/bin/env bash
# Check that the deployed app is up: the Vercel frontend, Supabase Auth, and
# the Supabase API + database. Read-only: it never signs in or changes data.
#
# Usage:  scripts/health-check.sh
#   Defaults check production. To check another deployment (e.g. a preview
#   pointed at staging), set any of:
#     APP_URL                   frontend URL (default: production on Vercel)
#     SUPABASE_URL              https://<ref>.supabase.co (default: production)
#     SUPABASE_PUBLISHABLE_KEY  the project's public publishable key
#
# Exit code 0 = every check passed, 1 = at least one failed. The scheduled
# .github/workflows/health-check.yml runs this; see docs/OPERATIONS_GUIDE.md.
set -uo pipefail

APP_URL="${APP_URL:-https://bvoa-facility-management-web-app.vercel.app}"
SUPABASE_URL="${SUPABASE_URL:-https://llfowvjwrpgebvgqoeiw.supabase.co}"
# Public by design (it is in the browser bundle); see frontend/src/services/supabase.ts.
SUPABASE_PUBLISHABLE_KEY="${SUPABASE_PUBLISHABLE_KEY:-sb_publishable_jb3gxr7U5mzNiFbHO_TQxQ_KSxPwZVh}"
APP_URL="${APP_URL%/}"
SUPABASE_URL="${SUPABASE_URL%/}"

failures=0
body="$(mktemp)"
trap 'rm -f "$body"' EXIT

pass() { printf 'PASS  %s\n' "$1"; }
fail() { printf 'FAIL  %s\n' "$1"; failures=$((failures + 1)); }

# request <curl args...>: prints the HTTP status, writes the body to $body.
request() {
  local code
  code="$(curl --silent --max-time 20 --output "$body" --write-out '%{http_code}' "$@" 2>/dev/null)"
  echo "${code:-000}"
}

echo "Health check $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "  frontend: $APP_URL"
echo "  supabase: $SUPABASE_URL"
echo

# 1. The frontend serves the app shell.
code="$(request "$APP_URL/")"
if [ "$code" = 200 ] && grep -q 'id="root"' "$body"; then
  pass "Frontend home page (HTTP $code)"
else
  fail "Frontend home page returned HTTP $code or not the app (check Vercel > Deployments)"
fi

# 2. Deep links work (vercel.json rewrites every path to index.html).
code="$(request "$APP_URL/login")"
if [ "$code" = 200 ] && grep -q 'id="root"' "$body"; then
  pass "Frontend deep link /login (HTTP $code)"
else
  fail "Frontend /login returned HTTP $code (check the rewrites in frontend/vercel.json)"
fi

# 3. Supabase Auth is up (staff sign-in depends on it).
code="$(request -H "apikey: $SUPABASE_PUBLISHABLE_KEY" "$SUPABASE_URL/auth/v1/health")"
if [ "$code" = 200 ]; then
  pass "Supabase Auth (HTTP $code)"
else
  fail "Supabase Auth returned HTTP $code (project paused or down? check the Supabase dashboard)"
fi

# 4. The API reaches the database and refuses anonymous callers. An anonymous
#    call to a data function must be rejected (401/403/404): that proves the
#    API and Postgres answered. 2xx would mean guest data is public; 5xx or no
#    answer means the API or database is down (a paused free project answers 5xx).
code="$(request -X POST -H "apikey: $SUPABASE_PUBLISHABLE_KEY" -H 'Content-Type: application/json' \
  -d '{"p_facility_id":1}' "$SUPABASE_URL/rest/v1/rpc/list_guests")"
case "$code" in
  401 | 403 | 404) pass "Supabase API + database answer and refuse anonymous access (HTTP $code)" ;;
  2??) fail "Anonymous call to list_guests succeeded (HTTP $code): data functions are exposed, fix grants now" ;;
  *) fail "Supabase API returned HTTP $code (API or database down, or project paused)" ;;
esac

echo
if [ "$failures" -eq 0 ]; then
  echo "All checks passed."
else
  echo "$failures check(s) failed. See 'When something breaks' in docs/OPERATIONS_GUIDE.md."
  exit 1
fi
