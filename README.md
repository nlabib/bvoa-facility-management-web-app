# bvoa-facility-management-web-app
Web application for Bigger Vision of Athens that supports shelter guest management, nightly reservations and check-in, storage and linen workflows, activities, programs, surveys, reporting, and facility-scoped roles and permissions.

## Requirements baseline

The signed **Service Level Agreement v1.1** dated October 30, 2026 is the authoritative requirements baseline. It commits the project to FR-01 through FR-38 and NFR-01 through NFR-23; FR-NTH-01 through FR-NTH-10 are explicitly optional. The detailed requirement and workflow traceability records are maintained in [docs/REQUIREMENTS_TRACEABILITY_MATRIX.md](docs/REQUIREMENTS_TRACEABILITY_MATRIX.md) and [docs/WORKFLOW_TRACEABILITY.md](docs/WORKFLOW_TRACEABILITY.md).


## Tech Stack

### Frontend
- React
- TypeScript
- Vite
- Axios
- ESLint
- TanStack Query
- TanStack Router

### Backend
- Supabase PostgreSQL functions and authentication

### Database
- Supabase (PostgreSQL)
- Versioned Supabase SQL migrations (validated in CI)

### Hosting & Deployment
- Vercel (frontend, deployed by GitHub Actions)
- Supabase (database, sign-in, and the API the browser calls)
- GitHub Actions

### Testing
- Supabase SQL regression tests
- Vitest (frontend unit tests)
- ESLint and TypeScript/Vite production builds

## Project Structure

```text
project/
├── frontend/          # React + TypeScript application
├── docs/              # Project, deployment, testing, and security documentation
├── supabase/          # PostgreSQL schema migrations
├── .gitignore
└── README.md
```

## Getting Started

**Operating or deploying the app?** Start with
**[docs/OPERATIONS_GUIDE.md](docs/OPERATIONS_GUIDE.md)**: local environment,
configuration and secrets, CI and deploys, releases, health checks and logs,
backups, incidents, and the [client handoff plan](docs/HANDOFF.md).

**Looking for a document?** See the
**[documentation index](docs/DOCUMENTATION_INDEX.md)**. Staff and volunteers
should begin with the [staff user guide](docs/STAFF_USER_GUIDE.md).

**[docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md)** walks through
starting the whole app on your computer: the React frontend plus a local
Supabase stack (database, sign-in and API) with a ready-made admin account.
The shortest version, with Node.js 22 and Docker Desktop running, is
`scripts/dev-up.sh` (or open the repository in the VS Code dev container in
`.devcontainer/` and run the same script). Step by step:

```bash
git clone https://github.com/nlabib/bvoa-facility-management-web-app.git
cd bvoa-facility-management-web-app
npx supabase@2 start              # local database + auth + API, runs migrations and seed
cp .env.example .env              # Windows: Copy-Item .env.example .env
cd frontend && npm ci && npm run dev
```

Open <http://localhost:5173>, choose **Create an account**, and sign up as
`admin@example.com` (any 8+ character password); that account is already an
administrator in the local database.

**How deployment works** (Vercel previews and production, environment
variables, secrets, applying database migrations, rollback):
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Also see the
[architecture diagram](docs/architecture/bvoa-architecture.png) and the
[authentication and authorization guide](docs/AUTHENTICATION_AND_AUTHORIZATION.md).
The reservation foundation and planned follow-on work for the nightly
workflow, bin assignment, and two-station check-in are documented in
[RESERVATIONS_AND_CHECKIN.md](docs/RESERVATIONS_AND_CHECKIN.md).

## Development Commands

### Frontend

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Type-check and build frontend for production |
| `npm run lint` | Run ESLint |
| `npm run format` | Format frontend TypeScript, JSX, and CSS with Prettier |
| `npm run format:check` | Check frontend formatting without changing files |
| `npm test` | Run Vitest unit tests once |
| `npm ci` | Install dependencies from lockfile |

### Frontend formatting

Run these commands from `frontend/`. Prettier formats the `.ts`, `.tsx`, and
`.css` files under `src/`; the source was reformatted using this configuration.
The settings live in [frontend/.prettierrc.json](frontend/.prettierrc.json):

- `printWidth: 100` gives Prettier a target line width, not a strict maximum.
- `singleAttributePerLine: true` puts JSX attributes on separate lines when a
  tag has multiple attributes.
- All other formatting uses the installed Prettier version's defaults, including
  two-space indentation, double quotes in JavaScript and TypeScript, semicolons,
  and trailing commas where supported.

Prettier formats whitespace and syntax layout; it does not extract inline
`className` values into CSS or enforce code quality rules. ESLint is a separate
check. The formatting commands do not cover HTML or SQL migrations, and the
format check is not currently part of CI.

## Continuous integration

The [CI workflow](.github/workflows/ci.yml) runs on every pull request (any
target branch), on every push to `main`, and on demand from the Actions tab
(**CI → Run workflow**). A newer push to the same branch cancels the run in
progress. It needs no secrets and has two jobs:

| Job | What it checks | Reproduce locally |
|---|---|---|
| `frontend` | ESLint, Vitest unit tests, TypeScript type-check and Vite production build (Node 22) | `cd frontend && npm ci && npm run lint && npm test && npm run build` |

Two other workflows also run on pull requests: [Supabase migrations](.github/workflows/supabase.yml)
applies `supabase/migrations/*.sql` and runs every `supabase/tests/*.sql`
regression suite against a throwaway PostgreSQL when those files change, and
[Vercel deploy](.github/workflows/vercel-deploy.yml) publishes a preview.
[Health check](.github/workflows/health-check.yml) runs
`scripts/health-check.sh` against production every 6 hours.

**Where to see results:** the **Checks** tab of a pull request (and the status
list above the merge button), or the repository's **Actions** tab for every run.
Click a failed job to read its log.

**Make the checks required:** in **Settings → Branches**, add a branch
protection rule (or ruleset) for `main`, enable **Require status checks to pass
before merging**, and add `frontend` and the Supabase validation check. The check names are the
job names in `ci.yml`; they appear in the search box once the workflow has run
at least once.

## Database

The application uses Supabase PostgreSQL. The local Supabase stack provides a
separate development database; it does not modify the deployed database.

For the current ERD, table reference, migration workflow, and backup/restore
runbook, see [docs/DATABASE_SCHEMA_AND_OPERATIONS.md](docs/DATABASE_SCHEMA_AND_OPERATIONS.md).

## Authentication and authorization

Staff sign in with Supabase Auth. The browser sends a Supabase access token with each request; protected API routes reject missing, expired, or forged tokens. New accounts have no facility roles until an administrator approves and assigns them.

Staff identities are global, while roles and permissions are facility-scoped and data-driven. See [docs/AUTHENTICATION_AND_AUTHORIZATION.md](docs/AUTHENTICATION_AND_AUTHORIZATION.md) for the request flow, configuration, security model, and production activation steps.


## Git Workflow

1. Pull the latest changes from `main`.
2. Create a feature branch.
3. Make and test your changes.
4. Commit with a descriptive message.
5. Push your branch and open a pull request.
6. Merge after review.

Example:

```bash
git checkout main
git pull origin main
git checkout -b feature/login-page
```

After completing your work:

```bash
git add .
git commit -m "Add login page"
git push -u origin feature/login-page
```

## Team Guidelines

- Do not commit environment variables or credentials.
- Keep frontend code inside `frontend/`.
- Run ESLint before opening a pull request.
- Add versioned SQL migrations under `supabase/migrations/` for database schema
  changes. Never edit a migration
  that has already been applied.
- Keep `package-lock.json` committed to ensure consistent frontend dependency versions.

## Project Status

The project includes guest management, Supabase-authenticated facility-scoped
authorization, activity recording, nightly Guest List workflows, rooms,
programs, intake-survey APIs, and date-range facility reporting. The RTM is
the source of truth for implementation and acceptance status; a present screen
or API does not by itself mean its requirement has been accepted.
