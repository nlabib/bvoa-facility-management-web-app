# Deployment: Vercel (frontend) + Supabase (database) + GitHub Actions

| Piece | Where it runs | Pipeline |
|---|---|---|
| React frontend (`frontend/`) | Vercel | `.github/workflows/vercel.yml`: preview per PR, production on `main` |
| Postgres (schema in `supabase/migrations/`) | Supabase | `.github/workflows/supabase.yml`: validate on PR, `supabase db push` on `main` |
| Spring Boot API (`backend/`) | Container host (see below) | `docker-publish.yml` builds the image to GHCR; `ci.yml` tests it |
| Tests, lint, build | GitHub Actions | `.github/workflows/ci.yml` |

**The backend does not run on Vercel.** Vercel has no Java runtime, so the Spring Boot API needs a container host (Render, Railway, Fly.io, or a VM) running the image from GHCR, with `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` pointing at Supabase and `CORS_ALLOWED_ORIGINS` including the Vercel URLs. Until that host exists, the Vercel site has no API to call.

## One-time setup

### 1. Supabase
1. Create a project at [supabase.com/dashboard/projects](https://supabase.com/dashboard/projects). Optionally create a second one for staging.
2. Save the database password you chose, and the project ref (Project Settings > General > Reference ID).
3. Create an access token at [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens).
4. Backend connection string: Project Settings > Database > Connection string > Session pooler. Use it as `DB_URL` in JDBC form, e.g. `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`, with `DB_USERNAME=postgres.<project-ref>`.

### 2. Vercel
1. Import the GitHub repo at [vercel.com/new](https://vercel.com/new). Set **Root Directory** to `frontend`, framework Vite. (The first deploy can be skipped; the workflow deploys.)
2. Create a token at [vercel.com/account/tokens](https://vercel.com/account/tokens).
3. Get the IDs: Project Settings > General > Project ID, and Team/Account Settings > General > ID (the org ID). Alternatively run `npx vercel link` in the repo and read `.vercel/project.json`.
4. Project Settings > Environment Variables: add `VITE_API_URL` (the public backend URL) for Production, and for Preview.
`frontend/vercel.json` turns off Vercel's own Git deploys so the workflow is the only deployer.

### 3. GitHub (Settings > Secrets and variables > Actions)
Repository secrets:

| Secret | Value |
|---|---|
| `VERCEL_TOKEN` | Vercel token |
| `VERCEL_ORG_ID` | Vercel team/account ID |
| `VERCEL_PROJECT_ID` | Vercel project ID |
| `SUPABASE_ACCESS_TOKEN` | Supabase access token |

Environment secrets (Settings > Environments, create `production`, and `staging` if used), each with:

| Secret | Value |
|---|---|
| `SUPABASE_PROJECT_ID` | that project's ref |
| `SUPABASE_DB_PASSWORD` | that project's database password |

Optional: repository variable `SUPABASE_STAGING` = `true` to push migrations to staging first. Add required reviewers to the `production` environment to approve database changes before they run.

Branch protection on `main`: require the `backend`, `frontend`, `docker-build` and `validate` checks.

## How it works
- **Pull request:** CI runs, the frontend is deployed to a Vercel preview and the URL is commented on the PR, and any change under `supabase/` is applied to a throwaway Postgres to catch SQL errors.
- **Merge to main:** the frontend deploys to Vercel production, migrations go to staging (if enabled) then production, and backend and frontend images are published to GHCR.

## Database changes
Add a new file `supabase/migrations/<yyyymmddhhmmss>_<name>.sql`; never edit one that has been applied. Spring Boot's `DDL_AUTO` defaults to `update` for local Docker; set `DDL_AUTO=none` against Supabase so migrations are the only thing changing the schema. The legacy `backend/src/main/resources/db/migration/V1__create_facility_tables.sql` is unused (Flyway is not wired); the same SQL is the first Supabase migration.

## Local development
`cp .env.example .env && docker compose up --build` runs Postgres, the API (8080) and the frontend (3000) without any cloud account.
