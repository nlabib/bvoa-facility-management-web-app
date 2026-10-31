# Deployment: Vercel (frontend) + Supabase (database) + GitHub Actions

| Piece | Where it runs | Pipeline |
|---|---|---|
| React frontend (`frontend/`) | Vercel | `.github/workflows/vercel-deploy.yml`: preview per PR, production on `main` |
| Postgres (schema in `supabase/migrations/`) | Supabase | Flyway applies migrations when enabled; `.github/workflows/supabase.yml` also validates SQL on a disposable Postgres |
| Spring Boot API (`backend/`) | Not hosted yet (see below) | `ci.yml` tests it against PostgreSQL |
| Tests, lint, build | GitHub Actions | `.github/workflows/ci.yml` |

Vercel deploys need three GitHub secrets (see below); Supabase needs none.

## Architecture

![BVoA architecture](architecture/bvoa-architecture.png)

The editable source is [architecture/bvoa-architecture.drawio](architecture/bvoa-architecture.drawio); open it with [diagrams.net](https://app.diagrams.net). The Mermaid version below shows the deployment pipeline.

```mermaid
flowchart LR
    dev([Developer]) -->|push / PR| gh[(GitHub repo)]

    subgraph ci [GitHub Actions]
        ciyml[ci.yml<br/>backend, frontend]
        supa[supabase.yml<br/>validate migrations]
    end
    gh -->|PR| ciyml
    gh -->|PR touching supabase/| supa

    gh -->|Vercel GitHub app| vercel
    subgraph vercel [Vercel]
        preview[Preview per PR]
        prod[Production on main]
    end

    gh -.->|planned| host[Backend host<br/>Render / Railway<br/>Spring Boot API]

    user([Browser]) --> prod
    prod -->|VITE_API_URL| host
    host -->|JDBC, session pooler| db[(Supabase Postgres)]
    host -->|Flyway migrations| db
```

The backend has no host yet. Flyway is enabled for local PostgreSQL now and
disabled by default for other profiles. Hosted production migration management
is deferred until deployment.

**The backend does not run on Vercel.** Vercel has no Java runtime, so the Spring Boot API needs its own host (Render, Railway, Fly.io, or a VM), with `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` pointing at Supabase and `CORS_ALLOWED_ORIGINS` including the Vercel URLs. Until that host exists, the Vercel site has no API to call.

## Browser-session security deployment

The frontend and backend use browser session cookies and CSRF protection. Configure the deployment as follows:

1. Set `VITE_API_URL` to the public API origin, without `/api`, and set `VITE_FACILITY_ID` to the facility shown by the current frontend. The API independently verifies that the signed-in staff account has access to that route facility.
2. Set `CORS_ALLOWED_ORIGINS` to exact frontend origins. Do not use `*`; credentialed requests require explicit origins.
3. Prefer a shared parent domain for frontend/API subdomains. If the services are cross-site, use HTTPS and set `SESSION_COOKIE_SAME_SITE=None` and `SESSION_COOKIE_SECURE=true`.
4. Before enabling Flyway against the existing hosted database, take a backup
   and identify the latest migration that matches its current schema. Baseline
   Flyway at that version; Flyway then applies any later migrations. Provision
   an enabled staff account with a BCrypt password hash and grant the
   corresponding facility permissions to the appropriate roles.
5. Set `DDL_AUTO=validate` in Supabase/production so Hibernate checks mappings
   without changing the schema. After verifying and baselining the hosted
   schema in step 4, set `SPRING_FLYWAY_ENABLED=true`. Flyway should be the sole
   production migration runner; do not let Supabase's migration integration
   apply the same changes.

The browser obtains `/api/auth/csrf`, then posts credentials to `/api/auth/login`. Every other protected API call needs the resulting session cookie; state-changing calls also send `X-XSRF-TOKEN`. See [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) for the full contract.

## One-time setup

### 1. Supabase
1. Create a project at [supabase.com/dashboard/projects](https://supabase.com/dashboard/projects) and save its database password.
2. Backend connection string: Project Settings > Database > Connection string > Session pooler. Use it as `DB_URL` in JDBC form, e.g. `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`, with `DB_USERNAME=postgres.<project-ref>`.
3. Do not configure Supabase's GitHub integration to apply schema migrations
   when Flyway is used; Flyway should be the sole production migration runner.

### 2. Vercel
1. Import the GitHub repo at [vercel.com/new](https://vercel.com/new). Set **Root Directory** to `frontend`, framework Vite.
2. Project Settings > Environment Variables: add `VITE_API_URL` (the public backend URL) and `VITE_FACILITY_ID` for Production, and for Preview.
3. Deploys run from GitHub Actions, not Vercel's Git integration. Vercel blocks Git-triggered deploys of commits whose author is not a member of the Vercel team (on any plan, unless each teammate has a seat), and on this repo most merge commits are authored by teammates. `frontend/vercel.json` therefore sets `git.deploymentEnabled: false`, and `.github/workflows/vercel-deploy.yml` deploys with the project owner's token instead. Add these repository secrets (Settings > Secrets and variables > Actions):
   - `VERCEL_TOKEN`: create at [vercel.com/account/tokens](https://vercel.com/account/tokens), scoped to the team that owns the project.
   - `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`: Vercel project Settings > General shows the Project ID; the team's ID is under team Settings > General. Running `npx vercel link` in `frontend/` also writes both to `frontend/.vercel/project.json` (not committed).
   With the secrets in place, re-run the latest "Vercel deploy" workflow on `main` (Actions tab > Run workflow) to publish the current code.

Branch protection on `main`: require the `backend`, `frontend` and `validate` checks.

## Runtime architecture (Supabase + Vercel only)

Since the `20261031000000_move_api_into_supabase_functions.sql` migration the site needs no Java server:

- **Vercel** builds and serves the React app.
- **Supabase Auth** signs staff in; **Supabase Postgres** stores the data.
- The browser calls database functions with `supabase.rpc()` (`frontend/src/services/rpc.ts`). Each function is a translation of one former Spring Boot endpoint and checks the caller's facility permission first (`bvoa_require_permission`), using the same roles, permissions and per-user overrides.
- Every table has row-level security with no policies, and only the endpoint functions are executable by the `authenticated` role, so the public API key cannot read tables directly.
- `VITE_FACILITY_ID` selects the facility (defaults to `1`). `VITE_API_URL` is no longer used.

The Spring Boot code in `backend/` is kept for reference and its tests still run in CI, but it is not deployed.

**Applying database changes:** new files in `supabase/migrations/` must be run on the hosted project (Supabase SQL Editor, or `supabase db push`). They are not applied automatically.


- **Pull request:** CI applies Flyway migrations to a clean disposable Postgres
  and validates Hibernate mappings. The Supabase migration workflow also checks
  the SQL scripts against disposable Postgres.
- **Merge to main:** the Vercel deploy workflow builds and deploys production; each same-repo PR gets a preview URL in a comment. Once the backend is hosted,
  run Flyway against production after the existing Supabase schema has been
  safely baselined.

The deploy workflow runs in GitHub's **Production** and **Preview** environments, so each deploy appears in the repo's Deployments list with its URL (production is https://bvoa-facility-management-web-app.vercel.app).

## Database changes
Add a new file `supabase/migrations/<yyyymmddhhmmss>_<name>.sql`; never edit
one that has been applied. The backend packages these files as Flyway migrations
and runs pending migrations automatically at startup. Existing local databases
are baselined at `20261028050000`; empty local databases run the complete
history. Flyway is disabled for H2 tests.

## Local development
1. From the repository root, run `docker compose up -d`. This starts a separate local Postgres database on port `5432`; it does not change Supabase. Stop or reconfigure any other local database already using that port.
2. Backend: `cd backend && SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run` (API on 8080). Flyway creates a fresh schema or baselines an existing local schema at `20261028050000`, then applies any later migrations; the local profile also seeds the development admin account. Do not use this profile in deployment.
3. Frontend: `cd frontend && npm ci && npm run dev` (Vite on 5173).

For deployment, leave the `local` profile inactive and configure the backend
host with `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` for the Supabase session
pooler, along with `DDL_AUTO=validate`. See [One-time setup](#one-time-setup) for
the JDBC URL format.
