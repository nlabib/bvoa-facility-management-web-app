#!/usr/bin/env bash
# Restore the data from a backup made by scripts/db-backup.sh.
#
# Usage:  DB_URL='postgresql://...' scripts/db-restore.sh backups/<folder>
#
# The target database must already have the schema: run
# `npx supabase@2 db push` against it first (a new project), or use one that
# is already on the same migrations as the backup.
#
# DESTRUCTIVE: every row in the target's public and auth schemas is deleted
# and replaced by the backup's rows. Everything runs in one transaction, so if
# any step fails nothing changes. Needs psql (PostgreSQL client tools).
# See docs/STAGING_AND_RELEASES.md.
set -euo pipefail

if [ -z "${DB_URL:-}" ]; then
  echo "Set DB_URL to the TARGET database connection string first." >&2
  exit 1
fi
backup="${1:-}"
if [ -z "$backup" ] || [ ! -f "$backup/data.sql" ]; then
  echo "Usage: DB_URL=... $0 backups/<folder>   (the folder must contain data.sql)" >&2
  exit 1
fi

host=$(printf '%s' "$DB_URL" | sed -E 's#^[^@]*@([^:/?]*).*#\1#')
echo "About to REPLACE all data in the database at: $host"
echo "with the backup in: $backup"
read -r -p "Type 'restore' to continue: " answer
[ "$answer" = "restore" ] || { echo "Cancelled."; exit 1; }

psql "$DB_URL" --single-transaction --variable ON_ERROR_STOP=1 \
  --command "SET session_replication_role = replica" \
  --command "DO \$\$ DECLARE t text; BEGIN
      SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO t
      FROM pg_tables
      WHERE schemaname = 'public'
         OR (schemaname = 'auth' AND tablename <> 'schema_migrations');
      IF t IS NOT NULL THEN EXECUTE 'TRUNCATE ' || t || ' CASCADE'; END IF;
    END \$\$;" \
  --file "$backup/data.sql"

echo "Restore finished. Sign in to the app pointed at this database to check it."
