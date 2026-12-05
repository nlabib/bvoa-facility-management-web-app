#!/usr/bin/env bash
# Run psql against the local Supabase database. Prefer a host installation, but
# use the database container's client when working on a machine without one.
set -euo pipefail

if command -v psql >/dev/null; then
  exec psql "$@"
fi

docker_cli=docker
if ! "$docker_cli" info >/dev/null 2>&1; then
  docker_cli=docker.exe
fi

project_id="$(sed -nE 's/^project_id[[:space:]]*=[[:space:]]*"([^"]+)"/\1/p' supabase/config.toml | head -n 1)"
test -n "$project_id" || { echo 'Could not read the local Supabase project ID.' >&2; exit 1; }

container_id="$("$docker_cli" ps --quiet --filter "label=com.supabase.cli.project=${project_id}" --filter 'name=supabase_db' | head -n 1)"
test -n "$container_id" || {
  echo 'Local Supabase database is not running. Start it with: npx supabase@2 start' >&2
  exit 1
}

exec "$docker_cli" exec --interactive "$container_id" psql -U postgres "$@"
