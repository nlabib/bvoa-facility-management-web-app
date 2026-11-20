#!/usr/bin/env bash
# Back up a Supabase database to ./backups/<label>-<UTC timestamp>/.
#
# Usage:  DB_URL='postgresql://...' scripts/db-backup.sh [label]
#   DB_URL  the database's connection string (Supabase dashboard > Connect >
#           Session pooler). It contains the database password: keep it out of
#           git, chat and screenshots.
#   label   a name for the folder, e.g. production or staging (default: backup)
#
# Writes two files:
#   schema.sql  tables, functions, policies (for reference and disaster recovery)
#   data.sql    every row in the public and auth schemas (guests, staff, sign-ins)
# Needs Docker running (the Supabase CLI runs pg_dump in a container) and Node.
# See docs/STAGING_AND_RELEASES.md.
set -euo pipefail

if [ -z "${DB_URL:-}" ]; then
  echo "Set DB_URL to the database connection string first (see docs/STAGING_AND_RELEASES.md)." >&2
  exit 1
fi

label="${1:-backup}"
dir="backups/${label}-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$dir"

npx --yes supabase@2 db dump --db-url "$DB_URL" -f "$dir/schema.sql"
npx --yes supabase@2 db dump --db-url "$DB_URL" -f "$dir/data.sql" --data-only --use-copy --schema public,auth

echo
echo "Backup written to $dir"
echo "It contains guest and staff data: store it somewhere private (not git, not a shared chat)."
