# Deployment: Vercel (frontend) + Supabase (database) + GitHub Actions

| Piece | Where it runs | Pipeline |
|---|---|---|
| React frontend (`frontend/`) | Vercel | Vercel's GitHub integration: preview per PR, production on `main` |
| Postgres (schema in `supabase/migrations/`) | Supabase | `.github/workflows/supabase.yml` validates on PR; production is migrated through the Supabase connector or Supabase's GitHub integration |
| Spring Boot API (`backend/`) | Container host (see below) | `docker-publish.yml` builds the image to GHCR; `ci.yml` tests it |
| Tests, lint, build | GitHub Actions | `.github/workflows/ci.yml` |

No GitHub secrets are needed for Vercel or Supabase.

## Architecture

![BVoA architecture](architecture/bvoa-architecture.png)

The editable source is [architecture/bvoa-architecture.drawio](architecture/bvoa-architecture.drawio); open it with [diagrams.net](https://app.diagrams.net). The Mermaid version below shows the deployment pipeline.

```mermaid
flowchart LR
    dev([Developer]) -->|push / PR| gh[(GitHub repo)]

    subgraph ci [GitHub Actions]
        ciyml[ci.yml<br/>backend, frontend, docker-build]
        supa[supabase.yml<br/>validate migrations]
        pub[docker-publish.yml]
    end
    gh -->|PR| ciyml
    gh -->|PR touching supabase/| supa
    gh -->|main| pub --> ghcr[(GHCR images)]

    gh -->|Vercel GitHub app| vercel
    subgraph vercel [Vercel]
        preview[Preview per PR]
        prod[Production on main]
    end

    ghcr -.->|planned| host[Container host<br/>Render / Railway<br/>Spring Boot API]

    user([Browser]) --> prod
    prod -->|VITE_API_URL| host
    host -->|JDBC, session pooler| db[(Supabase Postgres)]
    gh -.->|migrations via Supabase connector<br/>or Supabase GitHub integration| db
```

Dashed lines are manual or not set up yet: the backend has no host, and production migrations are applied on demand.

**The backend does not run on Vercel.** Vercel has no Java runtime, so the Spring Boot API needs a container host (Render, Railway, Fly.io, or a VM) running the image from GHCR, with `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` pointing at Supabase and `CORS_ALLOWED_ORIGINS` including the Vercel URLs. Until that host exists, the Vercel site has no API to call.

## One-time setup

### 1. Supabase
1. Create a project at [supabase.com/dashboard/projects](https://supabase.com/dashboard/projects) and save its database password.
2. Backend connection string: Project Settings > Database > Connection string > Session pooler. Use it as `DB_URL` in JDBC form, e.g. `jdbc:postgresql://aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`, with `DB_USERNAME=postgres.<project-ref>`.
3. Optional: connect Supabase's GitHub integration (Project Settings > Integrations > GitHub) to apply migrations from `main` automatically.

### 2. Vercel
1. Import the GitHub repo at [vercel.com/new](https://vercel.com/new). Set **Root Directory** to `frontend`, framework Vite. Vercel's GitHub app then deploys every PR as a preview and `main` to production; no token is needed.
2. Project Settings > Environment Variables: add `VITE_API_URL` (the public backend URL) for Production, and for Preview.

On the Hobby plan, Vercel blocks deploys of commits whose author is not a member of the Vercel team. Move to Pro or add collaborators to the team if others push branches.

Branch protection on `main`: require the `backend`, `frontend`, `docker-build` and `validate` checks.

## How it works
- **Pull request:** CI runs, Vercel builds a preview and links it on the PR, and any change under `supabase/` is applied to a throwaway Postgres to catch SQL errors.
- **Merge to main:** Vercel deploys production, and backend and frontend images are published to GHCR. Apply new migrations to production through the Supabase connector (or let Supabase's GitHub integration do it).

## Database changes
Add a new file `supabase/migrations/<yyyymmddhhmmss>_<name>.sql`; never edit one that has been applied. Spring Boot's `DDL_AUTO` defaults to `update` for local Docker; set `DDL_AUTO=none` against Supabase so migrations are the only thing changing the schema. The legacy `backend/src/main/resources/db/migration/V1__create_facility_tables.sql` is unused (Flyway is not wired); the same SQL is the first Supabase migration.

## Local development
`cp .env.example .env && docker compose up --build` runs Postgres, the API (8080) and the frontend (3000) without any cloud account.
