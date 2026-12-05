#!/usr/bin/env bash
# SCRUM-170: prove a fresh local install and a data-only restore using only
# fictional data. This resets the local Supabase database twice.
#
# Requires Docker and the Supabase CLI. Run from the repository root:
#   scripts/verify-migration-restore.sh
set -euo pipefail

readonly LOCAL_DB_URL='postgresql://postgres:postgres@127.0.0.1:54322/postgres'
readonly LABEL='scrum-170-restore-verification'

npx supabase@2 start

# Fresh install: all migrations plus ordinary local seed data must apply.
npx supabase@2 db reset
scripts/local-psql.sh --set ON_ERROR_STOP=1 < scripts/fixtures/scrum-170-synthetic-data.sql

DB_URL="$LOCAL_DB_URL" scripts/db-backup.sh "$LABEL"
backup_dir="$(find backups -mindepth 1 -maxdepth 1 -type d -name "${LABEL}-*" -print | sort | tail -n 1)"
test -n "$backup_dir" || { echo 'Backup directory was not created.' >&2; exit 1; }

# A no-seed reset proves the schema alone can accept the backup. The backup
# itself includes the original local seed rows and the synthetic fixture.
npx supabase@2 db reset --no-seed
{
  cat scripts/fixtures/prepare-local-restore.sql
  cat "$backup_dir/data.sql"
  printf '\nRESET session_replication_role;\n'
} | scripts/local-psql.sh --single-transaction --variable ON_ERROR_STOP=1
scripts/local-psql.sh --set ON_ERROR_STOP=1 < scripts/fixtures/assert-scrum-170-restore.sql

echo "SCRUM-170 verification passed. Backup retained locally at: $backup_dir"
