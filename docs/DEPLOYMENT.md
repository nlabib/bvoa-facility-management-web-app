# Deployment: Vercel (frontend) + Supabase (database) + GitHub Actions

| Piece | Where it runs | Pipeline |
|---|---|---|
| React frontend (`frontend/`) | Vercel | Vercel's GitHub integration: preview per PR, production on `main` |
| Postgres (schema in `supabase/migrations/`) | Supabase | `.github/workflows/supabase.yml` validates on PR; production is migrated through the Supabase connector or Supabase's GitHub integration |
| Spring Boot API (`backend/`) | Not hosted yet (see below) | `ci.yml` tests it against PostgreSQL |
| Tests, lint, build | GitHub Actions | `.github/workflows/ci.yml` |

No GitHub secrets are needed for Vercel or Supabase.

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
    gh -.->|migrations via Supabase connector<br/>or Supabase GitHub integration| db
```

Dashed lines are manual or not set up yet: the backend has no host, and production migrations are applied on demand.

**The backend does not run on Vercel.** Vercel has no Java runtime, so the Spring Boot API needs its own host (Render, Railway, Fly.io, or a VM), with `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` pointing at Supabase and `CORS_ALLOWED_ORIGINS` including the Vercel URLs. Until that host exists, the Vercel site has no API to call.

## Browser-session security deployment

The frontend and backend use browser session cookies and CSRF protection. Configure the deployment as follows:

1. Set `VITE_API_URL` to the public API origin, without `/api`, and set `VITE_FACILITY_ID` to the facility shown by the current frontend. The API independently verifies that the signed-in staff account has access to that route facility.
2. Set `CORS_ALLOWED_ORIGINS` to exact frontend origins. Do not use `*`; credentialed requests require explicit origins.
3. Prefer a shared parent domain for frontend/API subdomains. If the services are cross-site, use HTTPS and set `SESSION_COOKIE_SAME_SITE=None` and `SESSION_COOKIE_SECURE=true`.
4. Apply `20261023210000_add_staff_accounts_and_facility_roles.sql` before deploying the sign-in feature, then provision an enabled staff account with a BCrypt password hash. Apply `20261025100000_add_reservations_and_bin_assignments.sql`, `20261026000000_add_reservation_profile_link.sql`, `20261026020000_add_guest_list_removal.sql`, `20261026030000_prevent_duplicate_guest_list_entries.sql`, `20261026040000_track_guest_list_bin_selection.sql`, and `20261026050000_add_overflow_reservation_status.sql` before enabling Guest-list features, and `20261026010000_add_activities.sql` before enabling activity logging. Grant the corresponding facility permissions to the appropriate roles.
5. Set `DDL_AUTO=none` in Supabase/production so only migrations alter the schema.

The browser obtains `/api/auth/csrf`, then posts credentials to `/api/auth/login`. Every other protected API call needs the resulting session cookie; state-changing calls also send `X-XSRF-TOKEN`. See [AUTHENTICATION_AND_AUTHORIZATION.md](AUTHENTICATION_AND_AUTHORIZATION.md) for the full contract.

## One-time setup

### 1. Supabase
1. Create a project at [supabase.com/dashboard/projects](https://supabase.com/dashboard/projects) and save its database password.
2. Backend connection string: Project Settings > Database > Connection string > Session pooler. Use it as `DB_URL` in JDBC form, e.g. `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`, with `DB_USERNAME=postgres.<project-ref>`.
3. Optional: connect Supabase's GitHub integration (Project Settings > Integrations > GitHub) to apply migrations from `main` automatically.

### 2. Vercel
1. Import the GitHub repo at [vercel.com/new](https://vercel.com/new). Set **Root Directory** to `frontend`, framework Vite. Vercel's GitHub app then deploys every PR as a preview and `main` to production; no token is needed.
2. Project Settings > Environment Variables: add `VITE_API_URL` (the public backend URL) and `VITE_FACILITY_ID` for Production, and for Preview.

On the Hobby plan, Vercel blocks deploys of commits whose author is not a member of the Vercel team. Move to Pro or add collaborators to the team if others push branches.

Branch protection on `main`: require the `backend`, `frontend` and `validate` checks.

## How it works
- **Pull request:** CI runs, Vercel builds a preview and links it on the PR, and any change under `supabase/` is applied to a throwaway Postgres to catch SQL errors.
- **Merge to main:** Vercel deploys production. Apply new migrations to production through the Supabase connector (or let Supabase's GitHub integration do it).

Vercel reports each deploy to GitHub only as a `Vercel` commit status. `.github/workflows/github-deployments.yml` copies every successful one into the repo's Deployments list: **Production** (https://bvoa-facility-management-web-app.vercel.app) for commits on `main`, and **Preview** for other branches, linking the Vercel inspector page. It uses only `GITHUB_TOKEN`.

## Database changes
Add a new file `supabase/migrations/<yyyymmddhhmmss>_<name>.sql`; never edit one that has been applied. Spring Boot's `DDL_AUTO` defaults to `update` for local development; set `DDL_AUTO=none` against Supabase so migrations are the only thing changing the schema. The legacy `backend/src/main/resources/db/migration/` files are unused; Flyway is not wired into this application.

## Local development
1. From the repository root, run `docker compose up -d`. This starts a separate local Postgres database on port `5432`; it does not change Supabase. Stop or reconfigure any other local database already using that port.
2. Backend: `cd backend && SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run` (API on 8080). The local profile seeds the development admin account; do not use this profile in deployment.
3. Frontend: `cd frontend && npm ci && npm run dev` (Vite on 5173).

For deployment, leave the `local` profile inactive and configure the backend
host with `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` for the Supabase session
pooler, along with `DDL_AUTO=none`. See [One-time setup](#one-time-setup) for
the JDBC URL format.
