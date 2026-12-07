#!/usr/bin/env bash
# Start the whole app locally with one command: local Supabase (Postgres, Auth,
# API in Docker, with migrations + seed applied), then the Vite dev server.
#
# Usage (repository root; Windows: Git Bash):  scripts/dev-up.sh
# Stop with Ctrl+C, then `npx supabase@2 stop` to stop the database containers.
# Works the same inside the dev container (.devcontainer/). The step-by-step
# version of this script is docs/LOCAL_DEVELOPMENT.md.
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "error: $*" >&2; exit 1; }

command -v node >/dev/null || die "Node.js is not installed (need 20 or newer; CI uses 22)."
node_major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$node_major" -ge 20 ] || die "Node.js $node_major is too old (need 20 or newer)."
command -v docker >/dev/null || die "Docker is not installed (Docker Desktop on Windows/macOS)."
docker info >/dev/null 2>&1 || die "Docker is not running. Start Docker Desktop and try again."

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example (local Supabase values)."
fi

echo "Starting local Supabase (first run downloads images and takes several minutes)..."
npx --yes supabase@2 start

if [ ! -d frontend/node_modules ] || [ frontend/package-lock.json -nt frontend/node_modules/.package-lock.json ]; then
  echo "Installing frontend dependencies..."
  npm ci --prefix frontend
fi

cat <<'MSG'

Local stack is up:
  App            http://localhost:5173  (sign up as admin@example.com, any 8+ character password)
  Supabase API   http://127.0.0.1:54321
  Studio (DB UI) http://127.0.0.1:54323
  Emails         http://127.0.0.1:54324  (Mailpit: sign-up and reset emails land here)

MSG
exec npm --prefix frontend run dev
